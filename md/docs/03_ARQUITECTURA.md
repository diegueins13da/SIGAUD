# 03 · Arquitectura

## 1. Visión general

**Monolito modular** en TypeScript: un único servicio Node.js sirve la API REST, la interfaz React compilada, el asistente de instalación y las tareas programadas. Se instala por cooperativa (una instalación = una cooperativa) y corre como servicio del sistema operativo.

```
             Navegador (React SPA)
                    │ HTTPS (cookies de sesión + CSRF)
┌───────────────────▼─────────────────────────────────────┐
│ Servicio SIGAUD (Node.js 22, incluido en el paquete)     │
│                                                         │
│  Fastify (NestJS)                                       │
│   ├─ /           → archivos estáticos de la interfaz    │
│   ├─ /instalacion    → asistente de instalación (1.ª vez)   │
│   ├─ /api/v1     → API REST (módulos NestJS)            │
│   └─ /salud     → estado del servicio                  │
│                                                         │
│  Módulos de dominio ─ Prisma ─────────────┐             │
│  Trabajos (pg-boss): alertas, correos,    │             │
│   trimestral, verificaciones, respaldos   │             │
└───────┬───────────────┬───────────────────┼─────────────┘
        │ SMTP          │ SMB / ruta UNC    │ TCP 5432
   Servidor de     NAS de la          PostgreSQL 15+
   correo          cooperativa        (base de SIGAUD)
        │
   LDAP/AD (opcional; Microsoft Entra ID retirado, ADR-082)
```

## 2. Tecnologías

| Área | Tecnología | Motivo |
|---|---|---|
| Lenguaje | **TypeScript 5.x** (estricto) en todo el proyecto | Un solo lenguaje y tipos compartidos entre la API y la interfaz |
| *Runtime* | **Node.js 22 LTS**, incluido en el paquete | No se instala aparte; soporte de largo plazo |
| Framework API | **NestJS 11** con adaptador **Fastify** | Módulos, inyección de dependencias, *guards* y estructura predecible para equipos y agentes |
| ORM y migraciones | **Prisma 6** | Esquema declarativo, migraciones SQL versionadas y tipos generados |
| Base de datos | **PostgreSQL 15+** | Robusto, gratuito, con JSONB y triggers para la bitácora inmutable |
| Validación | **Zod** (en `packages/shared`) | Un mismo esquema valida en la interfaz y en la API |
| Cola y programador | **pg-boss** | Trabajos y cron sobre PostgreSQL; no requiere Redis |
| Interfaz | **React 19** + **Vite** | Estándar de la industria y compilado estático |
| Enrutamiento y datos | React Router 7, TanStack Query 5 | Caché, reintentos e invalidación por mutación |
| Formularios | React Hook Form + Zod | Validación tipada con los mismos esquemas |
| Componentes | Propios en `packages/ui` sobre **Radix UI** (accesibles) | Diseño propio y accesibilidad (ver 06) |
| Gráficos | Recharts | Gráficos del dashboard |
| Correo | Nodemailer | SMTP con TLS |
| Excel | `write-excel-file` (escritura) y `read-excel-file` (lectura) | Importación del PAAR y exportación del PAAR, hallazgos, reportes y vencidos (ADR-080) |
| PDF | pdfmake | Reportes y resumen del PAAR sin navegador en el servidor |
| Autenticación | `@node-rs/argon2`, `otplib` (TOTP), `ldapts` (LDAP y sincronización de personas, paginada) | Paquetes mantenidos y sin compilación nativa en destino |
| Registros | Pino | JSON estructurado con rotación de archivos |
| Pruebas | Vitest, Supertest, Testcontainers (solo CI), Playwright | Ver 09 |
| Empaquetado | esbuild (API), Vite (web), Inno Setup (Windows), WinSW (servicio), tar.gz + systemd (Linux) | Ver 10 |

## 3. Estructura del repositorio (monorepo con npm workspaces)

