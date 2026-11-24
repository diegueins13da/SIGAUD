# 10 · Despliegue, instalación y respaldos

## 1. Ambientes

| Ambiente | Dónde | Datos | Uso |
|---|---|---|---|
| **Desarrollo** | Equipo del desarrollador (`npm run dev`) | `seed-demo` | Programar |
| **CI** | Pipeline (GitHub Actions o similar) | Bases temporales | Pruebas automáticas |
| **Pruebas (QA)** | VM con el mismo instalador que producción | `seed-demo` o copia anonimizada | Pruebas de aceptación de la cooperativa |
| **Producción** | Servidor de la cooperativa | Reales | Uso diario |

Cada cooperativa tiene **su propia** instalación de producción y, si lo desea, una de pruebas.

## 2. Paquetes de publicación

`npm run release -- --version x.y.z` genera:

| Archivo | Contenido |
|---|---|
| `SIGAUD-Setup-x.y.z.exe` | Instalador de Windows (Inno Setup, firmado). Incluye Node.js 22 portable, la API compilada (esbuild), la interfaz (Vite), `pg_dump`/`pg_restore`, WinSW para el servicio y, de forma opcional, el instalador de PostgreSQL |
| `sigaud-x.y.z-linux-x64.tar.gz` | Node.js 22, la aplicación, `install.sh`, `sigaud.service` (systemd) y `pg_dump` |
| `sigaud-x.y.z.sha256` | Huellas para verificar la descarga |
| `CHANGELOG.md` | Cambios de la versión |

El servidor no compila nada: todo viene listo para ejecutarse.

**Hoy (T-701):** `npm run release -- --version x.y.z` genera, para la plataforma donde se ejecuta, `build/out/sigaud-<versión>-<plataforma>/` (con `node/`, `apps/api/dist`, `apps/web/dist`, `node_modules` de producción y `VERSION`), su `.tar.gz` y su `.sha256`. Comprueba que el paquete cargue con sus propios archivos antes de comprimirlo. Se ejecuta con `node/node apps/api/dist/principal.js`. El paquete de Windows se arma en Windows y el de Linux en Linux, porque lleva binarios nativos (Prisma, argon2). Los envoltorios de instalación (Inno Setup, WinSW, `install.sh`, systemd) son T-702 y T-703.

### Carpetas en el servidor

| | Windows | Linux |
|---|---|---|
| Programa (se reemplaza al actualizar) | `C:\Program Files\SIGAUD\` | `/opt/sigaud/` |
| Datos (se conservan) | `C:\ProgramData\SIGAUD\` → `sigaud.configuracion.json`, `logs\`, `backups\`, `tmp\` | `/var/lib/sigaud/` y `/var/log/sigaud/` |
| Evidencias | Ruta del NAS configurada (ej. `\\NAS01\Auditoria`) | Punto de montaje CIFS (ej. `/mnt/auditoria`) |

## 3. Instalación paso a paso

### 3.1 Antes de instalar (checklist para TI)

- [ ] Servidor con Windows Server 2019+ o Linux x64, 2 vCPU, 4 GB de RAM y 20 GB libres.
- [ ] PostgreSQL 15+ disponible, o permiso para que el instalador lo instale (solo Windows).
- [ ] Base de datos vacía (ej. `sigaud`) y usuario dueño, o credenciales de superusuario para que el asistente los cree.
- [ ] Nombre DNS (ej. `auditoria.cooperativa.local`) y certificado TLS (PFX o PEM). Si no lo hay, el asistente genera uno autofirmado.
- [ ] Cuenta de servicio con permiso de escritura en la carpeta del NAS.
- [ ] Datos del SMTP: servidor, puerto, TLS, usuario y remitente.
- [ ] Hora sincronizada por NTP.
- [ ] (Opcional) Datos de LDAP/AD o del registro de aplicación en Entra ID.

### 3.2 Windows

1. Ejecute `SIGAUD-Setup-x.y.z.exe` como administrador. El instalador:
   1. pide la carpeta, el puerto HTTPS (443) y la cuenta con la que correrá el servicio (recomendado: la cuenta de servicio con acceso al NAS);
   2. pregunta si usará un PostgreSQL existente o el incluido;
   3. registra el servicio **SIGAUD** (inicio automático, reinicio ante falla), abre el puerto en el firewall de Windows y lo inicia;
   4. muestra la dirección `https://<servidor>/instalacion` y el **token de instalación**, que el servicio también escribe en su registro y en `<datos>/instalacion.token`.
2. Continúe con el asistente (§3.4).

### 3.3 Linux

```bash
sha256sum -c sigaud-x.y.z.sha256
sudo mkdir -p /opt/sigaud && sudo tar -xzf sigaud-x.y.z-linux-x64.tar.gz -C /opt/sigaud
sudo /opt/sigaud/instalacion.sh --port 443
# crea el usuario 'sigaud', /var/lib/sigaud y el servicio systemd 'sigaud', y lo inicia
# imprime la dirección de /instalacion y el token de instalación
```

