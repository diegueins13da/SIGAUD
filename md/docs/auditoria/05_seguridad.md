# Auditoría 05 · Seguridad

Alcance: API (`apps/api`), `packages/shared`, interfaz (`apps/web`), migraciones, instalador y dependencias. Auditoría de solo lectura. Se hicieron pruebas dinámicas no destructivas contra `http://localhost:3000` con datos de demostración y una sesión (cookie y token CSRF) propia por usuario. Cada hallazgo indica si fue **comprobado** (prueba dinámica o lectura directa del código) o **supuesto**.

Efectos de las pruebas: se crearon y cerraron sesiones de demostración. Se alcanzó a propósito el límite de ingresos. Una llamada a `doble-factor/inscribir` dejó un secreto TOTP **sin confirmar** para `rparedes`, que no activa el doble factor y se reemplaza en la próxima inscripción. No se bloqueó ninguna cuenta ni se modificaron hallazgos, informes o planes.

## 1. Resumen ejecutivo

**Riesgo global: MEDIO-BAJO** para una versión previa a producción. No hay hallazgos críticos ni altos.

Lo más sólido, comprobado con pruebas:

- La autorización por rol y por fila se cumple por API directa.
- Las rutas son seguras por defecto: una ruta sin decorador se rechaza.
- CSRF, sesiones del lado del servidor y el límite de peticiones funcionan.
- No se halló inyección SQL, XSS ni IDOR.

Los puntos a corregir antes de producir:

1. El servicio no implementa `trustProxy`, y el despliegue detrás de IIS o Nginx está documentado.
2. La reautenticación está implementada pero ninguna ruta la exige.
3. No se verifican los *magic bytes* ni hay escaneo de archivos, aunque `08 §5` lo declara.
4. El bloqueo de cuenta permite negar el servicio a cuentas conocidas.
5. Hay fugas menores de información interna.

| Severidad | Cantidad |
|---|---|
| Crítica | 0 |
| Alta | 0 |
| Media | 4 |
| Baja | 9 |
| Informativa | 3 |

### 1.1 Contraste del posible IDOR de `crios` (solicitud del coordinador)

**Descartado.** Se usó una sesión propia por usuario, sin navegador compartido.

- `crios` (rol auditado, `GET /autenticacion/sesion` confirma `rol: auditado`) recibe de `GET /hallazgos?tamanoPagina=100` **3 hallazgos, todos del cargo «Jefatura de TI»**.
- `pvega` (Jefatura) recibe 23 hallazgos de 5 áreas. Esa es la cifra que vio el agente de UX: casi seguro usó la sesión de la Jefatura en el navegador compartido.
- Los 20 hallazgos ajenos devuelven **404** a `crios` en `GET /hallazgos/:id` y en `/accesos-evidencias`.
- Los filtros `?cargoId=` e `?informeId=` de otra área devuelven total 0.
- La exportación `?formato=csv` de `crios` trae 4 líneas (encabezado más 3 hallazgos) y ningún código ajeno. La de `pvega` trae 24 y la de `gerencia`, 22. El administrador recibe 403.
- `GET /informes`, `/informes/:id`, `/papeles-trabajo` y `/preparacion` devuelven 403 a `crios` en los 9 informes.
- Los 3 papeles del NAS (`/archivos/:id`) dan 404 a `crios`, administrador, gerencia y órgano aprobador.
- De 4 evidencias del NAS probadas, `crios` y el administrador obtienen 404 en las de otras áreas.
- Las escrituras sobre hallazgos ajenos (`avance`, `respuesta`, `reprogramaciones`) dan 404 a `crios`.

La causa es `AlcanceDatosServicio.filtroHallazgos` (`modulos/alcance/alcance.servicio.ts`). Aplica un filtro por cargo vigente y por informe emitido en cada consulta del repositorio.

## 2. Controles verificados