```
apps/
  api/
    src/
      principal.ts            # arranque: modo instalación o modo normal
      aplicacion.modulo.ts
      configuracion/          # lectura de sigaud.configuracion.json y variables de entorno
      instalador/             # asistente /instalacion (solo activo si no está instalado)
      comun/                  # guardias, filtros de error, interceptores, paginación, registro
      dominio/                # reglas puras: máquinas de estado, cálculos (sin Nest ni Prisma)
        hallazgo.estado.ts
        informe.estado.ts
        plan.estado.ts
        riesgo.ts             # nivel de riesgo según la metodología configurada
        capacidad-plan.ts     # horas disponibles y carga por persona
        diferencias-plan.ts   # genera los registros del historial del PAAR
      modulos/
        autenticacion/  usuarios/  roles/  organizacion/  configuracion-auditoria/
        planes/  actividades-plan/  cambios-plan/
        informes/  papeles-trabajo/  hallazgos/  evidencias/
        cargos/  notificaciones/  tablero/  trimestral/
        archivos/  importaciones/  exportaciones/  sistema/  bitacora/
      trabajos/               # definiciones de trabajos pg-boss
      prisma/
        schema.prisma
        migraciones/
        semilla-demo.ts
  web/
    src/
      aplicacion/             # rutas, estructura fija de pantalla, proveedores
      caracteristicas/        # una carpeta por módulo funcional
      i18n/es.json
      biblioteca/             # cliente de la API, utilidades
packages/
  shared/                     # esquemas Zod, tipos, enumeraciones, códigos de error y permisos
  ui/                         # sistema de diseño (botones, tablas, modales, tooltip…)
build/                        # scripts de empaquetado
scripts/                      # utilidades del repositorio (base de datos de desarrollo)
e2e/                          # Playwright
md/                           # documentación (README, AGENTS, CLAUDE y docs/)
```

## 4. Capas del backend

| Capa | Responsabilidad | Puede depender de |
|---|---|---|
| `dominio/` | Reglas de negocio puras: transiciones de estado, cálculos de riesgo, plazos, capacidad y *diff* del plan. Sin E/S. | `packages/shared` |
| `modulos/*/….servicio.ts` | Casos de uso: cargan datos, aplican el dominio, guardan en una transacción, registran la bitácora y encolan notificaciones | `domain`, Prisma, servicios de infraestructura |
| `modulos/*/….controlador.ts` | HTTP: valida la entrada (Zod), aplica permisos (`@RequierePermiso`) y llama al servicio | servicios |
| Infraestructura (`archivos/`, `notificaciones/`, `autenticacion/` y otros) | NAS, SMTP, LDAP, OIDC, Excel y PDF detrás de interfaces | — |

**Regla:** las transiciones de estado se ejecutan **solo** con funciones de `dominio/`, que devuelven el nuevo estado o un error de negocio tipado. Ningún controlador ni servicio cambia `estado` directamente.

## 5. Comunicación entre módulos

- **Llamadas directas** entre servicios para operaciones síncronas (por ejemplo, `hallazgos` consulta a `configuracion-auditoria` el plazo máximo).
- **Eventos de dominio en proceso** (`@nestjs/event-emitter`) para efectos secundarios. Por ejemplo, `informe.emitido` → `notificaciones` encola correos, `hallazgos` pasa los hallazgos a `esperando_respuesta` y `trimestral` registra los datos.
- **Bandeja de salida (*outbox*)**: los eventos que generan correo se guardan en `mensajes_salida` **dentro de la misma transacción**. El trabajo `correo.despachar` de pg-boss los envía con reintentos. Así no se pierden correos si el SMTP falla. Cada despachador "alquila" los mensajes que va a enviar (`proximo_intento_en`), de modo que dos despachadores nunca toman el mismo; un fallo suma un intento y programa el siguiente con espera exponencial (30 s, 1 min, 2 min, 4 min); al quinto fallo el mensaje queda `fallido`. Si el SMTP no está configurado, los mensajes esperan sin gastar intentos.

## 6. Trabajos programados (pg-boss)

| Trabajo | Frecuencia | Qué hace |
|---|---|---|
| `correo.despachar` | continuo | Envía la bandeja de salida (reintentos exponenciales; 5 intentos) |
| `alertas.diarias` | diario 07:00 | Calcula por vencer, vencidos y escalamientos según las reglas de alerta |
| `alertas.resumen_semanal` | lunes 07:30 | Resumen semanal por responsable |
| `suplencias.vencer` | diario 00:05 | Termina las suplencias vencidas |
| `seguimiento.programar` | diario | Avisa de las verificaciones posteriores próximas o vencidas |
| `trimestral.generar` | 1.er día hábil del trimestre | Crea el borrador del informe trimestral |
| `acuses.recordar` | diario | Recordatorio de acuses de recibo pendientes |
| `respaldo.base_datos` | diario 01:00 (configurable) | `pg_dump` incluido en el paquete → carpeta de respaldos con retención |
| `archivos.integridad` | semanal | Verifica las huellas SHA-256 de una muestra de evidencias |