Para el NAS, monte el recurso CIFS en `/etc/fstab` con las credenciales de la cuenta de servicio, por ejemplo `//nas01/Auditoria /mnt/auditoria cifs credentials=/etc/sigaud-nas.cred,uid=sigaud,gid=sigaud 0 0`.

### 3.4 Asistente web (`/instalacion`)

| Paso | Qué se ingresa | Qué hace el sistema |
|---|---|---|
| 1. Bienvenida | Token de instalación | Lo valida. Se exige siempre (no depende de la IP) y en cada petición. Solo funciona si no existe `instalacion.bloqueo` |
| 2. Requisitos | — | Revisa la versión de Node, la escritura en la carpeta de datos, el espacio en disco (20 GB recomendados, 5 GB mínimos), las migraciones del paquete, el puerto y la hora |
| 3. Base de datos | Servidor, puerto, nombre de la base, usuario, contraseña y SSL | Prueba la conexión: versión (15 o superior), privilegios, si la base existe y la diferencia de reloj con el servidor. Con un usuario que pueda crear roles, ofrece crear la base y los roles `sigaud_propietario` y `sigaud_aplicacion` |
| 4. Instalación | — | Crea la base y los roles (con contraseñas aleatorias), aplica las migraciones y asigna los permisos, mostrando el progreso. Es repetible. Se niega a continuar si la base ya la usa una instalación en funcionamiento |
| 5. Cooperativa | Nombre, RUC, segmento, ente de control y ciudad | Crea `organizacion` y la configuración por defecto (escala 5×5, niveles, indicadores y plazos), todo editable después |
| 6. Administrador | Usuario, nombre, correo y contraseña (política de 08 §1) | Crea la cuenta con el rol `administrador` y pide configurar el doble factor en el primer ingreso |
| 7. Jefatura de Auditoría | Nombre, usuario, correo y contraseña de la persona a cargo de Auditoría Interna (distinta del Administrador) | Crea el usuario `jefatura_auditoria` y su ficha `JA` en el equipo; esa persona completará la configuración de auditoría |
| 8. Correo y NAS (opcional) | Datos del SMTP y ruta del NAS | Envía un correo de prueba y escribe un archivo de prueba. Lo que no funciona no se guarda y se configura después como Administrador. La contraseña del SMTP se guarda cifrada |
| 9. Listo | Dirección pública (`https://…`) | Escribe `sigaud.configuracion.json` (permiso solo del propietario) con la conexión del rol de aplicación, la del rol propietario para las actualizaciones, la clave maestra generada y la dirección pública; crea `instalacion.bloqueo`, borra el token y reinicia el servicio dentro del mismo proceso en modo normal |

El asistente toma **unos 10 minutos**. Si se recarga la página o se reinicia el servicio a mitad de camino, se escribe de nuevo el token y el asistente retoma en el primer paso pendiente (todos los pasos son repetibles). Luego, la Jefatura ingresa a **Configuración** para cargar el equipo, la metodología, las normativas, los indicadores y los plazos.

### 3.5 Tarea programada

No hace falta crear tareas en el sistema operativo: las tareas programadas (alertas, respaldos, trimestral) corren dentro del servicio con pg-boss.

## 4. Configuración posterior (Administrador)

1. **Almacenamiento:** ruta del NAS y prueba de escritura, dominios de SharePoint permitidos y tamaño máximo de archivo.
2. **Correo saliente:** SMTP y prueba.
3. **Autenticación:**
   - cuentas locales;
   - LDAP/AD: servidor, base DN, cuenta de búsqueda y filtro;
   - Entra ID: inquilino, ID de cliente y secreto, con la URL de retorno `https://<servidor>/api/v1/autenticacion/entra/retorno` (la pantalla Autenticación la muestra al probar el inquilino);
   - política de doble factor.
4. **Personas y áreas**: los cargos con su titular y las cuentas de usuario (o importación desde CSV).
5. **Reglas de alerta:** días y destinatarios.
6. **Respaldos:** hora, carpeta (de preferencia en otro disco o en el NAS), retención y clave de cifrado.

## 5. HTTPS

- El servicio escucha directamente en HTTPS con el certificado configurado (PFX con contraseña o PEM). El certificado se cambia en "Sistema → Certificado", sin reinstalar.
- Como alternativa, si la cooperativa ya tiene IIS o Nginx, SIGAUD puede escuchar en `127.0.0.1:3000` detrás de un *proxy* inverso. En ese caso se activa `trustProxy`.

## 6. Respaldos y recuperación

| Qué | Cómo | Frecuencia | Retención por defecto |
|---|---|---|---|
| Base de datos | `pg_dump -Fc` (incluido) a la carpeta de respaldos, cifrado con AES-256 si hay clave | Diario, 01:00 | 30 diarios + 12 mensuales |
| Configuración | Copia de `sigaud.configuracion.json` junto con cada respaldo (cifrada) | Diario | Igual que la base |
| Evidencias y papeles | Las respalda la cooperativa con la política del NAS (*snapshots*). SIGAUD guarda las huellas SHA-256 para verificar la restauración | Según la política del NAS | Según la política del NAS |