| Control | Estado | Evidencia |
|---|---|---|
| Rutas seguras por defecto (`@Publico`, `@SoloAutenticado` o `@RequierePermiso`) | OK | `comun/permisos.ts` rechaza la ruta que no declara acceso. Inventario de todos los controladores revisado. |
| RBAC por rol, por API directa | OK | Matriz rol por ruta (`/hallazgos`, `/informes`, `/planes`, `/tablero`, `/configuracion`, `/cargos`). Administrador 403 en el contenido de auditoría (SoD-2). |
| Alcance por fila e IDOR (hallazgos, informes, archivos, evidencias, CSV) | OK | Ver §1.1. Un recurso ajeno responde 404. |
| Propiedad del auditor (editar solo lo propio) | OK | `amolina` y `rparedes` reciben 403 al editar o eliminar hallazgos del otro. |
| Segregación de funciones (SoD) | OK (código y pruebas) | `dominio/cierre-hallazgo.ts` y `respuesta-hallazgo.ts` aplican `actorEsDueno` y `actorEsJefatura`. Los intentos fuera de estado dan 409. |
| CSRF (token por sesión y `Origin`) | OK | Sin token, token ajeno o `Origin` hostil o `null`: 403. La salida sin token: 403. |
| CORS | OK | Sin cabeceras `Access-Control-*`. Un `OPTIONS` hostil da 404. |
| Sesión: servidor, SHA-256, rotación, 12 h, inactividad | OK | Tras `salida`, la cookie reutilizada da 401. El token solo se guarda como hash. |
| Cookie `HttpOnly`, `SameSite=Lax`, `Secure` | Parcial | La instancia de pruebas emite la cookie sin `Secure` (`SIGAUD_COOKIES_SEGURAS=no`). El valor por defecto es `true`. Con HTTP plano hace falta proxy (T-701). |
| Contraseñas: argon2id, 12 o más caracteres, sin enumeración por tiempo | OK, con reservas | `contrasenas.servicio.ts` usa hash ficticio para igualar tiempos. La lista de contraseñas comunes es corta (SEC-12). |
| Límite de ingresos (10 por minuto por IP y por usuario) | OK | `LIMITE_EXCEDIDO` comprobado con las sesiones de prueba. |
| Bloqueo de cuenta (5 fallos, 15 min) | OK en código; no ejecutado | Se evitó bloquear cuentas de demostración. Ver SEC-04. |
| Recuperación de contraseña | OK | Token de 256 bits, hash SHA-256, un solo uso, 30 min. Cierra las sesiones. El enlace se arma con `urlPublica`, no con la cabecera `Host`. |
| Doble factor TOTP | OK, con reservas | AES-256-GCM con contexto, anti-repetición del paso y códigos de recuperación con hash. Ver SEC-05. |
| Validación Zod de entradas | OK | `strictObject`, UUID en parámetros y paginación máxima de 100. JSON mal formado: 400. Cuerpo de 2 MB: 413. `__proto__`: 400. |
| Inyección SQL | OK | Solo hay tres `$queryRaw` con *tagged template* y sin interpolación. |
| XSS en la interfaz | OK | No hay `dangerouslySetInnerHTML` ni `innerHTML`. Los enlaces externos llevan `rel="noopener noreferrer"`. |
| HTML de correos | OK | `escaparHtml` en todo, y solo se enlazan URL http o https. |
| Inyección de fórmulas en CSV | OK (código y prueba unitaria) | `comun/csv.ts` prefija `'` ante `= + - @ \t \r`. |
| Archivos: nombres, traversal, SHA-256, tamaño, `Content-Disposition: attachment`, `nosniff` | OK | `nombres-archivo.ts` y `rutaDentroDeRaiz`. El MIME sale de la extensión, no del cliente. |
| Archivos: tipo real (*magic bytes*) y antivirus | FALLA | Ver SEC-01. |
| Cabeceras: CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | OK | Presentes en toda respuesta. HSTS solo con HTTPS. |
| Errores genéricos (500 sin traza) | Parcial | El 500 es genérico, pero hay fugas en SEC-07. |
| Instalador | OK | Token de 80 bits en tiempo constante, 60 peticiones por minuto, bloqueo permanente y 404 en modo normal. Roles de base de datos separados, `REVOKE UPDATE, DELETE` en tablas de solo inserción. |
| Bitácora de solo inserción con cadena de hashes | OK | Triggers más bloqueo consultivo. El rol de aplicación no es propietario. |
| Secretos en el repositorio | OK | `.env` ignorado, y `.env.example` solo trae un marcador. Los `tsbuildinfo` no contienen rutas absolutas ni secretos. |
| Reautenticación en acciones sensibles | FALLA | Ver SEC-03. |
| Dependencias | Parcial | Ver SEC-10. |

## 3. Vulnerabilidades

### SEC-01 · Media · No se valida el tipo real del archivo ni se escanea (CWE-434, A04/A08)

