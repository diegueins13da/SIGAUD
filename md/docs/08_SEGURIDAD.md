# 08 · Seguridad

Referencias: OWASP ASVS 4.0 nivel 2, OWASP Top 10 y la Ley Orgánica de Protección de Datos Personales del Ecuador. El sistema guarda información sensible de la cooperativa (debilidades de control) y datos personales de empleados.

## 1. Autenticación

| Método | Implementación |
|---|---|
| **Cuentas locales** | Contraseña con hash **argon2id** (`@node-rs/argon2`, m = 64 MB, t = 3, p = 1). Política: 12 o más caracteres; se rechazan las contraseñas de la lista de comprometidas más comunes (lista local de 100 000 entradas, sin consulta externa) |
| **Doble factor** | TOTP (RFC 6238, `otplib`), con 10 códigos de recuperación guardados con hash. Configurable: obligatorio para todos, obligatorio para los roles de auditoría y Administrador (por defecto) u opcional |
| **Active Directory** | LDAPS (636) o StartTLS con `ldapts`. Búsqueda con una cuenta de servicio y *bind* con la credencial del usuario. El rol lo asigna siempre el Administrador (ADR-064) |
| **Microsoft Entra ID** | OIDC *authorization code* + PKCE (`openid-client`), validación de `iss`, `aud`, `nonce` y `tid` (inquilino permitido). El rol siempre lo asigna SIGAUD |
| **Bloqueo** | 5 intentos fallidos en 15 min → bloqueo de 15 min. Se registra en la bitácora |
| **Recuperación** | Solo cuentas locales: enlace de un solo uso, 30 min de vigencia y respuesta idéntica exista o no la cuenta |

## 2. Sesiones

- Sesión en el servidor (tabla `sesiones`). Cookie `sigaud_sesion` con `HttpOnly`, `Secure`, `SameSite=Lax` y ruta `/`.
- Se rota el identificador al iniciar sesión y al cambiar de privilegios.
- Inactividad: 30 min (configurable). Duración absoluta: 12 h.
- **CSRF:** token sincronizado por sesión en la cabecera `X-CSRF-Token` para todo `POST`, `PUT`, `PATCH` y `DELETE`, y verificación de `Origin`.
- Cerrar sesión invalida la sesión en el servidor. El Administrador puede cerrar todas las sesiones de un usuario.

## 3. Autorización

- **RBAC** por rol base (ver la matriz en `02_FLUJOS_DE_USUARIO.md` §2), con el código de `packages/shared/src/permisos.ts` como fuente única.
- **Control de alcance por fila** en cada consulta:
  - el auditado solo ve los cargos de los que es titular o suplente vigente, y solo informes emitidos;
  - el Auditor ve todo el contenido de auditoría, pero solo puede modificar lo que le pertenece (informes que creó y hallazgos que levantó);
  - el Administrador no ve contenido de auditoría.
- **Segregación de funciones** (SoD-1 a SoD-8) validada en el caso de uso, con pruebas dedicadas.
- La **matriz automática** de pruebas (CA-S.1) descubre todas las rutas de la aplicación y comprueba, para cada rol, que el resultado coincide con `packages/shared/src/permisos.ts`; además falla si una ruta no declara su acceso (`@Publico`, `@SoloAutenticado` o `@RequierePermiso`). Una prueba de mutación confirmó que detecta un permiso concedido por error.
- Los IDs son UUID. Ante un recurso fuera del alcance, la API responde **404**, no 403, para no revelar que existe.
- Las acciones administrativas sensibles (cambiar SMTP, almacenamiento o autenticación; crear Administradores) piden **reautenticación** (contraseña o doble factor en los últimos 10 minutos).

## 4. Protección de datos

| Dato | Medida |
|---|---|
| En tránsito | **HTTPS obligatorio** (TLS 1.2+). El instalador configura el certificado (PFX o PEM) o genera uno autofirmado con advertencia. HSTS de 1 año. HTTP redirige a HTTPS |
| Secretos de configuración (SMTP, NAS, LDAP, Entra) | Cifrados con **AES-256-GCM**. La clave maestra está en `sigaud.configuracion.json`, fuera de la carpeta del programa, con permisos solo para la cuenta del servicio. Nunca se devuelven por la API |
| Base de datos | Conexión con TLS cuando el servidor es remoto. Usuario de la aplicación con el mínimo de privilegios (sin `DROP`, `ALTER` ni `TRUNCATE`) |
| Evidencias y papeles | En el NAS de la cooperativa, con una cuenta de servicio dedicada y permisos solo sobre la carpeta raíz. La descarga siempre pasa por la API con control de permiso y registro de acceso |
| Datos personales | Solo los necesarios: nombre, correo, cargo. Política de retención configurable. Exportación de los datos de una persona a pedido (derecho de acceso) |
| Encuestas | Anónimas para el equipo auditor: los informes muestran agregados y no quién respondió |
| Respaldos | Cifrados con AES-256 si se configura una clave de respaldo (recomendado). Ver 10 §6 |

## 5. Subida de archivos

- Lista blanca de extensiones (pdf, docx, xlsx, pptx, png, jpg, txt, csv, zip, msg y eml) **y** verificación del tipo real por los *magic bytes* (`contenidoCoincideConExtension`, ADR-073): un programa o una página web renombrados a `.pdf` se rechazan con `422 CONTENIDO_NO_COINCIDE` y no dejan nada en el disco. Los textos no pueden traer bytes nulos; una extensión que la cooperativa agregó y no tiene regla se acepta porque no se puede verificar.
- Tamaño máximo configurable (50 MB por defecto). Las subidas van en *streaming*, sin cargar el archivo en memoria.
- Nombre guardado normalizado; se rechazan `..`, rutas absolutas y caracteres de control. El nombre original solo se guarda como metadato.
- **SHA-256** de cada archivo. Verificación semanal por muestreo (`files.integrity`).
- Antivirus: si la cooperativa tiene ClamAV o Windows Defender, se puede habilitar el escaneo con el comando configurable `comando_escaneo` (opcional). Sin escaneo, el archivo se marca "no escaneado".
- Los enlaces de SharePoint se validan contra una lista de dominios permitidos (`*.sharepoint.com` y el dominio propio).