La zona horaria se configura en la instalación (por defecto `America/Guayaquil`).

## 7. Almacenamiento de archivos

- **Proveedor NAS:**
  - ruta raíz configurable (UNC en Windows, `\\NAS01\Auditoria`; punto de montaje CIFS en Linux, `/mnt/auditoria`);
  - estructura `<raíz>/<año>/<código informe>/{01_Informe firmado, 02_Papeles de trabajo, 03_Evidencias/<ID hallazgo>}`;
  - el servicio corre con una **cuenta de servicio** con permiso de escritura solo en esa ruta.
- **Enlaces de SharePoint:** se guarda solo la URL, validada contra los dominios permitidos. No se descarga el contenido.
- **Descargas:** siempre pasan por la API (`GET /api/v1/files/:id`), que valida el permiso, registra el acceso y transmite el archivo. Nunca se expone la ruta del NAS para descarga directa.
- **Subidas:** *streaming*, límite configurable (50 MB por defecto), lista blanca de extensiones y tipos MIME, cálculo de SHA-256 al vuelo y nombre seguro.

### Entrega de la interfaz

El servicio entrega la interfaz compilada (`apps/web/dist`, o la carpeta de `SIGAUD_DIRECTORIO_INTERFAZ`) con `@fastify/static`: `assets/` con caché de un año, `index.html` sin caché y, para cualquier dirección sin extensión que no sea de la API, `index.html` (el enrutador de React decide la pantalla). En desarrollo, `npm run dev` levanta la API (3000) y Vite (5173), que reenvía `/api`, `/salud` y `/instalacion/*` a la API. Ver ADR-026.

## 8. Modo instalación

Al arrancar, `main.ts` busca `sigaud.configuracion.json` en la carpeta de datos:

- **No existe:** levanta solo `/instalacion` (asistente) y `/salud`. Ver el flujo en `10_DESPLIEGUE.md` §3.
- **Existe:** conecta a la base de datos y, si hay migraciones pendientes, se niega a iniciar la API y muestra `/instalacion/actualizacion`. Si no hay pendientes, inicia normalmente.

El asistente genera la clave maestra de cifrado y las contraseñas de los roles de la base de datos, y los escribe en `sigaud.configuracion.json` con permisos restringidos al terminar (escritura atómica). Crea un bloqueo (`instalacion.bloqueo`) que desactiva `/instalacion` y pide el reinicio: `principal.ts` cierra la aplicación y vuelve a arrancar dentro del mismo proceso, ya en modo normal, sin necesidad de reiniciar el servicio del sistema operativo. Las migraciones las aplica el propio servicio (`aplicador-migraciones.ts`) y deja el mismo registro que `prisma migrate`; así el paquete no necesita la herramienta de línea de comandos de Prisma.

## 9. Configuración

| Origen | Contiene |
|---|---|
| `sigaud.configuracion.json` (carpeta de datos, fuera de la carpeta del programa) | Conexión a la base, puerto, certificado, carpeta de registros, secretos |
| Variables de entorno `SIGAUD_*` | Sobrescriben lo anterior (útil en desarrollo y CI) |
| Base de datos (`organizacion`, `configuracion_auditoria`, `configuracion_sistema` y tablas de configuración) | Todo lo funcional: cooperativa, metodología, plazos, roles, SMTP, NAS, autenticación y alertas. Se edita desde la interfaz |

Los secretos guardados en la base (contraseña SMTP, credencial del NAS, contraseña de la cuenta de servicio del directorio) se cifran con AES-256-GCM usando la clave de `sigaud.configuracion.json`.

**En desarrollo:** `@prisma/client` carga `apps/api/.env` al importarse, de modo que sus variables `SIGAUD_*` ganan sobre el archivo de configuración (en producción no existe ese `.env`). Para probar el modo instalación en desarrollo, defina `SIGAUD_URL_BASE_DATOS=` vacío y una `SIGAUD_DIRECTORIO_DATOS` nueva; una variable vacía cuenta como no definida.

## 10. Observabilidad

- Registros JSON (Pino) en `<datos>/logs/`, con rotación diaria y 30 días de retención. Se añade un identificador de petición a cada línea.
- `/salud`: base de datos, cola, escritura en el NAS y último envío de correo correcto. Lo usa el instalador y lo puede vigilar el monitoreo de la cooperativa.
- La pantalla "Sistema" del Administrador muestra la versión, las migraciones aplicadas, el estado de los trabajos, la bandeja de salida y el espacio en disco.