- **Ubicación:** `modulos/archivos/almacenamiento.servicio.ts:181` (solo `extensionPermitida`).
- **Estado:** comprobado por código. `grep` no encuentra lectura de *magic bytes* ni `comando_escaneo` en `apps/api/src`.
- **Evidencia:** `08 §5` promete la verificación del tipo real y el escaneo opcional. Hoy basta renombrar un ejecutable o un documento con macros a `.pdf`, `.zip` o `.xlsx`. El archivo se guarda con el MIME de la extensión.
- **Impacto:** quien tiene `evidencia.subir` (el auditado) puede entregar contenido malicioso a Auditoría y a la Jefatura, que lo descargan. La entrega como `attachment` con `nosniff` evita la ejecución en el navegador, pero no en el equipo del auditor.
- **Corrección:**
  - Leer los primeros bytes en el `Transform` de `guardar` y contrastarlos con una tabla por extensión (PDF `%PDF`, OOXML `PK`, PNG, JPEG, etc.), rechazando si no coinciden.
  - Implementar el hook `comando_escaneo` y marcar el archivo «no escaneado» si no se ejecuta.
  - Rechazar `zip`, `msg` y `eml` salvo que haya escaneo.

### SEC-02 · Media · No existe `trustProxy`; el límite y la bitácora usan la IP del proxy (CWE-348, A05)

- **Ubicación:** `crear-aplicacion.ts:27` (`new FastifyAdapter` sin `trustProxy`). La alternativa con IIS o Nginx figura en `10_DESPLIEGUE.md:105`, y `11_TAREAS` T-701 deja pendiente TLS propio.
- **Estado:** comprobado por código. Falta la opción y la variable de configuración.
- **Impacto detrás de un proxy:**
  - Todos los usuarios comparten una IP (`solicitud.ip`). El límite de ingresos de 10 por minuto por IP (`autenticacion.servicio.ts` `limitarIngresos`) se vuelve global, y 10 ingresos legítimos o maliciosos bloquean a toda la cooperativa.
  - `bitacora.ip` y `accesos_evidencia.ip` registran siempre la IP del proxy, lo que anula el valor forense.
  - Activar `trustProxy: true` a ciegas permitiría falsificar `X-Forwarded-For` si el puerto 3000 queda alcanzable directamente.
- **Corrección:**
  - Agregar `proxyConfiable` (lista de IP o CIDR del proxy) a `sigaud.configuracion.json` y pasarlo a Fastify como `trustProxy` con lista, nunca `true`.
  - Mantener `anfitrion` en `127.0.0.1` cuando se use proxy.
  - Documentar que el 3000 no debe exponerse.

### SEC-03 · Media · `@RequiereReautenticacion` no está aplicado en ninguna ruta (CWE-306, ASVS 4.0 §2.3)

- **Ubicación:** `comun/permisos.ts:26`. No hay ninguna otra referencia en `apps/api/src`.
- **Estado:** comprobado por `grep`.
- **Evidencia:** `08 §3` exige reautenticación (10 min) para cambiar SMTP, almacenamiento o autenticación y para crear administradores. Hoy los endpoints de `configuracion/*` (organización, escala, `aprobacion`) y la inscripción del doble factor no la piden. Los endpoints de usuarios, SMTP, NAS y autenticación aún no existen, por lo que no se pudieron evaluar.
- **Impacto:** una sesión robada o desatendida de la Jefatura puede cambiar la configuración de auditoría sin volver a pedir credenciales.
- **Corrección:**
  - Anteponer `@RequiereReautenticacion()` a los `PATCH`, `PUT` y `DELETE` de `configuracion-auditoria.controlador.ts` que cambian el órgano aprobador y las escalas.
  - Hacerlo también en los endpoints de administración cuando se creen.
  - Añadir la regla a la matriz automática CA-S.1: toda ruta de `sistema.administrar` debe exigirla.

### SEC-04 · Media · El bloqueo de cuenta permite negar el servicio y enumerar usuarios (CWE-645, CWE-204)

- **Ubicación:** `autenticacion.servicio.ts:90` y `bloqueo-cuenta.ts`.
- **Estado:** comprobado por código. No se ejecutó para no bloquear cuentas.
- **Evidencia:**
  - Cualquier persona sin credenciales que conozca un `nombreUsuario` (por ejemplo `pvega` o `admin`) puede bloquearlo 15 minutos enviando 5 contraseñas erróneas, y repetir el bloqueo.
  - El mensaje `CUENTA_BLOQUEADA` solo se emite para cuentas que existen, así que revela cuáles existen.
  - `contrasena/olvido` hace escrituras y encola correo solo si la cuenta existe, lo que deja una diferencia de tiempo medible.