## 6. Cabeceras y protección web

- `Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. Las fuentes van empaquetadas y no se usan CDN.
- `Cache-Control: no-store` en toda respuesta de `/api/` que no fije su propia política: los datos de la persona no se guardan en cachés compartidas ni del navegador.
- **Detrás de un proxy inverso** (IIS, Nginx): con `SIGAUD_CONFIAR_EN_PROXY=si` (o `confiarEnProxy: true` en `sigaud.configuracion.json`) se toma la IP real de `X-Forwarded-For`. Por defecto no se confía en ella: sin proxy cualquiera puede escribir esa cabecera y falsificaría la IP del límite de ingresos y de la bitácora. El proxy debe sobrescribir la cabecera, no agregarla.
- Los errores del almacenamiento no devuelven la causa del sistema de archivos (traería rutas del servidor): se registra en el servidor y la respuesta solo dice que la carpeta no está disponible.
- Los mapas de código de la interfaz se generan ocultos (`sourcemap: 'hidden'`): existen para depurar, pero el código compilado no los anuncia.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy` restrictiva, y `Strict-Transport-Security` de un año cuando la dirección pública es HTTPS. Implementado en `comun/cabeceras-seguridad.ts` para toda respuesta.
- Límite de peticiones (`@fastify/rate-limit`): ingreso a 10/min por IP y usuario; API a 300/min por sesión.
- React escapa la salida por defecto. Prohibido usar `dangerouslySetInnerHTML`, salvo en las plantillas de correo sanitizadas con DOMPurify en el servidor.
- Prisma usa consultas parametrizadas. El SQL manual va con `Prisma.sql`, nunca concatenando *strings*.
- La exportación a Excel/CSV neutraliza las fórmulas (prefijo `'` en las celdas que empiezan con `=`, `+`, `-` o `@`).

## 7. Bitácora e integridad

- Se registran en `bitacora`: ingresos (correctos y fallidos), cambios de rol y de usuarios, cambios de configuración (antes y después, sin secretos), descargas de evidencias, emisiones, aprobaciones, rechazos, eliminaciones lógicas, exportaciones y certificaciones de accesos.
- Las tablas de bitácora e historial son **de solo inserción**: un trigger impide `UPDATE` y `DELETE`, y el usuario de la aplicación no tiene privilegios para desactivarlo.
- **Cadena de hashes** en `bitacora`, verificable desde la interfaz, para detectar manipulaciones directas en la base.
- La hora del servidor se sincroniza por NTP (requisito de instalación).

## 8. Instalador y actualizaciones

- `/instalacion` solo funciona si no existe `instalacion.bloqueo` y **siempre** exige el token de instalación (16 caracteres de un alfabeto de 31, unos 80 bits) en la cabecera `X-Token-Instalacion`, sin excepción por IP local. El token se muestra en el registro al iniciar el servicio por primera vez, se guarda en `instalacion.token` y se borra al terminar. La comparación es en tiempo constante y hay un límite de 60 peticiones por minuto y dirección.
- El asistente no reconfigura una instalación en uso: se niega si la bitácora de la base ya tiene acciones que no son de la instalación.
- Los paquetes de publicación se firman: el instalador de Windows con certificado Authenticode, y el tar.gz con una firma SHA-256 publicada.
- Antes de cada actualización se hace un respaldo automático y se puede volver atrás (ver 10 §7).

## 9. Desarrollo seguro

- `npm audit` y Dependabot o Renovate en el repositorio. No se publica con vulnerabilidades altas. `npm run release` ejecuta `scripts/auditar-produccion.mjs`, que cruza los hallazgos de `npm audit` con lo que **realmente se instala** en el paquete de producción (ADR-073): falla si hay algo grave instalado que no esté aceptado por escrito, con su razón, en la lista `ACEPTADOS` del script.
- SAST: ESLint con `eslint-plugin-security`; CodeQL en la CI.
- Pruebas de seguridad en la CI: autorización por rol (cada endpoint × cada rol), CSRF, alcance por fila, segregación de funciones y subida de archivos maliciosos (ver 09). La suite dedicada `apps/api/src/seguridad/seguridad-web.prueba-integracion.ts` cubre además las cabeceras en toda respuesta, CORS y métodos, entradas hostiles (JSON mal formado, `__proto__`, cuerpos enormes, bytes nulos, inyección SQL en los filtros de texto, identificadores que intentan salir de la ruta), asignación masiva, enlaces de correo (el encabezado `Host` no los cambia), escape del HTML de los correos, fórmulas en el CSV, fijación de sesión y el límite de 300 peticiones por minuto con `Retry-After`.
- Los secretos nunca van en el repositorio. `.env` está en `.gitignore`; `.env.example` solo lleva valores de ejemplo.
- Prueba de penetración externa antes de la versión 1.0.

## 10. Respuesta a incidentes

- El Administrador puede: forzar el cierre de todas las sesiones, desactivar un usuario, rotar la clave maestra (con un asistente que vuelve a cifrar los secretos) y exportar la bitácora de un periodo.
- La guía de incidentes para el equipo de TI de la cooperativa está en `10_DESPLIEGUE.md` §8.