**Objetivos:**

- RPO (pérdida máxima de datos): 24 h; menos si la cooperativa usa replicación de PostgreSQL.
- RTO (tiempo de recuperación): 4 h.

**Restauración** (Windows: "SIGAUD → Restaurar respaldo" en el menú Inicio; Linux: `sudo /opt/sigaud/sigaud restore <archivo>`):

1. Detiene el servicio.
2. Verifica el archivo y su firma.
3. Restaura la base en una base nueva (`sigaud_restauracion_<fecha>`).
4. Cambia la conexión y verifica las migraciones.
5. Inicia el servicio.
6. Muestra el resultado de la verificación de huellas sobre una muestra de evidencias.

La base anterior se conserva hasta que el Administrador la elimine.

**Cómo funciona hoy (T-704, ADR-065):**

- Pantalla *Administración → Respaldos*: hora, retención, carpeta (por defecto `<datos>/respaldos`), cifrado con frase, historial con huella SHA-256, «Hacer un respaldo ahora» y «Verificar».
- El servicio decide cada 10 minutos: pasada la hora configurada hace el respaldo del día; si falla reintenta hasta 3 veces y entonces avisa por correo a los Administradores. Si el servicio estaba apagado a la hora, lo hace al volver.
- Necesita `pg_dump` y `pg_restore` en el servidor (herramientas cliente de PostgreSQL). Se buscan en `SIGAUD_PG_BIN`, en el `PATH` y en las carpetas habituales. Se usa la conexión del rol propietario (`baseDatos.urlMigraciones`) si existe, y si no la de la aplicación.
- Cada respaldo se verifica antes de darlo por bueno. Cifrado: AES-256-GCM con clave derivada de la frase (scrypt); **la frase no se puede recuperar**, guárdela aparte. La copia de `sigaud.configuracion.json` (trae la clave maestra) solo se guarda si el respaldo va cifrado.
- Restaurar no se hace desde la aplicación: `npm run bd:restaurar -- --archivo <ruta> [--base <nombre>]` (frase en la variable `SIGAUD_FRASE_RESPALDO`, conexión en `SIGAUD_URL_RESTAURACION` o `baseDatos.urlMigraciones`) crea la base nueva, restaura con los permisos del respaldo y muestra el recuento de tablas y usuarios. Apuntar SIGAUD a esa base es un paso manual.
- **Pendiente:** los accesos «SIGAUD → Restaurar respaldo» y `sigaud restore` de los instaladores (T-702, T-703) y la muestra de huellas de evidencias.

**Prueba de restauración:** recomendada cada trimestre en el ambiente de pruebas.

## 7. Actualizaciones

1. Descargue la nueva versión y verifique su `sha256`.
2. **Windows:** ejecute el nuevo instalador, que detecta la instalación existente. **Linux:** `sudo /opt/sigaud/upgrade.sh sigaud-x.y.z-linux-x64.tar.gz`.
3. El actualizador:
   1. detiene el servicio;
   2. hace un **respaldo previo** obligatorio;
   3. reemplaza la carpeta del programa (los datos no se tocan);
   4. inicia el servicio en modo actualización.
4. Ingrese a `https://<servidor>/instalacion/actualizacion` como Administrador. Se muestran las migraciones pendientes; al confirmar, se aplican y el sistema vuelve al modo normal.
5. **Volver atrás:** si algo falla, `sigaud rollback` restaura el programa anterior y el respaldo previo.

Política: solo se puede saltar de una versión a otra dentro de la misma versión mayor. Para cambiar de versión mayor, se pasa primero por la última versión menor.

## 8. Operación y monitoreo

- **Estado:** `GET https://<servidor>/salud` para el monitoreo de la cooperativa. Devuelve 200 o 503, con el detalle de la base, la cola, el NAS y el SMTP.
- **Registros:** `C:\ProgramData\SIGAUD\logs\` o `/var/log/sigaud/`, en JSON, con rotación diaria.
- **Pantalla "Sistema"** del Administrador: versión, migraciones, trabajos (último y próximo), bandeja de salida (pendientes y fallidos), disco y último respaldo.
- **Incidentes:**
  1. desactive el usuario comprometido y cierre sus sesiones;
  2. exporte la bitácora del periodo y verifique la cadena de hashes;
  3. rote la clave maestra si se sospecha de la configuración;
  4. cambie las credenciales de SMTP, NAS y LDAP;
  5. documente el incidente.

## 9. Desinstalación

- **Windows:** "Agregar o quitar programas". Se conservan los datos, salvo que se marque lo contrario.
- **Linux:** `sudo /opt/sigaud/uninstall.sh [--purge]`.

La base de datos y el NAS nunca se borran automáticamente.