- **Impacto:** negación de servicio dirigida contra Auditoría y enumeración de cuentas.
- **Corrección:**
  - Aplicar un retardo progresivo por par IP y usuario antes del bloqueo duro. Mantener el bloqueo, no quitarlo.
  - Exigir el mismo mensaje y tiempo para cuentas inexistentes (contar intentos también para nombres desconocidos).
  - Procesar la recuperación de forma asíncrona para igualar tiempos.
  - Notificar el bloqueo al titular.

### SEC-05 · Baja · Inscripción del doble factor con solo la contraseña o una sesión activa (CWE-308)

- **Ubicación:** `autenticacion.controlador.ts:88` y `doble-factor.servicio.ts:70`.
- **Estado:** comprobado. Con la sesión completa de `rparedes`, `POST /doble-factor/inscribir` devolvió 200 con secreto y URI.
- **Evidencia:** para una cuenta sin doble factor, la sesión parcial recibe el secreto sin otra prueba de identidad. Con la política obligatoria, quien conozca la contraseña antes que el titular puede inscribir su propia app y dejar al titular fuera. La inscripción tampoco exige reautenticación (SEC-03).
- **Impacto:** secuestro de la inscripción o persistencia en una sesión robada.
- **Corrección:**
  - Entregar al administrador un enlace de inscripción de un solo uso para la primera vez.
  - Exigir reautenticación a `inscribir`.
  - Notificar por correo cuando se active el doble factor.

### SEC-06 · Baja · Enlaces SharePoint: cualquier inquilino `*.sharepoint.com` (CWE-601)

- **Ubicación:** `almacenamiento.servicio.ts:102-105` y `GET /evidencias/:id/abrir` (302 hacia `evidencia.url`).
- **Estado:** comprobado por código. El esquema Zod exige `https` y dominio válido, y se valida el *host*.
- **Evidencia:** la lista por defecto es `sharepoint.com`, así que vale el sitio de cualquier tenant de Microsoft 365, incluido el de un atacante. `08 §5` habla de «el dominio propio», que no está implementado.
- **Impacto:** un usuario con `evidencia.subir` o `papel_trabajo.subir` puede dejar un enlace a un tenant ajeno. El 302 sale desde el dominio de SIGAUD, lo que da una redirección con apariencia de confianza (*phishing* interno).
- **Corrección:** el instalador debe pedir el dominio del tenant (`horizonteandino.sharepoint.com`) y usarlo como lista por defecto en lugar de `sharepoint.com`. Mostrar el dominio destino en la interfaz antes de abrir.

### SEC-07 · Baja · Fuga de detalles internos en errores (CWE-209)

- **Ubicación:** `almacenamiento.servicio.ts:171`, donde `noDisponible()` devuelve `{ causa: error.message }`. Además `filtro-excepciones.ts:48`.
- **Estado:** comprobado por código (no se rompió el NAS).
- **Evidencia:** el mensaje de `fs`, por ejemplo `EACCES … mkdir 'D:\NAS\2026\INF…'`, llega en `detalles` a quien sube o crea un informe. El comentario del propio servicio dice que la ruta absoluta nunca sale. Además, un 413 de Fastify responde `codigo: ERROR_INTERNO`, con estado 413 (probado).
- **Corrección:**
  - Registrar `causa` en el log del servidor y devolver solo `ALMACENAMIENTO_NO_DISPONIBLE`.
  - Mapear 413 a un código propio.

### SEC-08 · Baja · Las respuestas JSON de la API no llevan `Cache-Control: no-store` (CWE-525)

- **Estado:** comprobado. `GET /hallazgos` no devuelve `Cache-Control` ni `Vary`. Las descargas de archivos sí lo llevan.
- **Impacto:** los datos de auditoría pueden quedar en cachés del navegador o del proxy, y reaparecer con el botón «atrás» en un equipo compartido.
- **Corrección:** un hook `onSend` que añada `Cache-Control: no-store` a `/api/`.

### SEC-09 · Baja · Token de recuperación en claro en la bandeja de salida (CWE-312)

- **Ubicación:** `recuperacion-contrasena.servicio.ts:87`. El HTML con el enlace se guarda en `mensajes_salida`.
- **Estado:** comprobado por código.
- **Impacto:** quien lea la base de datos (respaldos, un DBA) puede restablecer una contraseña durante los 30 minutos de vigencia. Tras el envío, el token ya inutilizable sigue guardado.
- **Corrección:** purgar o anonimizar el cuerpo de los mensajes de recuperación al enviarlos. Alternativa: guardar solo el token en un campo cifrado con `CifradoServicio`.

### SEC-10 · Baja · Dependencias: 3 avisos altos en el CLI de Prisma

- **Estado:** comprobado con `npm audit --omit=dev`: `deepmerge-ts < 8` (GHSA-ggr8-5vv4-36mx, agotamiento de pila) vía `prisma` y `@prisma/config`. El arreglo exige Prisma 7, un cambio mayor.
- **Impacto:** práctico bajo. Es una dependencia de la herramienta de migraciones y no se alcanza con datos del usuario. `prisma` aparece en las dependencias de producción (`apps/api/package.json:22`).
- **Corrección:** moverlo a `devDependencies` si el instalador no lo necesita en ejecución, o planear la migración a Prisma 7 y registrarla en `12_DECISIONES`. Añadir `npm audit` a la CI (08 §9).

### SEC-11 · Baja · Auditoría de exportaciones y lecturas sin límite (CWE-770)

- **Ubicación:** `hallazgos.controlador.ts:90` (CSV sin paginar, que carga toda la tabla en memoria) y `modulos/tablero/tablero.servicio.ts:51` (`findMany` sin `take`).
- **Estado:** comprobado por código.
- **Evidencia:**
  - La exportación CSV no escribe en la bitácora, pese a que `08 §7` pide registrar «exportaciones».
  - Es posible agotar memoria o CPU solo con una sesión autenticada. Con volúmenes de cooperativa es poco probable.
- **Implicación del hallazgo de arquitectura:** hay riesgo de disponibilidad y de trazabilidad, no de confidencialidad, porque el alcance se aplica antes de la lectura.
- **Corrección:**
  - Registrar `hallazgo.exportado` con el filtro y el número de filas.
  - Generar el CSV en *streaming* por lotes.
  - Fijar un tope y agregar en base de datos en el tablero.

### SEC-12 · Baja · Lista corta de contraseñas comunes (CWE-521)

- **Ubicación:** `dominio/politica-contrasena.ts:13`, unas 110 palabras. `08 §1` declara 100 000 entradas, y el comentario del código lo reconoce como pendiente.
- **Corrección:** incorporar la lista local de 100 000 contraseñas antes de producir.

### SEC-13 · Baja · CSP más débil de lo posible y GET con efecto lateral

- **Ubicación:** `comun/cabeceras-seguridad.ts:5`.
- **Estado:** comprobado.
- **Evidencia:**
  - `style-src 'unsafe-inline'`.
  - Faltan `base-uri 'self'` y `form-action 'self'`, que `default-src` no cubre.
  - HSTS sin `includeSubDomains`.
  - `GET /evidencias/:id/abrir` registra un acceso. Una navegación de nivel superior hecha desde otro sitio (la cookie `SameSite=Lax` sí viaja) puede sembrar accesos falsos a nombre de la víctima si se conoce el UUID.
- **Corrección:** añadir las directivas faltantes, y que la apertura exija una acción explícita o un enlace de un solo uso.

### SEC-14 · Informativa · Mapas de código y `RutaProtegida` (solicitud del coordinador)

- **Sourcemaps en producción:**
  - `apps/web/vite.config.ts:18` usa `sourcemap: true`.
  - Comprobado: `/assets/api-….js.map` responde **200 y sin autenticación**.
  - Los mapas contienen 111 archivos fuente propios. El análisis de `sourcesContent` no halló credenciales, claves ni URL internas.
  - No hay vulnerabilidad: el código del cliente ya es público y la seguridad no depende de su secreto. Sí facilita el estudio de la superficie de la API.
  - Recomendación: construir con `sourcemap: 'hidden'` y no servir los `.map` en el paquete de la cooperativa.
- **`RutaProtegida`:**
  - Pierde el enlace profundo, pero no abre un acceso indebido. Redirige a `/ingreso` con `replace`.
  - El enlace profundo es ergonomía, no seguridad.
  - Si se guarda la ruta de retorno, validar que sea relativa y empiece por `/` (no `//` ni un esquema), para evitar una redirección abierta.
  - La seguridad real sigue siendo la API (comprobado: 401 o 403 por llamadas directas).

### SEC-15 · Informativa · `@Global`, `tsbuildinfo`, datos de demostración (solicitud del coordinador)

- **Módulos `@Global`:** se encontraron 8 (alcance, archivos, autenticación, base de datos, bitácora, notificaciones, trabajos y salud). `PrismaServicio` es inyectable en cualquier módulo, de modo que el alcance por fila depende de la convención de usar los repositorios.
  - No hay vulnerabilidad actual: todos los servicios revisados pasan por `filtroHallazgos` e `informes.obtener`.
  - Riesgo futuro: un servicio nuevo con `prisma.hallazgo.findMany` directo se salta el alcance.
  - Mitigación: una regla ESLint (`no-restricted-imports` o similar) que impida usar `prisma.hallazgo` o `prisma.informeAuditoria` fuera de los repositorios, y una prueba CA-S.1 por cada ruta nueva.
- **`tsbuildinfo` versionados:**
  - Comprobado: no contienen rutas absolutas ni secretos (0 coincidencias de `D:` o `Users`).
  - Solo tienen implicación de higiene, pues generan ruido y conflictos de fusión. Quitarlos del repositorio y añadirlos a `.gitignore`.
- **Demostración:**
  - La semilla fija `politicaDobleFactor: 'opcional'` y la contraseña `demo` (`prisma/semilla/semilla.ts:41`).
  - El valor por defecto de producción es `roles_auditoria_y_administrador`.
  - Verificar que el instalador nunca ejecute la semilla.
  - `GET /salud` es público y revela la versión y el estado de la base de datos y de los trabajos: aceptable, pero considere una versión mínima para el exterior.
- **SoD-5:** si la Jefatura levanta un hallazgo, ella misma lo valida y cierra, con toma de conocimiento del órgano aprobador. Es una excepción de diseño documentada, no un fallo.

## 4. Positivo

- Alcance por fila centralizado y devuelto como 404, sin filtrar existencia, con la matriz automática de pruebas de rutas.
- Las reglas de negocio y la segregación de funciones están como funciones puras con pruebas.
- Bitácora inmutable con cadena de hashes, bloqueo consultivo y privilegios mínimos de base de datos creados por el instalador.
- Sesiones por hash, CSRF sincronizado, `Origin` obligatorio si viene, doble factor cifrado y anti-repetición, y recuperación sin enumeración.
- Rutas de archivos protegidas con `rutaDentroDeRaiz`, nombres saneados y descarga solo por la API con rastro.
- Interfaz sin `dangerouslySetInnerHTML`, y el token CSRF solo en memoria.

## 5. Diez correcciones prioritarias

1. **SEC-02:** implementar `trustProxy` con lista de proxies confiables y documentar el aislamiento del puerto 3000.
2. **SEC-03:** aplicar `@RequiereReautenticacion` a la configuración sensible y a la administración, y comprobarlo en la matriz de rutas.
3. **SEC-01:** validar *magic bytes* y habilitar el escaneo configurable, restringiendo `zip`, `msg` y `eml`.
4. **SEC-04:** retardo progresivo y respuesta uniforme para cuentas inexistentes, aviso al titular y procesamiento asíncrono de la recuperación. Mantener el bloqueo.
5. **SEC-05:** enlace de inscripción de doble factor de un solo uso, con reautenticación.
6. **SEC-07:** no devolver `causa` ni rutas del NAS en las respuestas, y mapear 413.
7. **SEC-06:** limitar SharePoint al dominio del tenant de la cooperativa, definido en la instalación.
8. **SEC-08 y SEC-13:** `Cache-Control: no-store` en `/api/` y completar la CSP con `base-uri` y `form-action`.
9. **SEC-11:** registrar las exportaciones en la bitácora y paginar o transmitir el CSV y el tablero.
10. **SEC-09, SEC-10, SEC-12 y SEC-14:** purgar los tokens de la bandeja, planear Prisma 7 y la auditoría en CI, cargar la lista de 100 000 contraseñas y publicar sin los `.map`.

## 6. Limitaciones

- El Administrador no tiene aún endpoints de usuarios, SMTP, NAS, autenticación ni revisión de accesos. Esas superficies (y LDAP y Entra) no se pudieron auditar.
- No se probó dinámicamente el bloqueo de cuenta ni la subida de archivos maliciosos, para no alterar datos ni dejar cuentas bloqueadas. Ambos se verificaron por código.
- La instancia probada corre en HTTP con cookies sin `Secure`: la verificación de TLS y HSTS queda pendiente para un entorno con proxy.
