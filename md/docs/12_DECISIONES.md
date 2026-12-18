# 12 · Registro de decisiones (ADR)

Formato: contexto → decisión → consecuencias. Estado: **Aceptada**, **Propuesta** o **Reemplazada por ADR-xxx**. Agregue las nuevas decisiones al final, sin borrar las anteriores.

---

### ADR-001 · Producto instalable por cooperativa, sin multi-inquilino
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El sistema debe servir a cualquier cooperativa. Los datos de auditoría son sensibles y las cooperativas prefieren alojarlos en su propia infraestructura.
- **Decisión:** Una instalación = una cooperativa, en sus servidores. No hay identificador de inquilino.
- **Consecuencias:** El modelo es más simple. Cada cooperativa actualiza su instalación, por lo que el instalador y el actualizador deben ser muy robustos (Hito 7).

### ADR-002 · TypeScript en todo el proyecto: React en la interfaz y NestJS en el backend
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El responsable del producto pidió una aplicación web con TypeScript y React. Se descartaron PHP (por baja confianza del equipo en la tecnología) y un backend en otro lenguaje (dos lenguajes y tipos duplicados).
- **Decisión:**
  - Interfaz: React 19 + Vite.
  - Backend: Node.js 22 LTS + NestJS 11 (adaptador Fastify).
  - Tipos y esquemas compartidos en `packages/shared` (Zod).
- **Consecuencias:** Un solo lenguaje y validación idéntica en los dos lados. NestJS da una estructura modular predecible, útil para el equipo y para los agentes de IA.

### ADR-003 · Instalación al estilo GLPI, sin Docker: Node.js incluido y asistente web
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** Los equipos de TI de las cooperativas no conocen Docker y esperan una instalación como la de GLPI: copiar, abrir el navegador e ingresar los datos de la base.
- **Decisión:**
  - Instalador de Windows (Inno Setup) y tar.gz de Linux, ambos con **Node.js portable incluido**.
  - El servicio del sistema operativo se registra con WinSW en Windows y systemd en Linux.
  - Asistente web `/instalacion` para la base de datos, la cooperativa y el administrador.
  - El servidor no compila nada.
- **Consecuencias:** Se evitan las dependencias con módulos nativos que requieran compilación (ver ADR-009). El empaquetado es responsabilidad del proyecto (Hito 7).

### ADR-004 · PostgreSQL como único motor de base de datos
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** Soportar varios motores duplica migraciones y pruebas. Se necesitan triggers para la bitácora inmutable, JSONB e índices parciales.
- **Decisión:** PostgreSQL 15+. El instalador de Windows puede instalarlo si la cooperativa no lo tiene.
- **Consecuencias:** Las cooperativas que solo tienen SQL Server deben instalar PostgreSQL (gratuito). Con el instalador incluido, el impacto es menor.

### ADR-005 · Prisma como ORM y herramienta de migraciones
- **Estado:** Aceptada.
- **Decisión:** Prisma 6, con migraciones SQL versionadas y SQL manual para triggers, `CHECK` e índices parciales.
- **Consecuencias:** Tipos generados y migraciones revisables. Para consultas complejas del dashboard se permite `$queryRaw` con `Prisma.sql`.
- **Alternativas consideradas:** Drizzle (menor madurez del sistema de migraciones en su momento) y TypeORM (tipado más débil).

### ADR-006 · Cola y tareas programadas con pg-boss, sin Redis
- **Estado:** Aceptada.
- **Contexto:** Las alertas diarias, los correos con reintento, el trimestral y los respaldos necesitan trabajos en segundo plano. Exigir Redis complicaría la instalación.
- **Decisión:** pg-boss sobre la misma base PostgreSQL, ejecutado dentro del servicio.
- **Consecuencias:** No hace falta configurar tareas en el sistema operativo. Hay que monitorear la cola desde la pantalla "Sistema".

### ADR-007 · Correos con un patrón *outbox*
- **Estado:** Aceptada.
- **Decisión:** Los mensajes se guardan en `mensajes_salida` dentro de la misma transacción de negocio. Un trabajo los envía con reintentos y `clave_deduplicacion`.
- **Consecuencias:** No se pierden correos si el SMTP falla y no se duplican alertas.

### ADR-008 · Archivos en el NAS de la cooperativa; SharePoint solo como enlace
- **Estado:** Aceptada.
- **Contexto:** Las cooperativas ya organizan sus informes en un NAS (`\\NAS\Auditoria\<año>\<informe>`) y algunas usan SharePoint.
- **Decisión:** `AlmacenamientoServicio` escribe en una ruta UNC o un punto de montaje configurable, con la estructura `01_Informe firmado`, `02_Papeles de trabajo` y `03_Evidencias\<ID>`. Para SharePoint solo se guarda la URL, validada por dominio. Las descargas pasan por la API.
- **Consecuencias:** El servicio debe correr con una cuenta con acceso al NAS. La integración con la API de SharePoint queda para una versión futura.

### ADR-009 · Dependencias sin compilación nativa en destino
- **Estado:** Aceptada.
- **Decisión:** Usar paquetes con binarios precompilados para Windows y Linux x64, o JavaScript puro: `@node-rs/argon2`, `ldapts`, `openid-client`, ExcelJS, pdfmake y Nodemailer. Prohibido `node-gyp` en tiempo de instalación.
- **Consecuencias:** El empaquetado es reproducible. Hay que verificarlo en la CI con un *build* limpio para cada plataforma.

### ADR-010 · PDF en el servidor con pdfmake
- **Estado:** Aceptada.
- **Contexto:** Usar Chromium (Puppeteer o Playwright) para generar PDF agrega unos 150 MB y complica el servidor.
- **Decisión:** pdfmake (MIT), con plantillas en código para el resumen del PAAR, el reporte por informe y el trimestral.
- **Consecuencias:** El diseño de los PDF es más limitado que con HTML, pero suficiente para reportes tabulares.

### ADR-011 · Sin "deshacer" genérico: correcciones explícitas y borrado lógico
- **Estado:** Aceptada.
- **Contexto:** El prototipo tiene un botón "Deshacer" para la demostración. En auditoría, eso rompería la trazabilidad.
- **Decisión:** Cada error se corrige con una acción explícita y registrada: retirar, revertir, anular, reabrir, cancelar o editar con motivo. Las entidades usan `eliminado_en`. Bitácora e historial de solo inserción.
- **Consecuencias:** Hay más endpoints de transición, pero cada uno queda auditado.

### ADR-012 · Roles base fijos en el código y roles derivados configurables
- **Estado:** Aceptada (revisable según Q-01).
- **Contexto:** Cada cooperativa nombra distinto a sus órganos (Consejo de Vigilancia, Comité de Auditoría…) y puede tener figuras adicionales. Una matriz de permisos totalmente editable aumenta el riesgo de configuraciones inseguras y la complejidad de las pruebas.
- **Decisión:**
  - Seis roles base con claves fijas, y permisos en `packages/shared/src/permisos.ts`.
  - La cooperativa puede renombrarlos y crear roles derivados que heredan los permisos de una base.
  - Un usuario tiene un solo rol.
- **Consecuencias:** Los permisos se prueban automáticamente (CA-S.1). Si se requiere una granularidad mayor, se evaluará en una versión 2.

### ADR-013 · Todo dato de la cooperativa es configuración
- **Estado:** Aceptada.
- **Contexto:** El Excel de ejemplo del PAAR corresponde a una cooperativa concreta (ficticia), pero el producto es genérico.
- **Decisión:** Son parámetros, editables por la Jefatura en Configuración:
  - cooperativa, segmento y ente de control;
  - equipo de auditoría (columnas de horas dinámicas);
  - escala de riesgo (3–5) con criterios, niveles, colores y frecuencias;
  - catálogo normativo, indicadores y plazos;
  - órgano aprobador y firmas;
  - formatos de código y nombres de los roles.

  Los datos del Excel solo se usan en `seed-demo`.
- **Consecuencias:** Los textos de la interfaz se construyen con la configuración, y las pruebas deben cubrir configuraciones distintas a la de demostración.

### ADR-014 · Sesiones en el servidor con cookie y CSRF, no JWT en el navegador
- **Estado:** Aceptada.
- **Decisión:** Sesión en PostgreSQL y cookie `HttpOnly`/`Secure`, con token CSRF sincronizado.
- **Consecuencias:** La revocación es inmediata (cerrar sesiones de un usuario) y no hay tokens en `localStorage`. Si en el futuro se necesitan integraciones externas, se agregarán tokens de API por separado.

### ADR-015 · Licencia del producto
- **Estado:** Propuesta (pendiente, Q-04).
- **Opciones:** (a) licencia comercial por instalación; (b) código abierto (AGPL-3.0, como GLPI) con soporte pagado; (c) uso interno de una sola cooperativa.
- **Decisión:** Pendiente. Hasta definirla, todas las dependencias deben ser compatibles con las tres opciones (MIT, Apache-2.0, BSD o ISC).

---

### ADR-016 · La documentación vive en `md/`; el código, en la raíz del repositorio
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** Los documentos asumían `docs/`, `AGENTS.md` y `CLAUDE.md` en la raíz. El equipo los tiene reunidos en `md/` y quiere que sea el lugar fijo donde se consulta y se mantiene el contexto del proyecto.
- **Decisión:**
  - Todo el material (README, AGENTS, CLAUDE y `docs/01–12`) permanece en `md/`. Las rutas internas son relativas a esa carpeta.
  - El código va en la raíz: `apps/`, `packages/`, `build/`, `e2e/`.
  - La raíz tiene un `CLAUDE.md` mínimo que importa `md/CLAUDE.md` y `md/AGENTS.md`, para que Claude Code los cargue al abrir el repositorio.
- **Consecuencias:** No hay que reescribir los vínculos entre documentos. Quien edite la documentación debe hacerlo en `md/`, en el mismo cambio que el código (regla de AGENTS §4).

### ADR-017 · Versiones de Node.js y PostgreSQL en desarrollo
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El equipo de desarrollo tiene Node.js 24 y PostgreSQL 18 instalados. El producto empaqueta Node.js 22 LTS y exige PostgreSQL 15 o superior (ADR-003, ADR-004).
- **Decisión:**
  - `engines.node` = `>=22`: en desarrollo se acepta Node 22 o 24; el paquete de publicación lleva Node 22 LTS.
  - La integración continua prueba con Node 22 y con PostgreSQL 15 y 17 (y 18 localmente).
  - No se usan funciones exclusivas de Node 24 ni de PostgreSQL 18.
- **Consecuencias:** Un error que solo aparezca en Node 22 se detecta en la CI y no en el equipo de desarrollo; por eso es obligatorio que la CI use Node 22.

### ADR-018 · Zod 4 y herramientas base del monorepo
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** Al crear el monorepo (T-101), `npm audit` marcó una vulnerabilidad alta en Zod 3 (consumo de memoria al validar colecciones muy grandes). Los documentos piden no publicar con vulnerabilidades altas.
- **Decisión:** Usar **Zod 4** (`^4.6.7`) en `packages/shared` y en la API. Herramientas de desarrollo: Vitest con `unplugin-swc` (necesario para los decoradores de NestJS), ESLint 9 con `typescript-eslint` *strict-type-checked* y `eslint-plugin-security`, Prettier, Husky y `lint-staged`. Todo el proyecto es ESM (`"type": "module"`, `NodeNext`); la API se compila con `tsc -b` y `packages/shared` se consume desde `dist/`.
- **Consecuencias:** Las importaciones relativas llevan la extensión `.js`. Se debe construir `shared` antes de la API (`npm run build` ya lo hace). `eslint-plugin-import` y `eslint-plugin-jsx-a11y` se agregan junto con la interfaz (T-108/T-109).

### ADR-019 · Base de datos de desarrollo propia del proyecto y pruebas con bases temporales
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** Hace falta PostgreSQL real para migraciones y pruebas (09 §1), sin pedir al desarrollador credenciales de un servidor existente ni exigir Docker.
- **Decisión:**
  - `npm run bd:desarrollo:iniciar` crea e inicia una instancia propia con los binarios de PostgreSQL instalados (`scripts/dev-db.mjs`): datos en `.pgdev/` (ignorado por git), puerto 5433, usuario `sigaud` sin contraseña, solo en `127.0.0.1`.
  - Las pruebas de integración crean una **base temporal por suite**, aplican las migraciones con `prisma migrate deploy` y la eliminan al terminar. La conexión administrativa sale de `SIGAUD_TEST_DATABASE_ADMIN_URL` (por defecto, la instancia anterior).
  - La configuración de Prisma está en `apps/api/prisma.config.ts` (la clave `package.json#prisma` está obsoleta).
- **Consecuencias:** La instancia de desarrollo no es para producción. La CI define su propia `SIGAUD_TEST_DATABASE_ADMIN_URL`.

### ADR-020 · Todo el proyecto se escribe en español
- **Estado:** Aceptada (10/11/2026). Reemplaza la regla anterior de "código, base de datos y API en inglés" (AGENTS regla 6 y 07 §1).
- **Contexto:** El equipo y los usuarios del producto son hispanohablantes. El responsable del producto pidió nombres descriptivos en español para variables, constantes, funciones, clases y demás elementos, con comentarios, documentación y mensajes internos también en español, y sin abreviaturas innecesarias.
- **Decisión:**
  - Todo se nombra en español: TypeScript, archivos y carpetas, tablas y columnas, valores de enums, claves de roles y permisos, códigos de error, rutas y campos de la API, variables de entorno, scripts propios de npm y mensajes internos.
  - Identificadores sin tildes ni ñ (`anio`, `tamano`). Los textos para el usuario sí llevan tildes.
  - Se conservan en inglés solo los nombres que imponen el lenguaje, el framework o las dependencias (decoradores, métodos de librerías, archivos de configuración de herramientas, scripts estándar de npm como `dev`, `build` y `test`).
  - Las reglas y el vocabulario viven en `13_VOCABULARIO.md`, que se actualiza en el mismo cambio que introduzca un término nuevo.
  - Se renombró el código de T-101 a T-104 y se reescribieron las dos migraciones, porque todavía no estaban publicadas.
- **Consecuencias:** Los documentos 02, 04, 05 y 07 se tradujeron. Quien se incorpore al proyecto lee un solo idioma. Las dependencias siguen exponiendo nombres en inglés, que se usan tal cual (por ejemplo, `prisma.hallazgo.findMany`).

### ADR-021 · pg-boss, Nodemailer y bandeja de salida con alquiler de mensajes
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** T-105 y T-106 necesitan una cola de trabajos y el envío de correo (ADR-006 y ADR-007).
- **Decisión:**
  - **pg-boss 12** (MIT, Node ≥ 22.12) para los trabajos y el cron; guarda sus tablas en el esquema `pgboss` de la misma base. **Nodemailer** (MIT-0) para el SMTP.
  - Cada módulo registra sus trabajos en `onModuleInit` con `TrabajosServicio.registrar`; el servicio los inicia en `onApplicationBootstrap` y los detiene al cerrar.
  - El despacho de correo se solicita cada 10 segundos (con deduplicación) y, como respaldo, por cron cada minuto.
  - Los mensajes de la bandeja se **alquilan** con `FOR UPDATE SKIP LOCKED` y `proximo_intento_en`: dos despachadores no toman el mismo mensaje y, si el proceso muere a mitad del envío, el mensaje reaparece al vencer el alquiler (5 minutos).
  - 5 intentos con espera exponencial desde 30 segundos. Sin SMTP configurado no se gastan intentos.
  - La guardia de permisos es global y segura por defecto (`@RequierePermiso` o `@Publico`).
  - Los casos de uso reciben el cliente de la transacción (`ClienteBaseDatos`) para que bitácora, bandeja de salida y cambio de datos se confirmen juntos.
- **Consecuencias:** pg-boss necesita permiso para crear su esquema; el asistente de instalación lo prepara con el rol propietario (T-201). El transporte SMTP real se enlaza con la configuración del Administrador en T-306.
- **Riesgo conocido:** la herramienta de Prisma 6 arrastra `deepmerge-ts` < 8 con un aviso de seguridad alto; ver "Pendientes técnicos" en `11_TAREAS.md`.

### ADR-022 · Semilla de demostración determinista y con protecciones
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El producto necesita datos ficticios completos para desarrollar las pantallas, las pruebas de punta a punta (09 §2) y las demostraciones, sin riesgo de mezclarlos con datos reales.
- **Decisión:**
  - La semilla es código TypeScript (`apps/api/src/prisma/semilla/`), no un volcado SQL: usa los mismos nombres y restricciones que la aplicación y se verifica con una prueba de integración.
  - Los datos del PAAR 2027 salen del Excel de ejemplo, copiados como constantes (`datos-plan-2027.ts`) para no depender de un archivo ni del importador (T-405).
  - Las fechas son relativas a la fecha de carga, de modo que siempre hay hallazgos vencidos, por vencer y en plazo.
  - Cada titular de cargo tiene su cuenta de auditado, para poder probar el alcance por fila (un auditado solo ve su cargo).
  - Las contraseñas de demostración (`demo`) se guardan con argon2id (`@node-rs/argon2`, ADR-009), igual que las reales. La política de 12 caracteres rige al crear cuentas, no a las de demostración.
  - Protecciones: se niega si `NODE_ENV=production`, si la base no es local (salvo `SIGAUD_FORZAR_SEMILLA=si`) o si la base ya tiene datos.
- **Consecuencias:** Para volver a cargar la demostración hay que reiniciar la base de desarrollo. La semilla se amplía cuando se agreguen módulos nuevos; los cambios del esquema obligan a mantenerla al día.

### ADR-023 · Ingreso, sesiones y doble factor
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** T-202 a T-204 implementan 08 §1–3. Quedaban detalles por decidir: qué se guarda de la sesión, qué puede hacer una sesión a medio completar y cómo se protegen los códigos.
- **Decisión:**
  - **Sesiones:** la base de datos guarda el SHA-256 del token de la cookie, nunca el token; un volcado de la tabla no permite entrar. La inactividad (30 minutos por defecto, configurable) se mide contra `ultima_actividad_en`, que se actualiza como mucho cada minuto; la duración máxima es de 12 horas.
  - **Sesión parcial:** tras una contraseña correcta con doble factor pendiente se crea una sesión que solo sirve para completarlo (10 minutos). Como todavía no puede consultar `/autenticacion/sesion`, el token CSRF viaja en la respuesta del ingreso. Al completar el doble factor se **rota** la sesión (cookie y token CSRF nuevos).
  - **CSRF:** token sincronizado por sesión en `X-CSRF-Token` más verificación de `Origin`. Solo se exceptúan el ingreso y la recuperación de contraseña, que no tienen sesión.
  - **Bloqueo:** 5 fallos dentro de 15 minutos bloquean 15 minutos. Los códigos de doble factor incorrectos cuentan igual, para que un código de 6 dígitos no se pueda adivinar por fuerza bruta. Un usuario inexistente gasta el mismo tiempo de cálculo que uno real.
  - **TOTP** con `otplib` (MIT): tolerancia de ±30 s y un código ya usado no se acepta de nuevo. El secreto se cifra con AES-256-GCM ligado al contexto `totp:<usuario>`. Los 10 códigos de recuperación (80 bits) se guardan como SHA-256 y se consumen al usarse.
  - **Doble factor obligatorio** por defecto para los roles de auditoría y el Administrador (08 §1); quien ya lo activó siempre lo usa. En la demostración la política es `opcional`.
  - **Límite de peticiones** propio en memoria (`LimitadorPeticiones`): SIGAUD corre como una sola instancia por cooperativa, por lo que no necesita un almacén compartido ni `@fastify/rate-limit`.
  - **Clave maestra** de 32 bytes (`SIGAUD_CLAVE_MAESTRA` o `claveMaestra` en `sigaud.configuracion.json`), obligatoria en modo normal. Si falta, el servicio no inicia y explica qué falta (`abortOnError: false`).
  - Dependencias nuevas: `otplib`, `@fastify/cookie` (MIT) y `@node-rs/argon2`.
- **Consecuencias:** La interfaz debe guardar el token CSRF que recibe en el ingreso y enviarlo en cada petición que cambia datos. LDAP y Entra ID (T-205 y T-206) reutilizan las sesiones y el doble factor. El restablecimiento del doble factor por el Administrador (`DobleFactorServicio.restablecer`) queda listo para T-306.

### ADR-024 · Alcance por fila en los repositorios y matriz automática de acceso
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El permiso por rol no basta: un auditado con `hallazgo.ver` no debe ver los hallazgos de otro cargo (CA-S.2) y el Administrador no debe ver contenido de auditoría (SoD-2). Además, con decenas de rutas por venir, revisar a mano que cada una declare su acceso no escala.
- **Decisión:**
  - Un `AlcanceDatosServicio` traduce el `Actor` en filtros de Prisma (`filtroHallazgos`, `filtroInformes`, `filtroPlanes`). Los repositorios los combinan con los de cada consulta; los controladores nunca filtran por su cuenta (07 §3.5).
  - Fuera del alcance se responde `404`, idéntico al de un recurso inexistente, para no revelar su existencia. Sin alcance sobre un tipo de dato, el filtro no coincide con ninguna fila.
  - "Hoy" para titulares y suplentes se calcula en la zona horaria configurada (`comun/fechas.ts`).
  - Se agregan las rutas de consulta de hallazgos, informes y PAAR (lista y detalle) como base de los módulos de negocio y para poder probar el alcance de extremo a extremo.
  - La **matriz automática** descubre las rutas por reflexión, exige que cada una declare su acceso y comprueba los seis roles contra `permisos.ts`; sirve a las rutas futuras sin tocar la prueba.
- **Consecuencias:** Cada módulo nuevo debe exponer sus lecturas a través de un repositorio que reciba el `Actor`. Las rutas de descarga de archivos (T-501) deberán heredar el alcance del hallazgo o informe al que pertenece el archivo.
- **Actualización (Q-11):** Gerencia y el órgano aprobador ven solo los PAAR aprobados y enviados; el borrador es trabajo interno de Auditoría.

### ADR-025 · Asistente de instalación: token siempre, migraciones propias y roles de base de datos
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** T-201 implementa el asistente de 10 §3.4. Había que decidir cómo se protege, cómo se crea la base sin la herramienta de línea de comandos de Prisma (que no viaja en el paquete) y con qué permisos corre el servicio.
- **Decisión:**
  - **Token siempre:** toda ruta de `/instalacion` (salvo `GET /instalacion/estado`) exige `X-Token-Instalacion`, sin excepción para la IP local. El token (4 grupos de 4 caracteres de un alfabeto sin ambigüedades, unos 80 bits) se escribe en el registro y en `<datos>/instalacion.token`, se compara en tiempo constante y se borra al terminar. Hay un límite de 60 peticiones por minuto y dirección. Con `instalacion.bloqueo` el asistente responde `INSTALACION_BLOQUEADA` aunque el token sea correcto. En modo instalación la protección CSRF por `Origin` no aplica (no hay sesiones ni dirección pública aún); el token la reemplaza.
  - **Migraciones propias:** `aplicador-migraciones.ts` lee las carpetas de `prisma/migraciones`, las aplica cada una en su transacción con el cliente `pg` y registra en `_prisma_migrations` el mismo SHA-256 que calcula Prisma. Es idempotente y falla si una migración ya aplicada cambió en disco. Una prueba comprueba que `prisma migrate status` reconoce el resultado. Dependencia nueva: `pg` 8 (MIT, JavaScript puro; `@types/pg` solo en desarrollo).
  - **Roles:** con un usuario que pueda crear roles se crean `sigaud_propietario` (dueño de todo, para las actualizaciones) y `sigaud_aplicacion` (datos solamente), con contraseñas aleatorias de 192 bits; los privilegios están en 04 §6. pg-boss ejecuta `CREATE SCHEMA IF NOT EXISTS`, que exige `CREATE` en la base; se concede ese permiso al rol de aplicación (puede crear esquemas, no objetos en `public`). Una prueba arranca el servicio en modo normal con ese rol para confirmarlo.
  - **Estado en memoria:** los pasos son repetibles y nada se persiste hasta el final. El correo y el NAS se prueban en el paso 8 pero se guardan al finalizar, cuando la clave maestra definitiva ya existe; así la contraseña del SMTP se cifra con la clave que quedará en la configuración.
  - **Reinicio en proceso:** `finalizar` pide el reinicio a `ControlReinicio` y `principal.ts` cierra la aplicación y vuelve a leer la configuración dentro del mismo proceso. No se depende de un supervisor externo.
  - **Protección contra reinstalar:** el asistente se niega (`BASE_DATOS_EN_USO`) si la bitácora de la base tiene acciones que no empiezan por `instalacion.`.
  - **Jefatura:** el paso 7 pide también una contraseña (la misma política que el Administrador) en lugar de un enlace de activación; así el correo no es requisito para instalar. Una misma persona no puede tener ambos roles (`UN_ROL_POR_PERSONA`).
- **Consecuencias:** La interfaz del asistente (T-201b) debe guardar el token que escribe la persona y enviarlo en cada llamada. La escucha HTTPS propia y la ruta de actualización (`/instalacion/actualizacion`, T-702) quedan pendientes. Las acciones del asistente quedan en la bitácora como `instalacion.*` con el actor "Asistente de instalación".
- **Actualización (T-201b):** la pantalla `/instalacion` de la interfaz recuerda el token solo en `sessionStorage` de la pestaña y lo valida con `GET /instalacion/requisitos`. Lee el avance con `fetch` y no con `EventSource`, porque este no permite enviar la cabecera del token; si el flujo se corta, vuelve a conectar y el servidor reenvía el último avance. Tras recargar o reiniciar el servicio retoma en el primer paso que `GET /instalacion/estado` no da por completo. Cada paso se monta con `key`, para que el formulario de la Jefatura no herede los datos del Administrador. Al finalizar espera a que `/salud` informe `modo: normal` (hasta 60 s) antes de ofrecer el ingreso.

### ADR-026 · Interfaz React: paquetes, estructura y entrega desde el servicio
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** T-108 y T-109 crean `packages/ui` y `apps/web`. Hacía falta fijar las dependencias, cómo se entrega la interfaz sin un servidor web aparte (8 y 10 piden un solo servicio) y cómo se decide qué ve cada rol.
- **Decisión:**
  - **Paquetes nuevos** (todos MIT, salvo la fuente que es OFL; ninguno compila código nativo): `react` y `react-dom` 19, `react-router` 8, `@tanstack/react-query` 5, `react-hook-form` y `@hookform/resolvers`, `@radix-ui/react-{dialog,tooltip,tabs,toast}`, `lucide-react` (ISC), `@fontsource/public-sans` (OFL-1.1, empaquetada: sin CDN), `qrcode` (código QR del doble factor), `vite` y `@vitejs/plugin-react`, `@fastify/static` en la API. Solo desarrollo: `jsdom`, `@testing-library/*`, `@types/react*`, `@types/qrcode`, `eslint-plugin-react-hooks` y `eslint-plugin-jsx-a11y` (las reglas de accesibilidad de 06 §9 se hacen cumplir en el lint).
  - **`packages/ui` sin compilar:** se consume como código fuente desde `apps/web` (Vite lo compila); no hay un paso de construcción más. Los nombres de componentes y propiedades van en español (13 §10).
  - **Entrega desde el servicio:** `@fastify/static` sirve `index.html` y `assets/`; los archivos de `assets/` se guardan un año en caché (nombre por contenido) y `index.html` nunca. Una dirección sin extensión que no sea de la API devuelve `index.html` y decide el enrutador de React; un archivo o una ruta de la API inexistente responde 404 en JSON. En desarrollo Vite (puerto 5173) reenvía `/api`, `/salud` y las subrutas de `/instalacion/` al puerto 3000, de modo que el navegador usa un solo origen y no hace falta CORS.
  - **Cabeceras de seguridad** (08 §6): todas las respuestas llevan CSP, `nosniff`, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy`; HSTS solo si la dirección pública es HTTPS.
  - **Menú por permisos, no por nombre de rol:** la barra lateral se arma con los `permisos` de `GET /autenticacion/sesion`, porque la cooperativa puede renombrar los roles (RF-96). Una prueba comprueba el menú de cada rol contra 06 §2. La API vuelve a validar siempre; el menú es solo comodidad.
  - **Sesión en la interfaz:** la cookie es `HttpOnly` y el token CSRF vive solo en memoria (se recupera con `GET /autenticacion/sesion` al recargar). Si una petición recibe `NO_AUTENTICADO` se vuelve al ingreso con el aviso de sesión terminada. Una sesión parcial (falta el doble factor) retoma el paso del código al recargar.
  - **Textos** en `apps/web/src/i18n/es.json`, con `t('clave')`; los errores de la API se traducen por su código (`errores.*`).
- **Consecuencias:** El buscador, la campana y el contador de "Por aprobar" de la barra quedan para cuando existan sus endpoints. T-201b reutiliza `Pasos`, `Modal` y `CampoTexto`; su pantalla vive en la ruta `/instalacion` de la interfaz y llama a las subrutas `/instalacion/*` de la API. Los servidores con HTTP plano no reciben HSTS, y las cookies seguras siguen dependiendo de la dirección pública (ADR-025).

### ADR-027 · Configuración de auditoría: borrador de metodología, versiones y logo en JSON
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El Hito 3 (T-301 a T-304) implementa la configuración que alimenta al PAAR. Varias reglas no estaban fijadas: qué pasa con los datos cuando cambia la escala, cómo se valida que los niveles cubran todos los puntajes, cómo se evitan pisotones entre dos personas y cómo llega el logo.
- **Decisión:**
  - **Los niveles cubren todos los puntajes:** además de umbrales distintos y entre 1 y n² (CA-13.1), uno debe empezar en 1; de lo contrario habría puntajes sin nivel. Esta regla es derivada y se puede revisar. Las reglas puras viven en `packages/shared/src/metodologia.ts` (`validarEscala`, `validarNiveles`, `nivelDePuntaje`) y las usan la API, la interfaz y los reportes futuros.
  - **Cambiar el tamaño de la escala** es una sola operación con los niveles (`PUT /escala-riesgo` acepta `niveles`), porque reducirla puede invalidar los umbrales vigentes. Solo se acotan las unidades de los PAAR en borrador; los aprobados y enviados conservan lo evaluado (AGENTS regla 4). La interfaz trabaja sobre un borrador local, muestra el mapa de calor en vivo y guarda todo junto.
  - **Control de versión** con `updateMany … where version = n`: la actualización es atómica y, si no coincide, responde `CONFLICTO_VERSION` y la interfaz recarga lo vigente. La cooperativa (`organizacion`) no tiene columna `version`: es una sola fila y gana la última escritura.
  - **Guardar al salir del campo** (06 §6) para los datos simples; la metodología se guarda con un botón porque sus partes dependen entre sí.
  - **Logo en base64 dentro del JSON** y no en *multipart*: pesa como máximo 400 KB y así no se agrega `@fastify/multipart`. Se comprueba la firma del archivo (PNG y JPEG) y que un SVG no tenga scripts ni controladores de eventos; al servirlo lleva `Content-Security-Policy: default-src 'none'; sandbox`, así que abierto directamente no puede ejecutar nada. Las cabeceras de seguridad no pisan una política que la ruta ya fijó.
  - **Equipo:** quitar a alguien con horas está prohibido (RF-91); la alternativa es desactivarlo. Al quitar a alguien sin horas, el catálogo normativo conserva sus actividades sin responsable.
  - **Indicadores:** las rutas usan el `id` (UUID) y no la clave; los automáticos no se eliminan y su operador es fijo.
  - **Bitácora:** cada cambio guarda solo los campos modificados, con su valor anterior y el nuevo, en la misma transacción (CA-13.4; el nombre de la acción es `configuracion.actualizada`).
- **Consecuencias:** El PAAR (Hito 4) debe leer la escala y los niveles de aquí y no guardar copias. Si la cooperativa necesita revisar quién cambió qué, la bitácora ya lo tiene. Los roles (T-305) se agregan a la misma pantalla y al mismo `GET /configuracion/auditoria`.

### ADR-028 · Plan anual híbrido PAA + PAAR: cobertura obligatoria por riesgo, orden sugerido y solicitudes de la dirección
- **Estado:** Aceptada (10/11/2026).
- **Contexto:** El responsable del producto pidió un enfoque híbrido. El PAA tradicional organiza el año con criterios normativos, de periodicidad o por solicitud de la alta dirección; el PAAR parte de la matriz de riesgos y exige que las áreas con mayor riesgo se programen primero. Ya existían los tipos de trabajo, la matriz y el indicador de cobertura, pero faltaba decidir qué significa "obligatoriamente" y cómo se controla "primero".
- **Decisión (respuestas del responsable del producto):**
  - **Un solo plan.** No hay dos documentos: el "PAAR" es el plan anual completo. La matriz de riesgos decide qué es obligatorio y en qué orden; los trabajos normativos, continuos y las solicitudes de la dirección completan el cronograma y la carga de horas.
  - **Obligatoriedad = advertir y exigir justificación (RF-24, RF-25).** Toda unidad de los niveles obligatorios debe tener al menos una actividad. Si no la tiene, el plan solo se aprueba con una justificación escrita por unidad (campo `justificacion`, que ya existía). No es un bloqueo sin salida ni un simple aviso.
  - **Qué niveles:** los `N` de mayor umbral, con `N` = `niveles_cobertura_obligatoria`, parámetro de Configuración de auditoría con valor por defecto 2 (AGENTS regla 1: no se fija en el código). El indicador automático de cobertura puede seguir midiendo el nivel más alto.
  - **Orden = sugerido, no exigido (RF-26).** El cronograma muestra el ranking por puntaje con el mes de inicio de cada unidad y advierte si un trabajo basado en riesgo de menor puntaje empieza antes que uno de mayor puntaje. No impide guardar ni aprobar. Se compara el mes de inicio solo entre los trabajos basados en riesgo: los normativos, continuos y las solicitudes tienen su propia fecha.
  - **Nuevo tipo de trabajo `solicitud_direccion`.** Con `solicitada_por` (obligatorio) y `fecha_solicitud`; no necesita unidad de la matriz. Los CHECK de la base lo hacen cumplir.
  - **Reglas puras compartidas** en `packages/shared/src/reglas-plan.ts` (`evaluarCobertura`, `evaluarOrden`, `ordenSugerido`, `nivelesObligatorios`): la API las usa al aprobar y la interfaz para el panel de prioridad, así ambos dicen lo mismo.
- **Consecuencias:** La migración `agregar_solicitud_direccion` agrega las dos columnas de `actividades_plan` y `niveles_cobertura_obligatoria`. Las tareas T-401, T-403, T-404 y T-408 incorporan estas reglas (la validación de aprobación y el panel de prioridad llegan con ellas). La importación de Excel (T-405) debe aceptar el tipo nuevo. El historial del PAAR registra las justificaciones. Queda pendiente decidir, cuando se construya el panel, si el ranking también se exporta a Excel y al resumen para el órgano aprobador (T-413).

### ADR-029 · PAAR, entrega 1: plan, matriz de riesgos y recursos
- **Estado:** Aceptada (11/11/2026).
- **Contexto:** El Hito 4 empieza por el plan en sí (T-401 parcial, T-402, T-403, T-407 y T-408). Había reglas por decidir: cómo se calculan las horas disponibles, qué copia un plan nuevo, qué pasa con el año de un borrador eliminado y qué justificación exige la cobertura por riesgo.
- **Decisión:**
  - **Horas disponibles igual al Excel (decisión del responsable del producto).** `bruta = personas × días × horas por día`; la capacitación es **por persona** (`personas × horas`); la administración y la reserva son un porcentaje de la capacidad **bruta**, **redondeadas a la decena** con el criterio de `REDONDEAR(x; -1)` (748,8 → 750). Con los supuestos de la demostración da 7 488 − 320 − 750 − 750 = **5 668 h** y 1 417 por persona. Está en `packages/shared/src/capacidad-plan.ts` y lo usan la API y la interfaz. Cada tipo de trabajo tiene su destino de horas (riesgo, normativa, continua, solicitud de la dirección) además de seguimiento e informes.
  - **Corrección a ADR-028:** la justificación de que una unidad obligatoria quede sin trabajo (RF-25) no puede ser el campo `justificacion`, que sustenta la *calificación* del riesgo y que la demostración llena en todas las unidades; la regla habría quedado siempre satisfecha. Se agrega `unidades_auditables.justificacion_sin_trabajo` (vacía = sin justificar) y `reglas-plan.ts` la usa. No se arrastra a un plan nuevo: es de cada año.
  - **Un año, un plan vigente.** El año es único solo entre planes no eliminados (índice parcial); eliminar un borrador es un borrado lógico que libera el año. La migración `anio_unico_entre_planes_vigentes` cambia el índice único por uno parcial.
  - **Plan nuevo.** *En blanco* conserva la matriz y los supuestos del último plan vigente y toma el contexto de la cooperativa (`organizacion`); sin plan previo nace con los supuestos iniciales (240 días, 8 h, 40 h de capacitación, 10 % y 10 %) y tantas personas como integrantes activos. *Copia* trae además objetivos, brechas, horas y trabajos, todos en `planificada`, sin las solicitudes de la dirección ni los trabajos cancelados.
  - **Ciclo de vida en el dominio** (`dominio/plan.ts`, funciones puras con pruebas): se aprueba con acta, al menos una actividad y cobertura completa; se anula solo desde Aprobado y con motivo; el envío exige un plan aprobado y una fecha no futura, y si pasó la fecha límite configurada se registra igual y se marca `fueraDePlazo` (se avisa, no se impide). Las transiciones son atómicas (`updateMany … where estado = …`).
  - **Historial y bitácora.** Cada operación escribe, en su transacción, renglones en `historial_cambios_plan` (uno por campo cambiado, con `fase_borrador`) y una entrada de bitácora. Las justificaciones de cobertura quedan en el historial al aprobar (CA-01.6). El motivo de eliminar un borrador es opcional.
  - **Permisos.** Todo lo que modifica la matriz, el contexto y los supuestos es de la Jefatura (`plan.editar_matriz`, 02 §2); el Auditor crea y elimina borradores. Gerencia y el órgano ven los planes solo desde su aprobación (Q-11), también la capacidad y la prioridad.
  - **Interfaz.** Ruta `/paar` (lista y «Nuevo plan») y `/paar/:anio` con Resumen, Matriz de riesgos y Recursos. Antes de pedir el acta, el diálogo de aprobación muestra lo que impediría aprobar con la misma regla que aplica la API.
- **Consecuencias:** Las actividades y el cronograma (T-404) deben respetar el tipo `solicitud_direccion` y alimentar las horas por destino. El aviso «listo para revisión» y la lectura del historial quedan pendientes (T-601, T-410). La importación desde Excel (T-405) agrega el origen `importacion`.

### ADR-030 · PAAR, entrega 2: actividades, cronograma y catálogo normativo
- **Estado:** Aceptada (11/11/2026).
- **Contexto:** Con el plan, la matriz y los recursos en pie (ADR-029), faltaba el centro del PAAR: los trabajos del año, en qué meses se hacen y cuántas horas tiene cada persona (T-404, T-406 y el analizador de periodos de T-401).
- **Decisión:**
  - **Analizador de periodos puro y compartido** (`packages/shared/src/periodos.ts`). `analizarPeriodo(texto)` devuelve `{meses, reconocido}`: entiende «Mar–may», «Ene–feb y jul», «Oct», «Todo el año», nombres completos y sin tildes, rachas que cruzan el año («Nov–feb») y las periodicidades mensual, bimestral, trimestral, cuatrimestral y semestral (los meses de cierre de cada periodo). Lo que no entiende («Según calendario SEPS», «Anual») no marca ningún mes y se informa como no reconocido: nunca se inventa un mes (CA-01.1). `describirMeses` hace el camino inverso para el historial y las listas. Lo usarán la API, la interfaz y la importación de Excel (T-405).
  - **Reglas de la actividad en el dominio** (`dominio/actividad.ts`, funciones puras): una actividad *basada en riesgo* exige unidad; una *solicitud de la dirección* exige `solicitada_por`; `solicitada_por` y `fecha_solicitud` en cualquier otro tipo se rechazan (`NO_APLICA`, CA-01.9), aunque al cambiar una solicitud a otro tipo se limpian solos. El código lo asigna el servidor: el de la unidad si está libre y, si no, el prefijo del tipo con el siguiente número libre (`N`, `S`, `C`, `A`); como la clave única `(plan_id, codigo)` incluye las eliminadas, un código eliminado no se reutiliza.
  - **Edición solo en borrador** y por quien tiene `plan.editar_borrador` (Auditor y Jefatura); sobre un plan aprobado responde `PLAN_BLOQUEADO` hasta que T-409 convierta el cambio en solicitud. Control de edición simultánea con `version` (también en el clic del mes) y sin historial ni versión nueva cuando un cambio no modifica nada. Cada campo cambiado deja una fila en `historial_cambios_plan` (los meses se escriben como «Mar–may → Mar–jun») y una entrada de bitácora, en la misma transacción.
  - **Horas por persona** solo de integrantes activos del equipo, sin repetir persona; guardar `horas` reemplaza las de la actividad. Alimentan la capacidad y la carga por persona (RF-16) sin cálculo aparte.
  - **Catálogo normativo** (RF-21): `actividades_plan.actividad_normativa_id` (nulo, ON DELETE SET NULL) marca de qué ítem viene una actividad para no agregarlo dos veces; al agregar se toman los meses del analizador, la periodicidad como texto del periodo y las horas sugeridas para su responsable. Quien elimina la actividad libera el ítem. La demostración enlaza sus normativas al catálogo.
  - **Cronograma como componente de `packages/ui`** (`Cronograma`): tabla con una fila por actividad y 12 meses; en modo editable cada mes es un botón con `aria-pressed` y la barra lleva el color del nivel de riesgo de la unidad más una marca visible (06 §5: el color nunca es el único indicador). En solo lectura el mes programado se lee en voz alta. La interfaz ignora un clic mientras se guarda el anterior, para no mandar una versión ya vencida.
- **Consecuencias:** No se agregó ninguna dependencia. T-409 debe convertir estas mismas operaciones en solicitudes de cambio cuando el plan esté aprobado y agregar la barra rayada de lo pendiente; T-405 reutiliza `analizarPeriodo`; T-410 lee el historial que estas operaciones ya escriben. El contexto del plan sigue sin edición en pantalla.

### ADR-031 · PAAR, entrega 3: cambios al plan aprobado, historial, ejecución e indicadores
- **Estado:** Aceptada (11/11/2026).
- **Contexto:** Con las actividades en borrador (ADR-030), faltaba lo que ocurre después de aprobar el plan: cambiarlo con control (F-03), leer su historial (RF-19), ejecutar los trabajos (F-02) y medirlos (RF-21).
- **Decisión:**
  - **Una sola ruta para pedir cambios.** `POST /planes/:anio/solicitudes-cambio` con `tipo` `agregar`, `modificar`, `reprogramar` o `cancelar` y `motivo` obligatorio, en lugar de una ruta por acción. Las rutas de edición directa siguen respondiendo `PLAN_BLOQUEADO`. La Jefatura, que también resuelve, aplica su propio cambio en el mismo acto (la solicitud nace `aplicada`); la de un Auditor queda `pendiente` hasta que la Jefatura la aprueba (`aplicada`) o la rechaza con motivo. Nadie aprueba lo que pidió.
  - **Un alta pendiente existe, pero no cuenta.** La actividad se crea de una vez, marcada `no_planificada` y enlazada a su solicitud, y se excluye de las horas, de la cobertura por riesgo, de los indicadores y de la copia del plan mientras esté pendiente (`ACTIVIDAD_VIGENTE` en `planes.datos.ts`). Si se rechaza, se da de baja. Se pidió así CA-01.4: aparece rayada y suma al aprobarse.
  - **Reprogramar por mes de inicio.** `mesDestino` es el mes en que pasa a empezar la actividad y sus demás meses conservan la separación (marzo–mayo a junio da junio–agosto); no puede pasarse de diciembre. Es una decisión de diseño por falta de una regla escrita (RF-18 solo dice «reprogramar»): si el negocio prefiere elegir los meses uno a uno, `modificar` ya lo permite.
  - **Validar al pedir, no al aprobar.** Los datos propuestos se comprueban con las mismas reglas del borrador (unidad, solicitante, personas, que algo cambie) cuando se envía la solicitud, para que la Jefatura nunca reciba una que no se pueda aplicar. Una actividad con un cambio sin resolver no admite otro (`CAMBIO_PENDIENTE`) ni se inicia; una ejecutada o cancelada, tampoco (`ACTIVIDAD_CERRADA`).
  - **Al anular la aprobación** las solicitudes pendientes se rechazan solas con ese motivo, sus altas se dan de baja y las demás actividades quedan libres.
  - **Historial legible y estable.** `GET /planes/:anio/cambios` va paginado y puede filtrar por fase (borrador o formal). Como las filas de una operación comparten la hora de la transacción, se agrega `historial_cambios_plan.secuencia` (bigserial) para ordenarlas como se escribieron. Se exporta a **CSV** sin dependencias nuevas (con BOM para Excel y neutralizando celdas que empiezan con `=`, `+`, `-` o `@`); el `.xlsx` queda para T-413, que necesita una librería.
  - **Ejecución como máquina de estados pura** (`dominio/ejecucion.ts`, con pruebas): quien aprueba programas inicia sin esperar aprobación; lo que inicia un Auditor queda `inicio_por_aprobar`. Cada transición se aplica con `updateMany … where estado = …`, de modo que dos personas no se pisan. La declaración «tengo un posible conflicto» no deja iniciar (`INDEPENDENCIA_NO_DECLARADA`). Devolver deja la actividad `planificada` con la nota; revertir el inicio borra el inicio registrado y reabrir borra las horas reales, y ambos dejan su renglón en el historial. Las áreas a notificar se leen de `GET /cargos`, una lectura mínima hasta T-307.
  - **Indicadores sin inventar datos.** Se calculan `cumplimiento`, `cobertura` y `desviacion_horas` con las fórmulas de `05 §4.4`. Los que dependen de informes, hallazgos o de fechas de entrega salen `sin dato` con el motivo, en lugar de un número que no se puede sostener. Los manuales los registra la Jefatura (`plan.editar_matriz`) en cualquier estado del plan y quedan en el historial.
- **Consecuencias:** No se agregó ninguna dependencia. La migración `agregar_secuencia_al_historial_del_plan` solo agrega una columna. Quedan pendientes los avisos por correo de cambios e inicios (T-601), la bandeja «Por aprobar» (T-603), el informe vinculado al cierre (Hito 5) y la definición de cómo medir «normativas a tiempo».

### ADR-032 · Informes y archivos en el NAS (Hito 5, entrega 1)

- **Estado:** aceptada (11/11/2026).
- **Contexto:** El Hito 5 abre con el ciclo del informe (F-04): registrarlo, cargar papeles de trabajo, revisarlo y emitirlo. Eso exige subir archivos al NAS (RF-30, RF-46, 03 §7).
- **Decisiones:**
  - **Dependencia nueva: `@fastify/multipart`** (licencia MIT, mantenida por el equipo de Fastify, usa `@fastify/busboy`, sin código nativo ni servicios externos). Es la forma oficial de leer formularios con archivos en Fastify y permite la subida en *streaming*. La alternativa (archivos en base64 dentro del JSON) solo sirve para archivos pequeños, como el logo.
  - **`AlmacenamientoServicio`** (`modulos/archivos/`): lee la raíz de `configuracion_sistema.almacenamiento` (`raiz`, y opcionalmente `tamanoMaximoMb`, `extensiones` y `dominiosSharePoint`), crea `<año>/<código>/{01_Informe firmado, 02_Papeles de trabajo, 03_Evidencias}`, guarda el archivo en *streaming* con la huella SHA-256 calculada al vuelo, y nunca pisa un archivo existente (agrega ` (2)`, ` (3)`… con `open(…, 'wx')`). Si se supera el tamaño o la escritura falla, borra lo escrito. El nombre se sanea (sin carpetas, sin caracteres prohibidos en Windows, longitud acotada) y el tipo MIME sale de la extensión, no de lo que diga el cliente. El máximo configurable lo aplica el servicio; `@fastify/multipart` solo pone un techo de 1 GiB.
  - **El informe se puede registrar sin NAS configurado:** `carpeta_nas` queda en `null` y la carpeta se crea al subir el primer archivo; subir sin la raíz configurada responde `422 ALMACENAMIENTO_NO_DISPONIBLE`. Los enlaces de SharePoint se validan contra `dominiosSharePoint` (por defecto `sharepoint.com` y sus subdominios) y deben ser HTTPS.
  - **Descarga solo por la API** (`GET /archivos/:id`): el archivo se entrega si pertenece a un papel de trabajo de un informe que la persona puede ver **y** es del equipo de auditoría. Gerencia, el órgano aprobador y los auditados ven el informe emitido, pero **no sus papeles** (son material interno); el Administrador no accede (SoD-2). Cada descarga queda en la bitácora (`papel_trabajo.descargado`). El rastro de apertura de las evidencias (`accesos_evidencia`) llega con T-509.
  - **Devolver un informe** lo deja en el estado propio `devuelto` con la observación visible; al corregirlo se vuelve a enviar (resuelve Q-07).
  - **Quién hace qué:** solo el **dueño** (quien lo registró) edita, elimina, envía a revisión, retira y registra la reunión de cierre (Q-10). La Jefatura (u otro revisor) devuelve y emite; nadie revisa ni emite el informe de un Auditor siendo su dueño. El informe de la Jefatura pasa de borrador a emitido (SoD-5). Subir y quitar papeles: el dueño o la Jefatura; el visto bueno lo da la Jefatura y no a un papel que ella misma subió, salvo en un informe de la Jefatura. Hasta que se emite, los papeles se pueden cargar; después el expediente queda cerrado.
  - **Emitir** exige todos los papeles con visto bueno y la reunión de cierre (RF-34; sin papeles, esa parte se cumple por vacío). Al emitir se crean las distribuciones (Gerencia y órgano aprobador) y una encuesta por cada área con hallazgos. **Revertir** la emisión exige el motivo, solo procede si ningún hallazgo salió de `esperando_respuesta` ni tiene plan, vuelve el informe a `borrador` y deshace la distribución y las encuestas.
  - **Código del informe:** `{aaaa}` es el año de la fecha de negocio y `{n}` el mayor consecutivo ya usado de ese origen y año más uno (los códigos eliminados cuentan, porque son únicos). Si dos informes calculan el mismo número a la vez, se reintenta.
  - **La API entrega `acciones` en el detalle** (qué puede hacer quien consulta, según su permiso, su relación con el informe y su estado) para que la interfaz no duplique las reglas.
- **Acuse y encuesta (T-505):** el acuse lo dan Gerencia y el órgano aprobador, cada uno en su fila de la distribución. La encuesta la responde el titular o suplente vigente del área; se guarda quién respondió solo para evitar duplicados y la bitácora registra únicamente que se respondió. El resultado es agregado y anónimo para todo el equipo de auditoría (Q-05, decisión provisional). El auditado llega a la encuesta por `/informes/:id/encuesta` (el enlace irá en el correo, T-601).
- **Pendiente:** los correos de la emisión a los responsables (plantillas, T-601) y la bandeja «Por aprobar» con los acuses (T-603).

### ADR-033 · Hallazgos, entrega 1: cargar, editar, eliminar, alertas y exportación (T-506)

- **Estado:** aceptada (12/11/2026).
- **Decisiones:**
  - **Quién y cuándo:** el hallazgo lo carga el dueño del informe mientras este es borrador o está devuelto (F-04, paso 2). Solo quien lo levantó lo edita o elimina (Q-10). Con el informe en revisión no se toca (primero se retira el envío); con el informe emitido solo si el hallazgo sigue en `esperando_respuesta` (el responsable no registró nada) y entonces se avisa por correo a los titulares y suplentes vigentes del área; si ya actuó, `HALLAZGO_CON_ACTIVIDAD` (RF-51).
  - **Código:** `<código del informe>-<n>`, con `n` el mayor usado más uno (los eliminados cuentan, el código es único). Los de reincidencia (`-R`) los crea T-512.
  - **Entregable esperado:** se crea con el hallazgo (uno por hallazgo, RF-45) y se edita con él.
  - **Historial:** el alta, la edición (con los campos que cambiaron) y la baja (con el motivo) se registran en `eventos_hallazgo` y en la bitácora (antes y después). Editar sin cambios reales no toca la versión, el historial ni avisa a nadie.
  - **Alertas (RF-50):** `sin_plan` = esperando respuesta o plan devuelto; `cerrado` = completado, riesgo asumido o desestimado; con plazo corriendo (en curso y evidencias por revisar) es `vencido` si la fecha compromiso ya pasó, `por_vencer` si faltan 0 a N días (N = `dias_por_vencer`, hoy incluido) y `en_plazo` si faltan más. Los estados que esperan una decisión no tienen alerta. La regla vive en `shared/reglas-hallazgo.ts` y el filtro de la lista la repite en términos de la base de datos; una prueba comprueba que coinciden.
  - **Exportación:** CSV con BOM (Excel lo abre con tildes) y protección contra inyección de fórmulas, con los mismos filtros y el mismo alcance que la lista (`comun/csv.ts`, también usado por el historial del PAAR). El `.xlsx` llega con T-413.
  - **Aviso al responsable:** sale por la bandeja de salida en la misma transacción, con un texto simple; la plantilla definitiva llega con T-601.
  - **Interfaz:** la lista de hallazgos con filtros (estado, riesgo, tipo de auditoría, alerta) y exportación, y una tarjeta «Hallazgos del informe» en el detalle del informe para agregar, editar y eliminar. El panel de detalle completo es T-513.
- **Pendiente:** respuesta del área y plan de acción (T-507), riesgo asumido (T-508), evidencias (T-509), cierre (T-510), reprogramación (T-511), verificación posterior (T-512).

### ADR-034 · Hallazgos, entrega 2: respuesta del área, plan de acción y discrepancia (T-507)

- **Estado:** aceptada (12/11/2026).
- **Decisiones:**
  - **El plazo máximo se cuenta desde el día de la respuesta** (decisión del usuario): la fecha límite es la fecha de la respuesta más 90, 180 o 365 días según el riesgo (configurable). La fecha propuesta puede ser hasta ese último día; una posterior marca `excede_plazo` y pide, además del auditor, la aprobación de la Jefatura (RF-42). La fecha propuesta debe ser posterior a hoy.
  - **Quién responde:** solo el titular o suplente vigente del área del hallazgo, con el informe emitido; el resto responde `404` o `403`. Se responde desde `esperando_respuesta` o `plan_devuelto`; una respuesta nueva marca como `reemplazado` el plan que quedó devuelto o abierto.
  - **Tres posturas:** acepta (crea el plan en `pendiente_auditor` y el hallazgo pasa a `plan_por_aprobar_auditor`), discrepa (plan `discrepancia_abierta`, hallazgo en `discrepancia`) o asume el riesgo (crea el registro en `riesgos_asumidos` pendiente de la Gerencia y el hallazgo pasa a `riesgo_por_aprobar_gerencia`; la decisión es T-508).
  - **Revisión del plan (SoD-3):** el 1.er nivel es solo del auditor dueño del hallazgo; si el plan excede el plazo, pasa a `plan_por_aprobar_jefatura` y lo aprueba la Jefatura. Si el dueño es la propia Jefatura, no hay un revisor superior y aprueba una sola vez (SoD-5). Al aprobar, la fecha propuesta pasa a ser la fecha compromiso y se conserva como original; el hallazgo queda `en_curso`. Al devolver, el área ve la observación.
  - **Discrepancia:** el auditor dueño la **mantiene** (el hallazgo pasa a `plan_devuelto` y el área debe presentar un plan) o **acepta el descargo** (`desestimado`, con `cerrado_el` de hoy; se informa en el trimestral, T-701).
  - **Concurrencia:** cada transición cambia el estado con `updateMany … where estado = …`; si otra persona decidió antes, responde `409 TRANSICION_INVALIDA`.
  - **Rastro:** cada paso deja su evento en `eventos_hallazgo` (`plan_enviado`, `plan_aprobado_auditor`, `plan_aprobado`, `plan_devuelto`, `discrepancia_enviada`, `discrepancia_mantenida`, `descargo_aceptado`, `riesgo_asumido_propuesto`) y su renglón en la bitácora.
  - **La API entrega `acciones` y `plazoMaximo`:** cada hallazgo trae qué puede hacer quien consulta (`responder`, `revisarPlan`, `decidirDiscrepancia`) y, en el detalle, el plazo máximo y la última fecha permitida si se respondiera hoy.
  - **Interfaz:** pantalla de detalle `/hallazgos/:id` con los datos, la respuesta del área, el plan y el historial, y las acciones de cada rol; el auditado llega por «Mis hallazgos». El panel completo (evidencias, bitácora completa) es T-513.
  - **Riesgo asumido (T-508, RF-44, SoD-7):** lo aprueba o rechaza solo la Gerencia (permiso `riesgo_asumido.aprobar`; ningún auditor). Al aprobar, el hallazgo queda `riesgo_asumido` con `cerrado_el` de hoy —un cierre distinto de «completado»— y el órgano aprobador registra después el número de acta (`riesgo_asumido.tomar_conocimiento`), una sola vez; el riesgo pasa de `aprobado` a `conocido` y el hallazgo sigue `riesgo_asumido`. Al rechazar, el motivo es obligatorio, el riesgo queda `rechazado` y el hallazgo vuelve a `plan_devuelto`: el área presenta un plan o propone de nuevo (una propuesta nueva convive con la rechazada). La propuesta «vigente» es la no rechazada; se ordena por estado y luego por fecha para que, si dos comparten la hora, no se confunda con la rechazada (lo mismo para el plan de acción y `reemplazado`).
- **Pendiente:** los correos de aviso al auditor y al área (T-601) y la bandeja «Por aprobar» (T-603).

### ADR-035 · Hallazgos, entrega 3: avance y evidencias (T-509)

- **Estado:** aceptada (12/11/2026).
- **Decisiones:**
  - **Quién y cuándo:** solo el titular o suplente vigente del área, con el informe emitido y el plan aprobado (hallazgo `en_curso`). El avance es un entero de 0 a 100. Se cargan y quitan evidencias mientras el entregable está `en_preparacion` o `devuelto`; enviado, en la Jefatura o aprobado, no se toca (aprobado responde `EVIDENCIA_BLOQUEADA`, CA-06.3).
  - **Versiones (RF-46):** la clave es el nombre de la evidencia sin mayúsculas ni espacios sobrantes. Repetirla crea la versión siguiente sin borrar la anterior, y el número de una versión quitada no se reutiliza. En el disco, la versión 1 se guarda con su nombre y las siguientes como `nombre_v2.ext`; la carpeta es `03_Evidencias/<código del hallazgo>` del informe, y cada archivo guarda su SHA-256, su tamaño y quién lo subió. Los enlaces de SharePoint son evidencias sin huella, con las mismas versiones y la misma validación de dominio que los papeles de trabajo.
  - **Enviar y retirar:** enviar exige al menos una evidencia, pasa el hallazgo a `evidencia_por_validar_auditor` y el entregable a `enviado`; retirar los devuelve a `en_curso` y `en_preparacion` mientras el auditor no revise. La validación del auditor, la devolución y el cierre en dos niveles son T-510.
  - **Apertura con rastro (RF-46):** `GET /evidencias/:id/abrir` comprueba que la persona vea el hallazgo, guarda el acceso en `accesos_evidencia` (solo inserción) y entrega el archivo o redirige al enlace; `GET /archivos/:id` hace lo mismo con los archivos de evidencias. El Administrador no accede (SoD-2).
  - **Detalle del hallazgo:** trae por evidencia el nombre, la versión, la huella, el tamaño y el enlace, y el entregable trae la observación de devolución. Las acciones del área (`gestionarEvidencias`, `enviarEvidencias`, `retirarEnvio`) las calcula el servidor.
- **Pendiente:** la revisión del auditor y el cierre (T-510), el drawer completo con la bitácora de accesos a evidencias (T-513) y el aviso por correo al auditor (T-601).

### ADR-036 · Hallazgos, entrega 4: revisión de evidencias y cierre en dos niveles (T-510)

- **Estado:** aceptada (12/11/2026).
- **Decisiones:**
  - **1.er nivel (RF-47):** el auditor dueño del hallazgo valida o devuelve las evidencias enviadas. Otro auditor, la Jefatura que no es dueña y los demás roles no (SoD-3, nota 4 de los permisos).
  - **Riesgo alto, 2.º nivel (SoD-4, CA-06.1):** tras validar el auditor, el hallazgo pasa a `evidencia_por_aprobar_jefatura` y la Jefatura aprueba el cierre o lo devuelve. El auditor dueño no puede aprobar este nivel, así que cerrar un hallazgo de riesgo alto siempre involucra a dos personas distintas. Si el dueño es la propia Jefatura no hay un revisor superior: ella valida y cierra en un solo paso (SoD-5; el órgano aprobador lo conoce en el trimestral, T-701).
  - **Cada ruta actúa en su nivel:** `evidencias/validar|devolver` solo cuando el hallazgo espera al auditor, y `cierre/aprobar|devolver` solo cuando espera a la Jefatura; fuera de eso responde `409 TRANSICION_INVALIDA`.
  - **Devolver** (cualquier nivel) deja el entregable `devuelto` con la observación, limpia la validación del 1.er nivel y regresa el hallazgo a `en_curso`: el área corrige, sube y vuelve a enviar.
  - **Cerrar:** el hallazgo queda `completado`, con `cerrado_el` de hoy, el entregable `aprobado` (quien validó y, en riesgo alto, quien aprobó quedan registrados) y el avance en 100 %. Esto último es una decisión mía: un hallazgo completado no puede quedar a medias.
  - **Verificación posterior (RF-49):** al cerrar un hallazgo de riesgo alto como `completado` se programa su verificación a los `dias_verificacion_posterior` días (180 por defecto). Los riesgos asumidos y los desestimados no se verifican. Registrar el resultado es T-512.
  - **Reabrir (RF-51):** lo hace el dueño con un motivo, solo si el hallazgo está `completado` y su verificación posterior todavía no tiene resultado. Vuelve a `en_curso`, el entregable queda `devuelto` con el motivo para que el área complete lo que falte y se descarta la verificación programada, que se vuelve a programar al cerrar de nuevo.
  - **Rastro:** `evidencias_validadas`, `evidencias_devueltas`, `hallazgo_cerrado` y `reabierto` en el historial del hallazgo, y su renglón en la bitácora.
- **Pendiente:** los avisos por correo (T-601), la bandeja «Por aprobar» de la Jefatura (T-603) y la verificación posterior (T-512).

### ADR-037 · Hallazgos, entrega 5: reprogramación escalonada (T-511)

- **Estado:** aceptada (12/11/2026).
- **Decisiones:**
  - **Quién aprueba (RF-48, CA-07.1):** según cuántas reprogramaciones *aprobadas* lleva el hallazgo cuando se solicita: ninguna, el auditor dueño; una, la Jefatura; dos o más, la Gerencia General. El nivel se guarda en la solicitud y la persona que decide debe corresponder a él; cualquier otro rol recibe `403`. Una solicitud rechazada no cuenta.
  - **Q-08 resuelta por el usuario:** si el dueño del hallazgo es la propia Jefatura, ella aprueba la 1.ª y la 2.ª (SoD-5); desde la 3.ª decide la Gerencia.
  - **Solicitud:** la hace el titular o suplente del área, con el plan aprobado (hallazgo `en_curso`), una justificación y una fecha nueva posterior a hoy y a la fecha compromiso vigente. Solo puede haber una pendiente por hallazgo (índice único parcial; `REPROGRAMACION_PENDIENTE`). No hay un tope de plazo: el escalonamiento es el control. La respuesta dice quién la aprobará.
  - **Decisión:** aprobar mueve la fecha compromiso, suma una reprogramación y **conserva siempre la fecha original** (`fecha_compromiso_original`); la solicitud guarda la fecha anterior. Rechazar exige el motivo y no cambia nada. Resolver dos veces responde `409`.
  - **Interfaz:** la tarjeta «Reprogramaciones» del hallazgo muestra el historial (fecha nueva, anterior, justificación, nivel, estado y nota), quién aprobará la próxima, y los botones que corresponden a cada rol.
  - **Rastro:** eventos `reprogramacion_solicitada`, `reprogramacion_aprobada` y `reprogramacion_rechazada`, y su renglón en la bitácora.
- **Pendiente:** el aviso por correo a quien debe decidir (T-601), la bandeja «Por aprobar» (T-603) y la mención de la 3.ª reprogramación en el trimestral (T-701).

### ADR-038 · Hallazgos, entrega 6: verificación posterior y reincidencia (T-512)

- **Estado:** aceptada (12/11/2026).
- **Decisiones:**
  - **Quién y cuándo (RF-49, F-08):** solo el auditor dueño (nota 4 de los permisos; la Jefatura solo si es la dueña), con el hallazgo `completado` y una verificación programada al cerrarlo (T-510) que aún no tiene resultado. La fecha de vencimiento no bloquea: se puede registrar antes (decisión mía, más permisiva; la fecha ordena el trabajo del auditor). El detalle del hallazgo indica `vencida` desde el día del vencimiento, que es lo que la bandeja del auditor mostrará (T-603).
  - **Resultado:** «implementación confirmada» (con nota opcional) o «reincidente», que exige lo encontrado. Se registra una sola vez; un hallazgo ya verificado no se puede reabrir.
  - **Reincidencia:** nace un hallazgo nuevo de riesgo alto en el **mismo informe** y para la **misma área**, con el mismo dueño, el código `<original>-R` (`-R2`, `-R3`… si el original reincide otra vez; los códigos no se reutilizan), el título «Reincidencia: …», lo encontrado como condición, el criterio, la causa raíz, la recomendación y el entregable del original, vinculado con `reincidencia_de_id` y en `esperando_respuesta`. Sigue desde ahí el ciclo normal (respuesta, plan, evidencias, cierre). El original queda `completado` con el vínculo al nuevo. Así lo modela también la semilla de demostración.
  - **Aviso:** al responsable del área le llega por la bandeja de salida (mismo servicio `AvisoResponsableServicio` que usa la edición de hallazgos emitidos, ahora compartido); la plantilla definitiva llega con T-601.
  - **Rastro:** `verificacion_registrada` en el historial del original, `creado` (con la referencia al original) en el nuevo, y su renglón en la bitácora.
- **Pendiente:** la bandeja del auditor con las verificaciones vencidas (T-603), la alerta por verificación vencida (T-602) y la mención de las reincidencias en el trimestral (T-701).

### ADR-039 · Hallazgos, entrega 7: panel de detalle (T-513)

- **Estado:** aceptada (13/11/2026).
- **Decisiones:**
  - **Un solo componente, dos presentaciones (RF-52, 06 §4):** el detalle del hallazgo es el mismo en la pantalla completa (`/hallazgos/:id`, a la que llegan los enlaces desde informes y correos) y en un **panel lateral** de 560 px (pantalla completa en el celular) que se abre desde la lista con «Ver detalle» sin salir de ella. El panel pone en su cabecera el código, la alerta y las acciones del rol, y ofrece «Abrir en pantalla completa».
  - **Bitácora completa:** cada movimiento del hallazgo muestra quién, cuándo y su detalle (motivo, observación, nivel, fechas, evidencia y versión, acta, resultado…). La API entrega los `datos` del evento solo con valores simples y la interfaz muestra únicamente los que reconoce, con su etiqueta; lo interno no sale.
  - **Accesos a las evidencias (RF-46):** quién abrió cada evidencia y cuándo, de la más reciente a la más antigua, con las evidencias ya quitadas incluidas (el rastro no se borra). Es información del equipo de auditoría: Gerencia, el órgano aprobador y el área reciben una lista vacía y la interfaz no les muestra la sección (una lista vacía y no un `403`, para que la matriz rol × ruta siga siendo coherente con los permisos).
  - **Papeles de trabajo:** el panel ofrece, solo al equipo de auditoría, un botón a la pantalla del informe, donde están los papeles (y desde donde se descargan). No se abre una carpeta del NAS: la ruta nunca sale del servidor (03 §7).
- **Hito 5 completo:** informes, papeles, reunión de cierre y emisión; hallazgos con respuesta del área, plan, riesgo asumido, evidencias, cierre en dos niveles, reprogramación, verificación posterior y reincidencia; y el panel de detalle.

### ADR-040 · Correos y avisos (T-601)

- **Estado:** aceptada (13/11/2026).
- **Decisiones:**
  - **Una regla, una plantilla:** cada aviso sale con el asunto y el cuerpo de su regla de alerta (`reglas_alerta`, editables por la cooperativa), con los marcadores `{codigo}`, `{dias}` y `{cargo}`. Un marcador sin valor se deja a la vista en el correo, para que un error en la plantilla no desaparezca en silencio; los valores nunca se vuelven a interpretar. Una regla deshabilitada no envía nada. Lo que ninguna regla cubre (el acuse a Gerencia y al órgano, el resultado de una solicitud del plan, los avisos al área por un cambio del auditor) se envía con un texto propio (`avisarDirecto`).
  - **HTML accesible y seguro:** idioma declarado, un solo título de primer nivel, texto de 16 px, botón con texto descriptivo y la dirección también escrita (algunos lectores no muestran botones), estilos en línea. Todo texto (asunto, cuerpo, nombre de la cooperativa, datos del caso) se escapa; solo se enlazan direcciones `http` y `https`.
  - **A quién:** el titular vigente del cargo con **el correo guardado en el cargo** (tenga o no cuenta en SIGAUD). Con una suplencia vigente el aviso va a quien suple, con copia al titular (CA-10.1); una suplencia terminada no recibe nada. La copia de la regla (`rolesCopia`) usa roles: «auditor» es el auditor dueño del caso cuando se conoce, y cada otro rol, todas sus personas activas con correo. Nadie aparece dos veces.
  - **En la misma transacción:** el aviso se encola en la transacción del cambio que lo origina (ADR-007): si el cambio se deshace, el correo no sale.
  - **Solicitud por aprobar** (`solicitud_aprobacion`): sale cuando algo pasa a esperar la decisión de alguien, con el caso en el cuerpo y el enlace a la pantalla donde se resuelve. Informe enviado a revisión → Jefatura; respuesta del área → auditor dueño (la propuesta de asumir el riesgo, a la Gerencia); plan que excede el plazo, evidencias validadas de riesgo alto y reprogramación de 2.º nivel → Jefatura; la de 3.er nivel → Gerencia; evidencias enviadas y reprogramación de 1.er nivel → auditor dueño; solicitud de cambio al PAAR → Jefatura. Quien pidió un cambio al PAAR recibe el resultado.
  - **Alertas programadas** (pg-boss, zona horaria de la cooperativa): `alertas.diarias` a las 07:00 y `alertas.resumen_semanal` los lunes a las 07:30. Cada alerta lleva una **clave de deduplicación** que incluye al hallazgo, la regla y la fecha compromiso: repetir la pasada o reiniciar el servicio no reenvía lo ya avisado, y una reprogramación abre un aviso nuevo. «Sin plan» avisa una vez, a los N días de la emisión; «por vencer», una vez, cuando faltan N días o menos; «vencido», una vez; «escalamiento», una vez, a los N días de vencido, con copia a Gerencia y Jefatura. El resumen semanal va a cada área con sus hallazgos abiertos y el estado de su plazo, uno por día y área.
- **Pendiente:** el aviso de cambio de titular (T-307), el recordatorio de acuses y las verificaciones posteriores vencidas, y el memorando de inicio de un trabajo; el correo real sale cuando T-306 conecte el SMTP (hasta entonces los mensajes esperan en la bandeja).

### ADR-041 · Campana de notificaciones (T-602)

- **Estado:** aceptada (13/11/2026).
- **Decisiones:**
  - **Un solo origen:** la campana no tiene lógica propia de avisos; cada aviso que sale por correo (T-601) crea también una notificación para quienes tienen cuenta en SIGAUD, dentro de la misma transacción. Si el correo era un repetido (la clave de deduplicación ya existía), la notificación tampoco se repite. Los destinatarios se identifican por correo, sin distinguir mayúsculas, y solo cuentas activas: el titular de un cargo que no tiene cuenta recibe únicamente el correo. Reciben campana tanto quienes van en «para» como en copia.
  - **Contenido:** el título es el asunto, el cuerpo reúne los párrafos del aviso y el enlace es la ruta de la aplicación (no la dirección completa, así sirve en cualquier ambiente). `tipo` es la clave de la regla de alerta, o `aviso` para un texto propio.
  - **API:** `GET /notificaciones`, `POST /notificaciones/:id/leer` y `POST /notificaciones/leer-todas` piden solo una sesión (`@SoloAutenticado`): el servicio filtra siempre por quien consulta, y una notificación ajena responde `404` como si no existiera. Las leídas se conservan y se siguen listando.
  - **Interfaz:** la campana de la barra superior muestra un globo con las no leídas («99+» como tope), refresca cada minuto y al volver a la ventana, y abre un panel no modal (se cierra con Escape, con clic fuera o al elegir una notificación, que además la marca como leída y lleva a su pantalla). El estado «nueva» se indica con texto, no solo con color. No se agregó ninguna librería: el panel es propio.
  - **Pruebas:** el servidor falso de la web responde una lista vacía a `GET /notificaciones` cuando la prueba no la declara, porque la campana está en la barra de toda pantalla.
- **Pendiente:** el aviso de campana a quien no tiene cuenta no existe (es solo correo); no hay purga de notificaciones antiguas (se decidirá con la retención de datos, T-701).

### ADR-042 · Bandeja «Por aprobar» (T-603)

- **Estado:** aceptada (13/11/2026).
- **Decisiones:**
  - **Se calcula, no se guarda:** cada consulta arma la lista con el estado actual de los casos (hallazgos, informes, reprogramaciones, solicitudes, distribuciones, encuestas…). No hay una tabla de pendientes que pueda quedar desactualizada: un pendiente desaparece en cuanto el caso cambia de estado.
  - **Tres formas de pertenecer a un pendiente:** por **dueño** (el auditor, y la Jefatura cuando lo es, ve los hallazgos que levantó y los informes que creó), por **rol** (la Jefatura, la Gerencia y el órgano aprobador ven las colas de su rol) y por **cargo** (el área auditada ve lo de los cargos que ocupa hoy como titular o suplente). La segregación de funciones se respeta también aquí: la Jefatura no ve para aprobar los informes ni las solicitudes del PAAR que ella misma creó.
  - **Contrato:** `GET /bandeja` (la ruta de 05, no `/inbox`) devuelve códigos, no frases: `tipo`, `referencia`, `descripcion`, `fecha`, `tono` y `enlace`. La interfaz traduce el tipo a la acción esperada. Se sustituye el `acciones[]` del borrador de 05 por un único `enlace` a la pantalla donde se resuelve, porque cada pantalla ya tiene sus propias acciones según el rol y el estado (ADR-033 a 039).
  - **Orden:** primero lo vencido, luego lo que vence pronto (dentro de los días de la regla `por_vencer`), luego lo que tiene plazo y al final lo que no lo tiene; dentro de cada grupo, la fecha más cercana y el código. La regla vive en `dominio/bandeja.ts`, con pruebas.
  - **Solo requiere sesión** (`@SoloAutenticado`): el área auditada no tiene `tablero.ver` y también la usa («Mis pendientes»). Para quien no tiene tareas, la lista viene vacía.
  - **Interfaz:** una sola pantalla para todos los roles (`/por-aprobar` y `/mis-pendientes`), con el contador en la barra lateral (visible y para lectores de pantalla, «99+» como tope). Se recarga cada minuto, al volver a la ventana y tras cualquier cambio en hallazgos, informes o PAAR.
- **Pendiente:** los papeles sin visto bueno, el informe trimestral por conocer o enviar y la revisión trimestral de accesos (T-606, T-607); el recordatorio por correo de acuses y verificaciones vencidas.

### ADR-043 · Dashboard gerencial (T-604)

- **Estado:** aceptada (13/11/2026).
- **Decisiones:**
  - **Las cuentas viven en el dominio:** `dominio/tablero.ts` calcula todo a partir de los hallazgos de los informes emitidos (función pura, con pruebas) y el servicio solo carga datos. Las alertas (vencido, por vencer, sin plan) salen de `alertaDeHallazgo`, la misma regla de la lista de hallazgos (RF-50): las dos pantallas no pueden discrepar. Se recalcula en cada consulta, sin guardar nada; con 10 000 hallazgos cabe en el presupuesto de 2 s (RNF-03) porque solo se leen ocho columnas.
  - **Alcance:** lo ven el auditor, la Jefatura, la Gerencia y el órgano aprobador (`tablero.ver`), con las mismas cifras: es el seguimiento de lo emitido, no del trabajo en borrador. El área auditada no lo ve (ya tiene «Mis pendientes»). El filtro `origen` (INF o INT) reparte los totales sin perder ni repetir ninguno.
  - **Seis preguntas, seis gráficos (06 §5):** estado de los abiertos (barras), riesgo (dona de 3 partes), áreas con más vencidos (barras, con lo vencido resaltado dentro de lo abierto, 12 áreas como máximo), antigüedad del atraso (barras en tramos de 30 días), tendencia de nuevos y cerrados (línea, 6 meses) y estado de los riesgos asumidos (barras). Cada gráfico lleva su pregunta como título, leyenda visible y el valor escrito; la línea trae además una tabla equivalente para lectores de pantalla. Sin librería de gráficos: son SVG y CSS propios (ADR-016, 12 §«paquetes»).
  - **Recomendaciones en plazo (Q-12, provisional):** de los hallazgos con plan aprobado, cumplen los no vencidos y los completados a tiempo.
  - **Satisfacción (Q-05):** promedio de 1 a 5 por criterio, entre todas las áreas, y **solo desde 3 respuestas**: con una o dos se sabría qué área contestó. Antes, la tarjeta dice cuántas hay.
  - **Cumplimiento del PAAR:** trabajos ejecutados frente a vigentes del plan aprobado o enviado del año en curso, la misma fórmula del indicador `cumplimiento` (RF-21).
- **Pendiente:** la variación frente al periodo anterior de las tarjetas (06 §5) necesita guardar fotos periódicas de las cifras; el indicador `recomendaciones_en_plazo` del PAAR sigue sin dato (Q-12); los reportes por informe (T-605) y el informe trimestral (T-606) reutilizarán este cálculo.

### ADR-044 · Auditoría integral y corrección de la base de la interfaz (Fase A)

- **Estado:** aceptada (13/11/2026). Parte de la auditoría de siete perfiles (`auditoria/00` a `07`).
- **Contexto:** la auditoría encontró que el servidor está sano (riesgo de seguridad medio-bajo, mantenibilidad alta) y que los problemas graves están en el comportamiento de la interfaz: las páginas largas no se desplazaban, el foco se perdía al cerrar ventanas, el estado de las listas no vivía en la dirección y no había red de seguridad ante un error de dibujo.
- **Decisiones:**
  - **Scroll (C-01):** la causa era una rejilla sin fila explícita, que crecía con el contenido, más elementos `absolute` sin ancestro posicionado que escapaban del `overflow`. Se fija `grid-template-rows: minmax(0, 1fr)`, `min-height: 0` en los contenedores intermedios, `position: relative` en el shell y `overscroll-behavior: contain` en el contenido. Verificado en el navegador: el documento ya no se desplaza, la barra superior queda fija y el paginador es alcanzable.
  - **Cambio de pantalla (C-02):** el shell devuelve el contenido arriba, enfoca la región principal (para teclado y lectores de pantalla) y fija el título de la pestaña como «Página · Cooperativa». Cambiar solo los filtros no mueve nada.
  - **Foco al cerrar (C-03):** `useRestaurarFoco` en `@sigaud/ui` recuerda quién tenía el foco al abrir y se lo devuelve al cerrar (o al contenido principal si ese elemento ya no existe). Lo usan `Modal`, `DialogoConfirmacion` y `PanelLateral`. El panel recibe el foco en su propio contenedor, no en el botón «Cerrar»: con ese botón enfocado su sugerencia se abría y la primera pulsación de Escape solo la ocultaba.
  - **Estado en la URL (C-04):** `useFiltrosUrl` y `usePestanaUrl` guardan filtros, página y pestaña en la dirección. Lo que no es válido cae al valor por defecto, los valores por defecto no se escriben, un filtro nuevo vuelve a la página 1 (reemplaza la entrada del historial) y cambiar de página agrega una. Aplicado a Hallazgos, Informes y las pestañas del plan y de la configuración. `Paginador` unifica los dos paginadores duplicados y dice «Página 2 de 5 · 87 resultados».
  - **Errores de dibujo (C-05):** `LimiteDeErrores` muestra un mensaje con «Reintentar» en lugar de la pantalla en blanco; se reinicia solo al cambiar de ruta. El detalle técnico va a la consola.
  - **Lo no construido (C-06):** el menú marca con «Pronto» las opciones cuya pantalla aún no existe (Reportes y la administración), en vez de ocultarlas: el Administrador no tendría ningún ítem funcional. La marca sale de CSS (`data-proximamente`) y el nombre accesible dice «próximamente».
  - **Acciones con motivo (C-07):** «Emitir informe» queda con `aria-disabled` mientras falten requisitos y dice cuáles («Aún no se puede emitir: 1 papeles sin visto bueno y falta registrar la reunión de cierre»); sigue enfocable para que se lea el motivo y el servidor mantiene su validación.
  - **Historial del plan:** `keepPreviousData` al paginar, para que la tabla no desaparezca.
  - **Seguridad:** `Cache-Control: no-store` en la API (SEC-08), `base-uri` y `form-action` en la política de contenido (SEC-13), `SIGAUD_CONFIAR_EN_PROXY` con valor por defecto `no` (SEC-02), la causa del error de almacenamiento ya no sale en la respuesta (SEC-07), mapas de código ocultos, y los `tsbuildinfo` dejan de versionarse (AR-11; además no estaban en `.gitignore`, a diferencia de lo que decía el informe de arquitectura).
- **Descartado:** UX-02 (el auditado vería hallazgos de otras áreas). Tres agentes lo contrastaron por API y por pantalla con sesión confirmada: no ocurre; fue una sesión cruzada del navegador compartido.
- **Pendiente de seguridad (decisiones de producto):** SEC-03 (aplicar `@RequiereReautenticacion` a acciones críticas), SEC-05 (inscripción del doble factor solo con la sesión), SEC-11 (límite y bitácora de las exportaciones), SEC-01 (verificación del contenido real de los archivos). Siguen abiertas a propósito: cambian el flujo de uso.

### ADR-045 · Rediseño visual: vidrio ligero en modo claro

- **Estado:** aceptada (16/11/2026). Continúa la Fase B de la auditoría (ADR-044). Alcance fijado por el responsable del producto: solo modo claro, vidrio selectivo, superficies sólidas donde se lee y se escribe, sin dependencias nuevas ni cambios de lógica, rutas o datos.
- **Decisiones:**
  - **Tokens primero:** `tokens.css` pasa de solo color a un sistema completo (superficies de vidrio y sólidas, tipografía, espacio, radios, sombras, capas, movimiento y foco). Los nombres antiguos se conservan para no romper nada; se corrigieron los valores que no cumplían contraste (borde de campos 1,29:1 a 3,85:1; botón de éxito; rellenos de gráficos y estados) y los 34 tamaños de letra literales pasaron a tokens. Ya no queda ningún color literal fuera de `tokens.css`.
  - **Una sola definición del vidrio:** la regla `.sg-vidrio` (y los selectores que comparten su declaración) usa `--v-fondo` y `--v-desenfoque`; cada elemento elige su nivel. `tokens.prueba.ts` falla si un selector de zona de trabajo (`.sg-tabla`, `.sg-entrada`, `.sg-tarjeta`, celdas…) usa `backdrop-filter`, si un color queda escrito fuera de los tokens, si un contraste baja de WCAG AA o si el vidrio baja de 0,70 de opacidad.
  - **Contenido sobre sólido:** el fondo ambiental queda solo en el shell, detrás de la barra lateral y la superior; el área de contenido es una «hoja» sólida con borde. Las ventanas son de vidrio de nivel overlay (0,93), pero su cuerpo, donde se escribe, es sólido. Las tarjetas de resumen del dashboard son de vidrio sobre una franja ambiental propia, nunca detrás de los gráficos.
  - **Barra lateral clara:** antes era verde oscuro y sólida; ahora es vidrio claro con el elemento activo marcado por un velo de marca y una barra lateral de 3 px.
  - **Markup que no fue solo estilo:** `Avisos` lleva un ícono (éxito o error) para no depender del color; `Esqueleto` reemplaza los «Cargando…» sueltos; `Paginador` reemplaza dos paginadores duplicados; los códigos de la lista usan `.sg-codigo` y no `<strong>`; la columna «Avance» de Hallazgos va antes del botón «Ver detalle», que es compacto; la ruta de la barra superior pasó de dos textos a una lista de migas (`nav > ol`) con los tramos anteriores como enlaces; el menú marca «Pronto» con CSS.
  - **Rendimiento:** el desenfoque solo está en elementos que no se repiten por fila ni por celda (las dos barras, la ventana y su capa, el panel de la campana, el aviso, la sugerencia y las nueve tarjetas de resumen del dashboard); no se anima ni el desenfoque ni las sombras; los esqueletos animan solo la opacidad; todo se apaga con `prefers-reduced-motion` y con `prefers-reduced-transparency`.
- **Verificado:** en el navegador a 360 y 1440 px (sin desborde de la página, ventana de vidrio con cuerpo sólido, panel de la campana, migas, cajón móvil), con las pruebas automáticas de contraste y vidrio, y con toda la suite.
- **Pendiente:** el aspecto de las pantallas del PAAR (matriz, cronograma, actividades) hereda los componentes nuevos pero conserva su distribución propia; el rediseño analítico del dashboard y los reportes es la Fase C; hay un contenedor de sombras en las tarjetas de gráficos que se puede afinar con la opinión del responsable del producto tras verlo en pantalla.

- **Ajuste del 16/11/2026 (efecto de vidrio más marcado):** con un fondo casi plano el vidrio no se percibía. Se enriqueció el fondo ambiental (tres manchas de color: verde, ámbar y azul, ubicadas detrás de las barras y de las tarjetas de resumen), se bajó la opacidad del vidrio (base 0,55, elevado 0,62, overlay 0,86), se subió el desenfoque (16, 20 y 24 px) y la saturación (170 %), y se agregaron un borde de luz y un contorno tenue. El ingreso lleva dos esferas de color detrás de la tarjeta. Para que la lectura no sufra, `--muted` se oscureció a `#4b5d5f` y `tokens.prueba.ts` mide ahora el texto contra el color **mezclado** de cada nivel de vidrio sobre el punto más oscuro del fondo ambiental (`--ambiente-peor-caso`), con mínimos de opacidad por nivel (0,50, 0,55 y 0,80).

- **Ajuste del 16/11/2026 (shell de paneles flotantes):** la barra lateral, la barra superior y el contenido eran un bloque pegado, sin aire entre ellos. Ahora son tres paneles independientes con esquinas redondeadas (`--radio-lg`) y una separación de 12 px (16 px desde 1440 px de ancho): la barra lateral y la superior son de vidrio; el contenido, una hoja sólida con borde y sombra suave. En el celular la separación baja a 8 px y el menú es un panel flotante con esquinas redondeadas. Para que las tablas quepan sin desplazamiento horizontal a 1280 px, la barra lateral mide 232 px (248 desde 1440 px), las celdas usan 10 px de relleno horizontal y 13 px de letra. La barra plegada por la persona (72 px) manda sobre el ancho amplio. En impresión el shell vuelve a ser un bloque sin paneles.

- **Ajuste del 16/11/2026 (barras de desplazamiento):** la barra nativa, con flechas y un riel cuadrado, tapaba las esquinas redondeadas del panel de contenido y rompía el estilo. Ahora todas las barras son un pulgar redondo y delgado (con tokens `--scroll-*`) sobre un riel transparente que empieza y termina a 14 px de los bordes, sin flechas; Firefox usa `scrollbar-width: thin` y `scrollbar-color`. Los contrastes del pulgar se miden a 3:1 sobre blanco.

### ADR-046 · Dashboard con indicadores accionables (Fase C1)

- **Estado:** aceptada (16/11/2026). Responde al informe de datos de la auditoría (`auditoria/07`): el dashboard de ADR-043 mostraba nueve tarjetas sin meta ni comparación y tres cifras que engañaban.
- **Decisiones:**
  - **Seis indicadores, cada uno con propósito:** abiertos (con variación frente a hace 30 días, reconstruida con las fechas de alta y cierre), vencidos, cumplimiento de fechas, PAAR a la fecha, decisiones estancadas y riesgos por conocer. Cada tarjeta dice qué mide (una pregunta), cuánto vale, su meta y si la cumple (ícono y texto, nunca solo color), de dónde sale la cifra («3 de 5») y qué requiere atención. Se descartaron la dona de riesgo, las barras por estado, la línea de nuevos y cerrados y la satisfacción como tarjeta (queda como nota al pie).
  - **Cifras corregidas:** el cumplimiento de fechas ya no cuenta como cumplido lo que todavía corre dentro de plazo (Q-12); el PAAR se mide contra lo que ya debía estar terminado (en marzo, el 42 % de ejecución puede ser lo planificado) y lista los trabajos atrasados; la desviación de horas del PAAR (RF-21) se mide trabajo por trabajo y en valor absoluto, porque los excesos y los ahorros se anulaban.
  - **Lo que el seguimiento por fecha no veía:** los hallazgos que esperan una decisión interna (plan por aprobar, discrepancia, riesgo por aprobar, evidencias por validar) no tienen un plazo corriendo, así que ninguna alerta los marcaba. Ahora se miden con los días desde su último movimiento (historial insert-only de `eventos_hallazgo`) y se marcan «estancados» pasado el umbral, que reutiliza los días de la alerta «por vencer» de la configuración.
  - **Metas desde la configuración:** `definiciones_indicador` (RF-94) trae meta y operador; el semáforo es verde si cumple, amarillo si está a menos de 10 % de la meta y rojo más lejos. Un indicador sin meta no tiene semáforo: solo «requiere atención» cuando hay algo que resolver.
  - **Honestidad sobre la variación:** solo los hallazgos abiertos tienen comparación, porque se reconstruye con fechas que se guardan. Las demás cifras (vencidos, cumplimiento, PAAR) necesitarían una fotografía mensual de solo inserción que todavía no existe; hasta entonces no muestran variación en lugar de aproximarla.
  - **Mismo dato, distinto orden por rol:** quien gestiona (`plan.crear`: Jefatura y auditores) empieza por los cuellos de botella y el PAAR; la Gerencia y el órgano aprobador, por la evolución y las áreas. La API es una sola y respeta el mismo alcance.
- **Pendiente:** la fotografía mensual de indicadores para la variación de todo; las vistas específicas de informes y de la bandeja personal del informe 07; el reporte analítico (Fase C2).

### ADR-047 · Reporte por informe: reglas explícitas, Excel con ExcelJS y PDF con pdfmake (Fase C2, T-605)

- **Contexto:** RF-81 pide reportes analíticos por informe (objetivo, periodo, indicadores, resumen, tendencias, desviaciones, conclusiones y recomendaciones) exportables a Excel y PDF. La instrucción de la revisión exige que todo salga de datos reales y que nada se invente.
- **Decisión:**
  - **Las conclusiones y recomendaciones no son un texto libre ni opinión.** `dominio/reporte-informe.ts` es una función pura, con pruebas, en la que cada frase la produce una regla explícita sobre las cifras del informe y cita la cifra o los códigos que la sustentan: hallazgos de riesgo alto abiertos; un área que concentra la mitad o más de los vencidos (con al menos 2); decisiones internas estancadas (umbral de la alerta «por vencer» de la configuración); reprogramados dos o más veces; sin plan de acción; cumplimiento de fechas bajo o cerca de la meta (la meta y el sentido salen de `definiciones_indicador`, RF-94). Si ninguna regla se activa, el reporte lo dice («No se detectaron desviaciones…») y no agrega recomendaciones.
  - **Qué se reporta:** solo informes **emitidos** (un borrador no tiene seguimiento) y dentro del alcance de la persona (`filtroInformes`), con el permiso `informe.ver` (Auditor, Jefatura, Gerencia, órgano aprobador). Un borrador o un informe fuera de alcance responde `404`, también para Auditoría. El periodo es de la emisión del informe a hoy.
  - **Sin encuesta de satisfacción:** por informe o por área identificaría al área que contestó (Q-05); el reporte nunca la incluye.
  - **Excel (ExcelJS 4.4, MIT):** hojas Resumen, Hallazgos (encabezado fijo y filtros) y Por área. Todo texto que viene de los datos y empiece por `=`, `+`, `-`, `@`, tabulación o retorno se guarda con apóstrofo inicial, para que una celda no ejecute una fórmula (inyección en hojas de cálculo).
  - **PDF (pdfmake 0.3, MIT, JavaScript puro):** A4 con encabezado de la cooperativa, pie con fecha, persona y número de página, y las mismas secciones que la pantalla; los gráficos se resumen en tablas, que se leen igual impresas en blanco y negro. Se usan las fuentes Roboto que el propio paquete trae. El generador **no puede abrir direcciones de internet ni archivos del servidor** fuera de esas fuentes (`setUrlAccessPolicy` y `setLocalAccessPolicy`), para que un dato no lo haga leer un archivo local ni consultar una URL (SSRF).
  - **Sin tipos de terceros:** pdfmake no trae tipos y no se agrega `@types/pdfmake`; se describe en el propio archivo lo poco que se usa.
  - **Bitácora:** cada descarga registra `reporte.exportado` con quién, qué informe y en qué formato; negar el acceso no deja huella de descarga.
  - **Pantalla:** `/reportes` lista los informes emitidos (paginada) y `/reportes/informes/:id` es el reporte imprimible: la hoja es sólida (sin vidrio), los controles no se imprimen y las tarjetas y filas no se cortan entre páginas. «Imprimir» usa el navegador; «Descargar Excel» y «Descargar PDF» vienen del servidor.
- **ExcelJS es CommonJS:** en Node con módulos ES no admite importar `Workbook` por nombre (falla al arrancar el servicio compilado, aunque las pruebas con Vitest pasen); se importa el valor por defecto (`import ExcelJS from 'exceljs'`) y los tipos por nombre. `PaperSize` es un `const enum` que `isolatedModules` no permite importar: se usa su valor numérico (A4 = 9) con la justificación escrita.
- **Paquetes nuevos:** `exceljs@4.4.0` y `pdfmake@0.3.14`, ya previstos en ADR-009 y ADR-010, ambos MIT y sin compilar código nativo.
- **Pendiente:** reporte mensual del PAAR y reporte de vencidos y escalamiento (R3 y R4 del informe de la revisión); la variación frente al periodo anterior, que necesita la fotografía mensual de indicadores; el logo de la cooperativa en el PDF (T-109).

### ADR-048 · Reportes de gestión (vencidos y PAAR) y seguimiento de informes en el dashboard (Fase C2/C3)

- **Contexto:** tras el reporte por informe (ADR-047), la revisión pedía el reporte de vencidos y escalamiento (R4), el resumen mensual del PAAR (R3) y vistas por rol más allá del orden de los gráficos.
- **Decisión:**
  - **R4 · Vencidos y escalamiento** (`dominio/reporte-vencidos.ts`, `GET /reportes/vencidos`, permiso `tablero.ver`): cada hallazgo vencido sale con su nivel, quién actúa y la siguiente acción. Los niveles son tres: el área (menos de `escalamiento_vencido.dias` días de atraso), «escalar» (esa regla, con los destinatarios que la cooperativa configuró y el nombre de sus roles) y «órgano aprobador» (90 días o más). Se agregan las verificaciones posteriores vencidas y los casos esperando una decisión interna. Las frases salen de reglas con cifra y códigos: riesgo alto vencido, casos para el órgano, casos en escalamiento, concentración (un área con 40 % o más de los vencidos y al menos 3), reprogramados 3 veces o más, verificaciones sin resultado y decisiones estancadas.
  - **R3 · Resumen mensual del PAAR** (`dominio/reporte-paar.ts`, `GET /reportes/paar/:anio?mes=`, permiso `plan.ver`): avance contra lo que ya debía estar terminado al mes del corte (con la meta del indicador `cumplimiento`), trabajos atrasados, del mes y de los próximos dos meses, solicitudes de cambio pendientes con su antigüedad, y unidades de los niveles obligatorios sin trabajo ni justificación. Un plan fuera de alcance o inexistente responde `404`.
  - **Un solo generador de archivos para los dos:** los reportes se convierten a un `DocumentoDeReporte` (secciones con pares, listas y tablas) y comparten el Excel y el PDF; así se cuida en un solo lugar la neutralización de fórmulas y la política de acceso del generador de PDF. El reporte por informe (ADR-047) conserva su presentación propia. Toda descarga registra `reporte.exportado` con el tipo de reporte.
  - **Dashboard, vista de informes:** el tablero suma `acuses` (destinatarios de informes emitidos sin acuse de recibo y la antigüedad del más viejo) e `informesEnProceso` (borradores, en revisión y devueltos con la edad desde su creación). Este último solo se calcula para Auditoría y Jefatura; para la Gerencia y el órgano es `null`, porque no ven informes sin emitir (Q-10). Quien gestiona ve primero los informes detenidos; los demás, los acuses.
  - **Pantallas:** `/reportes` pasa a ser el centro de reportes (vencidos, PAAR y la lista de informes emitidos); cada reporte es imprimible, con selector del mes del corte en el PAAR.
- **Pendiente:** el umbral de 90 días para informar al órgano es un valor por defecto fijo en el código a confirmar (Q-13); si la cooperativa lo quiere configurable, requiere una regla de alerta nueva. La variación frente al periodo anterior y las vistas de hallazgos (tiempo de respuesta y de cierre, reprogramaciones por área) siguen pendientes de la fotografía mensual de indicadores.

### ADR-049 · Fotografía mensual de los indicadores y variación del dashboard (Fase C)

- **Contexto:** el dashboard mostraba variación solo para los hallazgos abiertos, porque es lo único que se reconstruye con fechas guardadas (alta y cierre). Vencidos, cumplimiento, avance del PAAR, decisiones estancadas y riesgos por conocer describen un estado: sin guardarlo no se sabe cómo estaban hace un mes, y aproximarlo habría sido inventar la cifra (ADR-046).
- **Decisión:**
  - **Tabla `instantaneas_indicador`**, de solo inserción (trigger y sin `UPDATE`/`DELETE` para la aplicación; el instalador la agrega a esa lista). Una fila por mes, indicador y alcance (`todos`, `INF`, `INT`, los filtros del dashboard).
  - **Trabajo programado `indicadores.instantanea`** (pg-boss): el día 1 de cada mes a las 06:15 en la zona horaria de la cooperativa, y una vez al arrancar el servicio. Toma la foto del mes que cierra solo si no existe (idempotente: una segunda ejecución no cambia nada), así un servicio apagado ese día no pierde el mes. `corte_el` guarda el día real, no el teórico.
  - **Qué se guarda:** exactamente lo que el dashboard calcula (`TableroServicio`), para que la foto y la pantalla nunca digan cosas distintas; el trabajo llama al mismo servicio sin persona (`actor` nulo, sin datos de borradores).
  - **Comparación:** cada indicador se compara con la foto más reciente de `corte_el` **anterior a hoy** (la del mismo día daría siempre «sin cambios»). La respuesta trae `anteriorEl` y la pantalla dice contra qué día compara («Subió 2 frente al 01/03/2027»; en puntos si es un porcentaje). Los hallazgos abiertos siguen reconstruyéndose con las fechas (hace 30 días), que es exacto y no depende de que haya foto.
  - **Sentido de la variación:** más vencidos, abiertos, decisiones estancadas o riesgos por conocer es desfavorable; más cumplimiento o avance del PAAR, favorable.
- **Consecuencias:** hasta que pase un corte (el primero se toma al desplegar) no hay variación para estos indicadores y la pantalla no la muestra. El histórico solo existe desde el despliegue: no se reconstruye hacia atrás.
- **Conexiones (corrige las pruebas intermitentes):** las fallas al azar de la suite de integración (errores 500 distintos en cada corrida, que pasaban solas) venían de agotar `max_connections` de PostgreSQL («too many clients already»): cada suite abre dos grupos de conexiones de Prisma sin tope, y pg-boss otro de 10. Las bases de prueba usan ahora `connection_limit=4` y pg-boss `max: 4` (también en producción: una cola pequeña no necesita más). Con eso la suite completa pasó dos veces seguidas.
- **Pendiente:** usar las fotos para el resumen trimestral al órgano (T-606), que congela sus cifras en `informes_trimestrales.instantanea`, y para una línea de evolución de cada indicador.

### ADR-050 · Decidir desde «Por aprobar» con un modal, sin salir de la bandeja

- **Contexto:** abrir cada pendiente llevaba a la pantalla completa del informe o del plan aunque la decisión fuera un sí o un no. Para quien aprueba varios, ir y volver es fricción sin valor.
- **Decisión:** los pendientes que se resuelven con una decisión corta se deciden en un modal sobre la propia bandeja, con lo necesario para decidir a la vista y un enlace «Abrir el expediente completo»:
  - `informe_por_emitir` (Jefatura): control de emisión (papeles con visto bueno y reunión de cierre), **Emitir** (deshabilitado con el motivo si falta algo) o **Devolver** con observación. Si la persona no puede emitirlo (lo elaboró), el modal lo explica.
  - `acuse_pendiente` (Gerencia y órgano aprobador): confirmación del acuse de recibo.
  - `solicitud_cambio_plan` (Jefatura): tipo, actividad, motivo y solicitante, con **Aprobar** o **Rechazar** (con motivo).
- Los demás tipos (planes de acción, evidencias, reprogramaciones, riesgos, programas) siguen abriendo su pantalla, porque exigen leer el expediente. Los modales llaman a los mismos endpoints y reglas que las pantallas, así que los permisos y la segregación de funciones los siguen aplicando el servidor; el modal solo decide qué botones ofrecer a partir de `acciones` del informe.
- **Reutilización:** el control de emisión se extrajo a `informes/ControlDeEmision.tsx`, que usan la pantalla del informe y el modal para decir lo mismo.
- **Panel lateral para lo que exige leer el expediente (ajuste del mismo día):** los pendientes que se resuelven en el detalle de un hallazgo (plan por aprobar, discrepancia, evidencias, reprogramaciones, verificación posterior, cierre, riesgos asumidos y los del área auditada) abren el **panel lateral del hallazgo** que ya usa la lista de hallazgos (`PanelHallazgo`, 560 px): trae las mismas secciones y acciones que la pantalla completa, así que no se duplica ninguna regla y la bandeja queda a la vista para seguir con el siguiente. Un modal sirve para un sí o un no; el panel, para leer y decidir. Siguen siendo enlace los que se completan en formularios de otra pantalla (informe devuelto, reunión de cierre, programa de una auditoría, encuesta).

### ADR-051 · Vista de hallazgos en el dashboard (Fase C2)

- **Contexto:** el dashboard resumía lo abierto y lo vencido, pero no respondía cuánto tardan las áreas en responder y en cerrar, quién cumple y quién reprograma (H2 a H7 de la revisión).
- **Decisión:** una pestaña **Hallazgos** en el dashboard (`?pestana=hallazgos`, comparte el filtro por origen) y `GET /tablero/hallazgos` (`tablero.ver`), calculada por `dominio/vista-hallazgos.ts` sobre hallazgos de informes emitidos:
  - **Tiempo de respuesta por área:** mediana de días de la emisión a la primera respuesta (plan, discrepancia o riesgo propuesto, de `eventos_hallazgo`); en rojo si pasa los días de la regla `sin_plan_despues_de`.
  - **Tiempo de cierre por riesgo:** mediana de la emisión al cierre de los completados frente al plazo máximo configurado (`plazo_dias_alto/medio/bajo`) y cuántos lo superaron.
  - **Cumplimiento por área y por riesgo:** la misma definición de Q-12 (solo lo exigible), con la meta del indicador `recomendaciones_en_plazo`.
  - **Reprogramaciones por área:** hallazgos reprogramados, veces y mayor corrimiento de la fecha compromiso; **reincidencia:** hallazgos que repiten uno anterior; **concentración:** abiertos por área y riesgo.
  - **Muestra mínima:** cada cifra trae su cantidad de casos; con menos de 3 se muestra marcada «muestra insuficiente» y no genera conclusiones. Una mediana de dos hallazgos no es una tendencia.
  - **Conclusiones por reglas** con el dato que las sustenta (áreas lentas, cierre sobre el plazo, cumplimiento bajo la meta, 2 reprogramaciones o más, reincidencias); sin desviaciones, la vista lo dice.
- **Sin inventar umbrales:** el doc de la revisión proponía un semáforo de reprogramaciones (10 %, ámbar con 2, rojo con 3); no existe como parámetro de la cooperativa, así que la vista muestra las cifras sin semáforo hasta que se defina.
- **Pendiente:** la bandeja personal (B1 a B5) y exportar esta vista a Excel y PDF.

### ADR-052 · Resumen personal en la bandeja (B1, B2, B4 y B5)

- **Contexto:** la bandeja listaba pendientes pero no le decía a cada persona cómo está lo suyo.
- **Decisión:** `GET /bandeja/resumen` (cualquier persona con sesión) y un bloque sobre la lista de «Por aprobar» / «Mis pendientes», con `dominio/resumen-personal.ts`:
  - **B1 · Urgencias** (en el navegador, con los pendientes ya cargados): cuántos están vencidos y cuántos por vencer.
  - **B2 · Mis hallazgos** (auditor y Jefatura): los que levantó la persona y siguen abiertos, por estado, con los días del más antiguo en ese estado (último movimiento de `eventos_hallazgo`).
  - **B4 · Mis compromisos** (área auditada, por los cargos de los que es titular o suplente vigente): los hallazgos en curso con los días que faltan (negativos si ya venció), las reprogramaciones aprobadas y **quién decidiría la siguiente** (auditor, Jefatura o Gerencia, RF-48).
  - **B5 · Mi cumplimiento** (área auditada): la misma definición de Q-12 (solo lo exigible) sobre sus cargos.
- **Lo que no se hizo, y por qué:** B3 (horas planificadas contra reales por persona): las horas reales se guardan por trabajo, no por persona, así que la comparación individual no se puede calcular sin inventarla. Y la hoja de ruta hablaba de «reprogramaciones usadas (de 3)»: no hay un tope de 3; lo que existe es que la tercera la decide la Gerencia, y eso es lo que se muestra.
- **Sin comparar personas:** el resumen es solo de lo propio; la Gerencia, el órgano y el Administrador no lo tienen (responde vacío). Cada quien ve únicamente sus hallazgos o los de sus cargos.
- **Pendiente:** B3, si se decide registrar horas reales por persona; exportar la vista de hallazgos del dashboard a Excel y PDF.

### ADR-053 · Dashboard con gráficos modernos y solo analítico

- **Contexto:** el dashboard era una cuadrícula de tarjetas de texto sin gráficos que ayudaran a leer las cifras, y el responsable pidió que fuera moderno, que agregara valor y que **no se mezclara con lo operativo** (aprobar, devolver, reenviar).
- **Decisión:**
  - **Gráficos propios en SVG, sin librería** (`dashboard/graficos-modernos.tsx`, solo con tokens de color, sin dependencias nuevas): `Anillo` (un porcentaje frente a su meta, con la marca de la meta), `Sparkline` (la forma de una serie), `AreaSuave` (curva suave con degradado y lectura al pasar el puntero o enfocar con el teclado, con tabla equivalente para lectores de pantalla) y `MapaDeCalor` (intensidad por cantidad, con el número escrito en cada celda).
  - **Tarjetas de indicadores:** una fila de seis, cada una con su cifra y un anillo (porcentajes, con la meta marcada) o un sparkline (hallazgos abiertos), el estado con texto e ícono, la meta y la base de la cifra.
  - **Reparto de la cartera:** nueva dona con los hallazgos en plazo, por vencer, vencidos, sin plan y cerrados (`distribucion` en `GET /tablero`). La evolución pasa a ocupar el ancho de dos columnas; el avance del PAAR se dibuja como anillo; la concentración por área y riesgo es un mapa de calor. Las barras horizontales se redibujan con etiqueta y cifra arriba y la barra debajo, para que ningún texto se corte.
  - **Solo analítico:** el dashboard no lleva acciones operativas. Lo que hay que aprobar, devolver o reenviar vive en cada pantalla (bandeja, informes, hallazgos, PAAR).
- **Pendiente:** retirar «Por aprobar» como pantalla propia y repartir sus pendientes en cada pantalla con un filtro «Pendientes de mi acción» y contadores en el menú (a confirmar con el responsable).

### ADR-054 · Dashboard en una sola página por secciones, con movimiento (reemplaza las pestañas de ADR-051)

- **Contexto:** la pestaña «Hallazgos» separaba cifras que se leen juntas y escondía la mitad del tablero; el responsable pidió un rediseño completo, moderno, con sombras, transparencias y animaciones.
- **Decisión:**
  - **Una sola página, sin pestañas**, organizada por la pregunta que responde cada sección: **Cartera** (evolución, reparto y antigüedad), **Dónde se concentra** (mapa de calor área por riesgo, vencidos por área y reprogramaciones), **Tiempos y cumplimiento** (respuesta, cierre y cumplimiento frente a su meta o plazo) y **PAAR y seguimiento**. Un acceso rápido sticky de vidrio lleva a cada sección. Se retira el orden distinto por rol: todos ven lo mismo en el mismo orden.
  - **Estado general:** una frase arriba, escrita solo con cifras de la pantalla (cuántos indicadores con meta la cumplen y cuánto hay vencido), y las seis tarjetas de indicadores sobre el fondo ambiental, de vidrio, con anillo o sparkline.
  - **Barras con meta** (`BarrasConMeta`): cada comparación (respuesta, cierre, cumplimiento) es una barra con una marca vertical en su meta o plazo, verde o roja según la pase, con el valor y la cantidad de casos escritos; con menos de 3 casos va en gris y dice «muestra insuficiente».
  - **Sombras y profundidad:** tarjetas sólidas con dos sombras suaves que se acentúan al pasar el puntero; el vidrio queda en las tarjetas de resumen y en el acceso rápido (ambos en la lista permitida de `tokens.prueba.ts`).
  - **Movimiento:** aparición escalonada de tarjetas, trazado del anillo, de la línea del área y de los tramos de la dona, crecimiento de las barras y surgimiento de las celdas del mapa de calor. Solo se animan `transform`, `opacity` y el trazo del SVG, y nada se anima con «reducir movimiento».
- **Sin librerías:** todo en SVG y CSS propios con los tokens; no se agregó ninguna dependencia.

### ADR-055 · Dashboard: excepción primero, muestra suficiente y una cifra accionable por pregunta (evaluación del auditor)

- **Contexto:** una evaluación del dashboard como auditor encontró demasiadas tarjetas (cerca de 20), varios gráficos sin información (barras idénticas, barras grises por tener uno o dos casos, un 0 % calculado con un solo caso) y faltaba lo más útil: qué atender hoy.
- **Decisión:**
  - **Nueva sección «Requiere acción»** con los **hallazgos críticos** (vencidos, y los de riesgo alto por vencer o sin plan; el de riesgo más alto y más atrasado primero) y los **vencimientos de los próximos 30 días**, cada uno con el motivo escrito y un enlace a su ficha. `GET /tablero` suma `accion.criticos` y `accion.proximos` (máximo 8 filas y el total).
  - **Avance por informe** (`porInforme`): barras apiladas de cerrados, en curso y vencidos, con el conteo escrito, solo de informes con algo pendiente y los más rezagados primero. **Cobertura del PAAR por nivel de riesgo** (`cobertura`, P2): unidades auditadas, programadas y sin trabajo por nivel; responde si el plan cubre lo más riesgoso.
  - **Se retiran** la dona (mezclaba abiertos con cerrados), el anillo del PAAR (repetía el indicador) y las barras de acuses y de riesgos asumidos (una cifra no necesita gráfico).
  - **«Más detalle» plegado** (tiempos, cumplimiento, reprogramaciones, antigüedad, cuellos, informes en proceso, acuses y riesgos asumidos): cada tarjeta habla solo cuando hay algo que decir. Si todas las áreas responden dentro de la meta, lo dice en una línea en vez de dibujar barras iguales; si no hay 3 casos por nivel de riesgo, dice cuántos hay y qué falta en lugar de graficar; el cumplimiento por área solo se dibuja con muestra suficiente (un porcentaje con un caso engaña).
  - **Textos:** singular y plural correctos, listas legibles en lugar de barras con números pegados, y el nombre del mes.
- **Pendiente:** horas planificadas contra reales (RF-21), porque las horas reales se guardan por trabajo y no por persona.

### ADR-056 · Se retira «Por aprobar»: los pendientes viven en cada pantalla

- **Contexto:** «Por aprobar» era una pantalla aparte que listaba pendientes de informes, hallazgos y plan, y al abrirlos llevaba a la pantalla donde en realidad se decide. El responsable pidió quitarla y que cada cosa esté donde corresponde, sin mezclar lo operativo con el dashboard.
- **Decisión:**
  - **Se eliminan** las pantallas «Por aprobar» y «Mis pendientes» y su opción de menú. `/por-aprobar` y `/mis-pendientes` redirigen al inicio, para no romper enlaces guardados.
  - **Cada pendiente aparece arriba de su pantalla** («Pendientes de su acción (N)»), solo si hay alguno: **PAAR** (solicitudes de cambio y programas por aprobar), **Informes** (informe por emitir o devuelto, reunión de cierre y acuse) y **Hallazgos** (planes de acción, discrepancias, evidencias, reprogramaciones, verificaciones, cierres, riesgos y, para el área auditada, la encuesta). Se decide ahí mismo con los modales y el panel lateral del ADR-050, o con un enlace.
  - **Contador por opción del menú** (PAAR, Informes, Hallazgos o Mis hallazgos), calculado con los pendientes de `GET /bandeja`, que sigue siendo la fuente; el endpoint no cambia.
  - **El resumen personal** (ADR-052: mis hallazgos, mis compromisos y mi cumplimiento) pasa a la parte alta de Hallazgos.
  - **Informes para Gerencia y órgano aprobador:** la opción «Informes» pasa a requerir `informe.ver` en lugar de `informe.crear`: ven los informes emitidos para dar su acuse, sin poder crearlos. Antes recibían el acuse solo en «Por aprobar».
  - **Pantalla de inicio:** el Dashboard (analítico, sin acciones operativas) para los roles con `tablero.ver`, y Mis hallazgos para el área auditada.
- **Qué no cambia:** los permisos, la segregación de funciones y las reglas de qué le toca a cada rol (02 §6) las siguen aplicando el servidor y `GET /bandeja`.

### ADR-058 · Bitácora del sistema de solo lectura con verificación de la cadena (T-308)

- **Decisión:** `GET /bitacora` (Administrador y Jefatura de Auditoría) con filtros por acción, persona, entidad y día, paginada y exportable a CSV; cada exportación queda en la propia bitácora. `GET /bitacora/verificar` recorre la cadena de hashes que calcula la base de datos y dice con palabras si alguien la alteró. La pantalla `/administracion/bitacora` muestra el antes y el después de cada cambio sin secretos (ya se ocultan al registrar). Los días se interpretan en la zona horaria de la cooperativa.
- **La paleta más viva** pedida antes (commit `269ea8e`) se revirtió a pedido; se puede reaplicar con `git revert 40ca651`.

### ADR-059 · Cargos, titulares y suplencias con traspaso confirmado por enlace (T-307)

- **Superado en parte por ADR-090:** ya no hay enlace de confirmación ni «Falta confirmar», y los hallazgos abiertos sí pasan al nuevo responsable al cambiarlo. Lo demás de este ADR sigue vigente.
- **Decisión:** los hallazgos pertenecen al cargo y no a la persona. Cambiar el titular cierra al anterior el día previo, deja el evento `titular_cambiado` en cada hallazgo abierto, encola un correo al nuevo titular con copia a la Jefatura, los auditores y el jefe del cargo, y lo registra en la bitácora; todo en una sola transacción. La pantalla pide primero los datos y luego **muestra el aviso que se enviará** (revisión en dos pasos).
- **Enlace de confirmación:** token aleatorio de 32 bytes (base64url); en la base solo se guarda su `sha256`, igual que en la recuperación de contraseña. Vence a los 15 días (`vence_traspaso_en`), es público y no inicia sesión; un enlace inexistente o vencido responde siempre `404` para no revelar nada. Confirmar de nuevo no cambia el estado ni duplica la bitácora.
- **Suplencias:** un cargo tiene un suplente por periodo (sin solape, bordes incluidos). Terminar una suplencia pone `terminada_en`, no la borra.
- **Baja:** un cargo con cualquier hallazgo no se elimina (`CARGO_CON_HALLAZGOS`); crear de nuevo un área eliminada la reactiva.
- **Lo que no cubre:** si el titular nuevo no confirma, el sistema no reenvía solo el correo ni escala; el Administrador ve «Falta confirmar» en la lista. Un recordatorio automático queda como mejora.

### ADR-060 · Administración del sistema: invitación por correo, SMTP guardado y reautenticación (T-306)

- **Usuarios:** el Administrador crea a la persona con su rol y SIGAUD le envía un enlace de 72 horas para que defina su propia contraseña (se reutiliza el mecanismo de recuperación: token aleatorio, solo se guarda su hash, un solo uso). Se agregan las páginas públicas `/olvido-contrasena` y `/restablecer-contrasena`, que faltaban para la recuperación (RF-04).
- **SoD-1 en el servidor:** se compara el nombre sin tildes ni mayúsculas contra todas las cuentas, incluso las desactivadas, para que cambiar de rol sea editar la cuenta existente y no crear otra. Nadie puede desactivarse, eliminarse ni cambiarse el rol a sí mismo, y siempre queda un Administrador activo.
- **Eliminar solo sin historial:** una cuenta que ingresó o dejó registros (bitácora, equipo, notificaciones…) se desactiva; la base de datos lo hace cumplir con sus llaves foráneas.
- **Correo saliente:** el transporte lee el SMTP de `configuracion_sistema` en cada envío (copia en memoria de 30 s que se invalida al guardar). Sin SMTP los mensajes esperan sin gastar intentos. La contraseña va cifrada con la clave maestra y no se devuelve nunca; vacía conserva la guardada. Se prueba antes de guardar, con correo de prueba opcional.
- **Reautenticación:** cambiar SMTP, almacenamiento o autenticación, restablecer el doble factor y eliminar una cuenta exigen haber confirmado la identidad en los últimos 10 minutos. La interfaz lo resuelve sola con una ventana (`useAccionSensible`) y repite la acción.
- **Fuera de alcance por ahora:** las credenciales de la cuenta de servicio del NAS (RF-103) no se guardan: el servicio corre con esa cuenta del sistema operativo. LDAP y Entra ID siguen en T-205 y T-206; en la pantalla figuran como «Próximamente».

### ADR-061 · Roles renombrables y derivados de un rol base (T-305)

- **Decisión:** la Jefatura de Auditoría puede renombrar cualquiera de los seis roles base y crear roles adicionales que heredan los permisos de uno base (`personalizado_<n>`). Cierra Q-01: no hay matriz de permisos editable; los permisos siguen en el código y en `02 §2`, así que renombrar o crear un rol no puede abrir un acceso nuevo.
- **Límites que protegen la segregación de funciones:** no se crea un rol basado en `administrador` (la Jefatura no puede otorgar permisos de Administrador); los roles base no se eliminan; un rol con personas asignadas, o usado como copia en una regla de alerta, tampoco. Dos roles no pueden llamarse igual.
- **Consecuencia:** el texto del rol que ve cada persona (ingreso, barra superior, listas) sale de `roles.nombre`, por lo que el cambio rige de inmediato sin tocar permisos (CA-13.3).

### ADR-062 · Importar y exportar el PAAR con las mismas hojas (T-405 y T-413)

- **Decisión:** las tablas del Excel se reconocen por sus **encabezados** («Código», «Unidad auditable», «Trabajo»/«Actividad»/«Solicitud», «Periodo», «<persona> (h)», «Ene»…«Dic»), no por su posición, y el tipo de cada tabla de trabajos lo da el título que la precede («Actividades normativas», «Actividades continuas», «Solicitudes de la dirección»; sin título es de riesgo). El análisis es una función pura sobre una cuadrícula de celdas (`dominio/importacion-plan.ts`) y la lectura del archivo (ExcelJS o un lector de CSV propio, con tope de hojas, filas y columnas) está aparte.
- **Dos pasos sin escribir el plan:** analizar deja la vista previa en `importaciones` (de quien la subió, vence en 24 horas) y confirmar la aplica en una sola transacción, con un renglón en el historial. Las filas con problemas **no se importan y se dicen** («omitida»); lo que se importa con un reparo (por ejemplo «Según calendario SEPS», sin meses) se avisa.
- **Meses:** los del cronograma mandan; si un trabajo no está en él, se entienden del texto del periodo (`analizarPeriodo`: «Mar–may», «Semestral»…); si no se entienden, el trabajo queda sin meses y con su texto. Los trabajos continuos que solo aparecen en el cronograma no se crean: se avisan (así el Excel de ejemplo da exactamente 15 trabajos y 4 650 h).
- **Estrategia:** `agregar` o `omitir_repetidas` (RF-14); se descarta `reemplazar`, que borraría trabajos con su historial. Los supuestos, el contexto, los objetivos y las brechas del libro solo se aplican al **crear** un plan; en un borrador existente solo se agregan unidades y trabajos.
- **Exportación:** el libro de Excel reproduce las hojas del ejemplo para que lo exportado se pueda volver a importar (una prueba lo verifica con las mismas cifras); el PDF es un resumen ejecutivo con las prioridades, los trabajos, los recursos y los indicadores. Ambos salen de los mismos servicios que alimentan la pantalla.
- **Límite conocido:** el campo «Alcance principal» del ejemplo no existe en el modelo y no se importa.

### ADR-063 · Informe trimestral con cifras congeladas y revisión de accesos certificada por la Jefatura (T-606 y T-607)

- **Informe trimestral:** un trabajo diario (6:00) genera el borrador del trimestre que cerró desde su **primer día hábil** (lunes a viernes; los feriados no se conocen y la Jefatura lo revisa igual) y, si el servicio estuvo apagado, lo genera al volver: el cálculo no depende del día exacto. No se ejecuta al arrancar para no competir con quien lo pide a mano; el único costo es un día de retraso si el servicio se reinicia pasada esa hora.
- **Cifras congeladas:** el borrador guarda una instantánea (`informes_trimestrales.instantanea`) armada con los mismos reportes de gestión, indicadores y fotografía mensual que ven las pantallas. La Jefatura puede recalcularla mientras es borrador; al enviarla queda fija, de modo que el órgano lee lo que se envió aunque los hallazgos cambien después. Los vencidos se calculan al corte de la generación, no «a la fecha de cierre del trimestre».
- **Flujo y avisos:** borrador → enviado (Jefatura; correo al órgano aprobador y copia a la Gerencia) → conocido (órgano, con el acta). El borrador solo lo ve la Jefatura. Los pendientes aparecen en la bandeja y en el menú.
- **Revisión de accesos (SoD-6):** la certifica la Jefatura y no el Administrador, que es quien otorga los accesos. Exige una decisión por cada cuenta activa (nada se revoca por omisión), una certificación por trimestre, no permite revocarse a sí misma ni al último Administrador y desactiva a los revocados cerrando sus sesiones, todo en una transacción con su registro en la bitácora.
- **Q-02 sigue abierta:** el informe solo cubre los hallazgos levantados en SIGAUD (no los de auditorías externas o del ente de control).

### ADR-064 · Directorio activo y Microsoft Entra ID: el rol siempre lo da SIGAUD (T-205 y T-206)

- **Cuentas, no aprovisionamiento automático:** el Administrador crea la cuenta en SIGAUD con su rol y su tipo (`local`, `ldap` o `entra`); el directorio o Microsoft solo dicen quién es la persona. Así la segregación de funciones (SoD-1: una persona, un rol) se comprueba en un solo lugar y ningún grupo del directorio puede dar permisos. **Se descarta** el mapeo opcional de grupos de AD a roles que preveía `08 §1`: queda como mejora si la cooperativa lo pide, con la misma comprobación de SoD-1.
- **LDAP/LDAPS (`ldapts`, ya previsto en 03 §4):** búsqueda con la cuenta de servicio y *bind* con la credencial de la persona. Se escapa el nombre de usuario en el filtro (RFC 4515), se rechaza la contraseña vacía (un *bind* anónimo «funciona» en muchos servidores), se niega el ingreso si la búsqueda da más de una coincidencia y se valida el certificado del servidor salvo que el Administrador lo desactive. Un directorio inalcanzable se registra pero responde igual que una contraseña errónea. Los cinco fallos seguidos bloquean la cuenta igual que una local. Para confirmar la identidad en acciones sensibles, una cuenta del directorio usa la contraseña del directorio.
- **Entra ID sin `openid-client`:** *authorization code* + PKCE implementado con `fetch` y `node:crypto` (una función de 100 líneas, `comun/jwt.ts`, probada con firmas reales, `alg: none`, confusión HS256, emisor, audiencia, vigencia y `nonce` distintos), para no agregar una dependencia por un flujo tan acotado. Los extremos de Microsoft se leen del documento de descubrimiento y se exige que sigan en `login.microsoftonline.com`; solo ingresan cuentas del inquilino configurado. El estado del flujo viaja en una cookie cifrada de 10 minutos, así no hay nada que guardar en el servidor.
- **Doble factor:** la política de SIGAUD se aplica igual a las cuentas externas (con Entra, quien tiene la política activa ve el código de SIGAUD además del de Microsoft; el Administrador puede ponerla en «opcional»). Como el ingreso por Entra llega sin pasar por el formulario, la sesión parcial entrega su token CSRF en el error `DOBLE_FACTOR_REQUERIDO`, lo que además corrige la recarga de la pantalla del código.
- **Secretos:** la contraseña de la cuenta de servicio y el secreto del cliente de Entra se guardan cifrados (AES-256-GCM) en `configuracion_sistema.autenticacion_secretos`, aparte de la configuración, y nunca se devuelven ni se escriben en la bitácora.
- **Sin verificar:** no hay un Active Directory ni un inquilino de Microsoft contra los cuales probar en este entorno. Antes de usarlos en producción hay que ejecutar «Probar la conexión» desde Autenticación y hacer un ingreso real de cada tipo.

## ADR-065 — Respaldos con `pg_dump`, cifrado por frase y restauración en base nueva

- **Contexto:** RNF-04 exige respaldos diarios con retención y restauración verificable, sin servicios externos (regla 8).
- **Decisión:** el trabajo `respaldos.programado` (pg-boss, cada 10 minutos) hace `pg_dump -Fc`, lo verifica con `pg_restore --list`, lo cifra si hay frase y registra huella SHA-256 en la tabla `respaldos` (solo el registro; el archivo queda en la carpeta). La retención conserva el último respaldo de cada uno de los N días recientes y de cada uno de los M meses recientes (`dominio/respaldos.ts`). La restauración siempre va a una base nueva y por línea de comandos.
- **Cifrado:** AES-256-GCM por flujo con clave derivada por scrypt de una frase que define el Administrador (`comun/cifrado-archivo.ts`). No se usa la clave maestra de la instalación a propósito: un respaldo se restaura en un servidor nuevo donde esa clave puede faltar. La frase se guarda cifrada con la clave maestra para que el trabajo automático la use, de modo que **el Administrador debe conservarla aparte**.
- **Conexión:** se prefiere el rol propietario (`baseDatos.urlMigraciones`, nuevo `urlRespaldos` en la configuración) porque la aplicación no puede leer todas las tablas con sus permisos mínimos. La contraseña viaja por `PGPASSWORD`, no por argumentos.
- **Sin paquetes nuevos:** se usan las herramientas cliente de PostgreSQL ya presentes en cualquier instalación del servidor.
- **Sin verificar:** no se probó contra PostgreSQL 15 ni 17 (solo `pg_dump` 18 en desarrollo; la CI los cubre) ni con carpetas de red.

## ADR-066 — Paquete de publicación: código compilado con `tsc` y dependencias de producción, no un solo archivo con esbuild

- **Contexto:** 03 preveía empaquetar la API con esbuild.
- **Decisión:** el paquete lleva `apps/api/dist` compilado con `tsc`, la interfaz de Vite, las dependencias de producción instaladas con `npm ci --omit=dev` desde el `package-lock.json`, el cliente de Prisma ya generado, las migraciones y el ejecutable de Node.js. No se agrega esbuild.
- **Por qué:** NestJS resuelve sus dependencias con `emitDecoratorMetadata`, que esbuild no genera: un único archivo empaquetado con esbuild rompería la inyección de dependencias. Además mantiene las mismas rutas relativas que usa el código (interfaz, migraciones) y evita un paquete más.
- **Consecuencia:** el paquete pesa más (unos 140 MB comprimido, casi todo Node.js y los motores de Prisma) y se arma en cada plataforma de destino.
- **Sin verificar:** solo se armó y arrancó en Windows x64 con Node 24 de desarrollo; falta el paquete de Linux y Node 22 (la CI de publicación lo hará).

## ADR-067 — Panel propio del Auditado (`tablero.ver_mi_area`)

- **Contexto:** el Auditado solo tenía «Mis hallazgos»: una lista. Necesita ver de un vistazo qué vence, qué espera su respuesta y cómo va su cumplimiento.
- **Decisión:** nuevo permiso `tablero.ver_mi_area` (solo Auditado) y `GET /tablero/mi-area`, que reutiliza `calcularTablero` y la regla de alertas con el alcance de `AlcanceDatosServicio.filtroHallazgos`. No se amplía `tablero.ver` porque expondría cifras gerenciales y de otras áreas (satisfacción, PAAR, comparación entre áreas).
- **Es solo lectura** (dashboards sin acciones operativas): cada fila enlaza al hallazgo, donde se responde y se sube evidencia. El Auditado entra por «Mi panel».
- **Límite:** el «cumplimiento a tiempo» compara el cierre con la fecha compromiso vigente al cierre; si se reprogramó, mide contra la fecha nueva.

## ADR-068 — Cobertura de notificaciones: los eventos que cambian lo que alguien debe hacer

- **Contexto:** una revisión de los casos de uso mostró que lo que *sube* a un aprobador y las alertas por fecha de los hallazgos avisaban, pero las decisiones que *vuelven* al área (plan devuelto o aprobado, reprogramación, riesgo asumido, cierre) y casi todo el PAAR (plan aprobado, programa de una auditoría, trabajos asignados, fechas) no. Además «se notifica a {área}» al iniciar un trabajo solo se escribía en el historial.
- **Decisión:** (1) `AvisoEventoHallazgoServicio` se llama desde el registro de eventos de cada servicio de hallazgos y consulta una tabla pura (`dominio/aviso-evento-hallazgo.ts`); (2) `AvisoPlanServicio` cubre el PAAR; (3) `AlertasServicio.ejecutarPaar` agrega las fechas del plan (trabajos y envío al ente de control); (4) `DestinoAviso.excluirUsuarioIds` evita avisar a quien hizo la acción; (5) los informes avisan al devolverse, retirarse y revertirse.
- **Sin reglas nuevas:** los avisos nuevos usan `avisarDirecto` con texto fijo y las alertas de fechas del plan, la clave de deduplicación; no se agregaron claves a `reglas_alerta` para no duplicar la pantalla de reglas. Si la cooperativa pide editar esos textos o apagarlos, se convierten en reglas.
- **Pendiente:** que la Jefatura pueda elegir qué avisos recibe por correo (hoy todo llega también a la campana); avisar a las personas del equipo cuando una solicitud de cambio aprobada les modifica horas.

## ADR-069 — Catálogo de áreas sugeridas, titular elegido de las cuentas y área al crear la persona

- **Contexto:** «Nuevo cargo» empezaba vacío y cada cooperativa inventaba sus áreas. El titular se escribía a mano (nombre y correo) sin vincularlo a una cuenta, pero lo que un Auditado ve se calcula por `titulares_cargo.usuario_id`: un titular escrito a mano **no veía los hallazgos de su área**. Además Usuarios editaba con panel lateral y Cargos con ventanas, y el panel era una barra pegada al borde con esquinas rectas, distinta del resto del vidrio.
- **Decisión:**
  1. Tabla `areas_sugeridas` con 26 áreas genéricas (datos iniciales de la migración). Son **sugerencias, no cargos**: crear el cargo es un acto aparte, y la API marca como existente la sugerencia cuyo nombre o puesto coincide con un cargo vigente.
  2. El titular, el titular nuevo y el suplente se **eligen de las cuentas activas con el rol de Auditado**; «Otra persona» permite escribir a quien no tiene cuenta. El servidor valida la cuenta (`PERSONA_NO_ES_AUDITADO`) y toma nombre y correo de ella, no del cuerpo de la petición.
  3. `POST /administracion/usuarios` acepta `cargoId` (Auditado y área sin titular): la persona queda como titular desde hoy, en la misma transacción. `GET /administracion/usuarios` devuelve `areas`.
  4. Interfaz: crear y editar siempre en ventanas, con botón de editar en cada fila; el panel lateral solo muestra detalle y ahora flota con esquinas redondeadas.
- **Alternativas descartadas:** precrear todas las áreas como cargos (un área sin titular recibiría hallazgos sin nadie a quien avisar); hacer obligatoria la cuenta (hay titulares sin cuenta, como un tercero de otra institución); un catálogo editable en pantalla (no hace falta: el área propia se crea como cargo).
- **Límite:** el catálogo no se edita desde la interfaz. Reemplazar a un titular existente al crear una persona no se permite: pasa por «Cambiar titular», que avisa y traspasa los hallazgos.
- **Cómo revertir (rollback):**
  - *Código:* el trabajo está en la rama `feature/catalogo-cargos` y el punto de partida lleva la etiqueta `antes-catalogo-cargos`. Para volver: `git checkout antes-catalogo-cargos`, o `git revert` de los commits de la rama si ya se integraron.
  - *Base de datos:* Prisma no tiene migración «hacia atrás». `apps/api/src/prisma/reversas/20261124150000_agregar_areas_sugeridas.sql` elimina la tabla y la fila de `_prisma_migrations` (hacer antes un respaldo desde Administración → Respaldos). No toca cargos, titulares ni hallazgos.
  - *Datos:* los titulares que se asignaron al crear personas son registros válidos y se conservan al revertir.

## ADR-070 — «Personas y áreas» en una sola pantalla y baja de un titular con reemplazo

- **Contexto:** «Usuarios y roles» y «Cargos y titulares» pedían la misma información (quién es la persona y a qué área representa) en dos lugares. Y se podía desactivar a quien era titular de un área con hallazgos abiertos: el área quedaba con un titular que ya no podía ingresar y los hallazgos sin nadie que los atendiera. (Los hallazgos pertenecen al **área**, no a la persona: «pasarlos a otra persona» es cambiar el titular del área.)
- **Decisión:**
  1. Una sola opción de menú, **«Personas y áreas»** (`/administracion/personas`), con dos pestañas (`?pestana=areas`). `/administracion/usuarios` y `/administracion/cargos` redirigen a la pestaña que corresponde, para no romper enlaces.
  2. **Baja con reemplazo.** `POST /administracion/usuarios/:id/deshabilitar` y `DELETE /administracion/usuarios/:id` aceptan `reemplazos[{cargoId, usuarioId}]` y resuelven las áreas de la persona **en la misma transacción** que la baja: cada área con reemplazo se traspasa con `CargosServicio.cambiarTitularEn` (el mismo código del flujo F-09: correo, constancia en cada hallazgo y bitácora); sin hallazgos abiertos y sin reemplazo, el área queda sin titular; con hallazgos abiertos y sin reemplazo, `422 REEMPLAZO_REQUERIDO`. `GET /administracion/usuarios/:id/responsabilidades` dice qué hay que resolver.
  3. Las **suplencias** vigentes o próximas de la persona se terminan solas (se conserva el historial); no se pide decidir, porque una suplencia no deja hallazgos sin responsable.
  4. Al **eliminar**, los titulares y suplencias pasados se conservan con su nombre pero dejan de apuntar a la cuenta (`usuario_id = NULL`).
  5. `PATCH /administracion/usuarios/:id` acepta `cargoId` para sumar un área sin titular a un Auditado. Quitar o reemplazar a un titular existente no se hace al editar: es la baja o «Cambiar el titular».
- **Alternativas descartadas:** una lista única que mezcle personas y áreas (las áreas existen aunque no tengan titular y una persona puede tener varias); permitir desactivar y «arreglar después» (deja hallazgos huérfanos); exigir decidir también las suplencias (innecesario).
- **Límite:** si no hay otra cuenta activa de Auditado, un área con hallazgos abiertos no permite la baja del titular; hay que crear antes la cuenta de quien lo reemplaza. No hay cambios de base de datos.
- **Cómo revertir (rollback):** el trabajo está en la rama `feature/personas-y-areas` y el punto de partida lleva la etiqueta `antes-personas-y-areas`. Para volver: `git checkout antes-personas-y-areas`, o `git revert -m 1` de la fusión si ya se integró. No hay migraciones ni datos que deshacer.

## ADR-071 — Las áreas solo relacionan: la persona se escribe una sola vez, en «Personas»

- **Contexto:** aun con el selector de cuentas (ADR-069), la pestaña Áreas seguía pidiendo datos de personas: «Otra persona» (nombre y correo), el jefe del área (nombre y correo) y copias de nombre y correo en cada titular. La información de una persona se escribía en dos pantallas y podía quedar distinta en cada una.
- **Decisión:**
  1. **Personas es el único lugar donde se escribe a una persona** (nombre, usuario, correo, rol, tipo de cuenta, doble factor y área). **Áreas solo la relaciona.**
  2. El titular, el titular nuevo y el suplente se envían **solo como `usuarioId`** (obligatorio). Ya no existe «Otra persona»: si la persona no está, se crea antes en Personas.
  3. El jefe del área se elige entre las cuentas activas con correo, de cualquier rol (`jefeUsuarioId`); sus datos se guardan en `nombre_jefe` y `correo_jefe`, sin migración. Al editar un área, el jefe actual se reconoce por su correo; si no se toca, no se envía y un jefe escrito a mano en datos antiguos se conserva.
  4. Como las áreas guardan una copia del nombre y el correo (a quién se avisa), **al editar a una persona se actualiza** su titularidad vigente, sus suplencias en curso y los cargos que jefatura, en la misma transacción.
- **Alternativas descartadas:** un vínculo vivo del jefe (`jefe_usuario_id`) con migración y lectura por unión en cada aviso (la copia mantenida al día basta y no toca el esquema); mantener «Otra persona» solo en la API (el invariante «un titular siempre tiene cuenta» valdría solo en la pantalla); borrar los titulares antiguos sin cuenta (se conservan como historial).
- **Límites:** una persona dada de baja que es jefe de un área sigue figurando como jefe hasta que se cambie (el aviso a su correo no se corta). Quien deba aparecer como titular pero no necesite ingresar al sistema debe tener una cuenta; no hay personas «sin cuenta».
- **Cómo revertir (rollback):** el trabajo está en la rama `feature/personas-y-areas` y este ajuste es su último commit; para quitarlo basta `git revert` de ese commit (o `git checkout antes-personas-y-areas` para volver antes de todo el módulo unificado). No hay migraciones ni datos que deshacer.

## ADR-072 — El área se carga desde Personas, también del catálogo

- **Contexto:** en el formulario de la persona, «Área que representa» estaba bloqueado hasta elegir el rol de Auditado y solo listaba cargos que ya existían sin titular. En una instalación nueva (sin cargos creados) quedaba vacío, y quien administra no podía «cargar las áreas» donde esperaba hacerlo.
- **Decisión:**
  1. El campo está **siempre habilitado mientras no se haya elegido rol**; al elegir un área, el rol pasa a **Auditado**. Si después se elige otro rol, el área se descarta (con otro rol, el campo se desactiva y explica por qué).
  2. Se ofrecen, además de los cargos sin titular, **las áreas del catálogo que aún no son un cargo** (marcadas «se crea al guardar»). `POST` y `PATCH /administracion/usuarios` aceptan `areaSugeridaId`: el cargo se crea con `CargosServicio.cargoDesdeSugerenciaEn` (nombre y puesto de la sugerencia) y la persona queda como titular, en la misma transacción. Si algo falla (rol que no es Auditado, área con titular, área inexistente) no queda ni la cuenta ni el cargo.
  3. El resto de la regla no cambia: no se reemplaza a un titular existente al asignar un área (se usa «Cambiar titular» o la baja con reemplazo).
  4. **Un solo titular por área, también entre nombres distintos.** El índice único parcial ya impedía dos titulares vigentes en un cargo, pero el catálogo seguía ofreciendo «Tecnología de la Información» aunque existiera «Jefatura de TI» (puesto «Jefe de Tecnología»). Ahora una sugerencia se da por cubierta si algún cargo tiene, como área o como puesto, su nombre o el de su puesto (`cargoQueCubre`, con «jefa» = «jefe»); al asignarla a una persona se usa ese cargo (y, si ya tiene titular, `CARGO_CON_TITULAR`) en vez de crear otro. Crear un cargo rechaza un nombre que solo cambie mayúsculas, tildes o espacios (`DUPLICADO`).
  4 bis. **La lista dice lo que hay.** El selector de área agrupa «Áreas ya creadas» (todas; las que tienen titular atenuadas y con su nombre: *«Jefatura de TI · Jefe de Tecnología — titular: Carolina Ríos»*) y «Áreas nuevas del catálogo (se crean al guardar)». Antes las ocupadas se ocultaban y el catálogo solo decía «se crea al guardar», lo que confundía. `CampoSeleccion` admite `grupo` y `deshabilitada` por opción.
  5. **Etiqueta «Área».** El campo y la columna se llaman «Área» (no «Área que representa»).
  6. **Los modales no se cierran con un clic fuera.** `Modal`, `DialogoConfirmacion` y `PanelLateral` ignoran el clic y el foco fuera de la ventana; se cierran con Cancelar / Cerrar (o `Esc`). Evita perder lo escrito por un toque por error.
  7. **Encabezado de tabla fijo y opaco.** El scroll de la aplicación ocurre en la hoja de contenido, que tiene relleno; el encabezado fijo se pegaba al borde del relleno y dejaba ver filas por encima. Ahora la hoja define `--encabezado-tabla-arriba` y el encabezado se pega a su borde.
- **Alternativas descartadas:** obligar a crear primero el cargo en Áreas (el flujo que se quería evitar); crear todas las áreas del catálogo al instalar (áreas sin titular recibiendo hallazgos sin nadie a quien avisar).
- **Cómo revertir (rollback):** punto de partida con la etiqueta `antes-area-desde-persona`; para quitarlo basta `git revert` del commit. No hay migraciones ni datos que deshacer (los cargos creados desde el catálogo son cargos normales).

## ADR-073 — T-707: seguridad y rendimiento medidos, y lo que salió

- **Contexto:** T-707 pide pruebas de rendimiento y de seguridad con corrección de lo que aparezca. Antes de publicar había una vulnerabilidad registrada en `prisma` 6 y no se había medido RNF-03.
- **Decisión y hallazgos:**
  1. **Dependencias: auditar lo que se instala, no el archivo de bloqueo.** `npm audit` marcaba 8 hallazgos (5 altos), pero el paquete de producción no trae la herramienta `prisma` (ni `@prisma/config`, `deepmerge-ts` ni `effect`): solo `@prisma/client`. `scripts/auditar-produccion.mjs` (invocado por `npm run release`) cruza cada hallazgo con los paquetes realmente instalados y falla si hay algo grave sin aceptar por escrito. `npm audit fix` actualizó `glob` y `minimatch` (alto, venían de `@fastify/static`). Queda aceptado `uuid` 8: `exceljs` solo llama a `uuid.v4()` sin `buf` y el aviso (GHSA-w5hq-g745-h8pq) afecta a v3, v5 y v6 con `buf`. Un `overrides` de npm para forzar `uuid` 11 **no tuvo efecto** (npm lo ignoró para `exceljs`), así que no se dejó nada a medias. Migrar a Prisma 7 no hace falta para producción.
  2. **Suite dedicada de seguridad** (`apps/api/src/seguridad/`, 28 pruebas): cabeceras, CORS, métodos, entradas hostiles, asignación masiva, enlaces de correo, escape de HTML, fórmulas en CSV, fijación de sesión y límite de peticiones. Encontró **dos defectos reales**, corregidos: un byte nulo en un texto daba `500` (PostgreSQL no lo admite; ahora `TuberiaZod` lo rechaza con `400 TEXTO_INVALIDO`) y el `429` no llevaba `Retry-After`.
  3. **Brecha entre el documento y el código:** 08 §5 decía que las subidas se verifican por su firma (*magic bytes*) y el código solo miraba la extensión. Ahora `contenidoCoincideConExtension` comprueba el inicio del archivo (PDF, PNG, JPG, zip y formatos de Office/OpenDocument, OLE para `.doc`/`.xls`/`.ppt`/`.msg`, sin bytes nulos en textos) y rechaza con `422 CONTENIDO_NO_COINCIDE`. Las pruebas que subían texto cualquiera con extensión `.pdf` usan ahora `conFirmaValida`.
  4. **Rendimiento (RNF-03) medido, y mal al principio.** La prueba (`npm run rendimiento`, 10 000 hallazgos, 50 usuarios con pausas de 1 a 3 s, ~24 peticiones por segundo, 10 conexiones a la base) mostró el dashboard en **8 a 14 s** y la bandeja en hasta **7 s**. Causas: `fechaDeNegocio` creaba un `Intl.DateTimeFormat` en cada llamada (decenas de miles por petición) y el dashboard traía título y la unión con el informe de cada hallazgo. Correcciones: un formateador por zona horaria y una memoria del día por tramos de 15 minutos (los desfases horarios son múltiplos de 15 minutos, así que un tramo nunca cruza dos días; probado contra el cálculo directo en 8 zonas, con horario de verano, +5:30 y +5:45, durante un año), y consultas livianas en el dashboard (el título solo de los hallazgos que se muestran). Resultado: API p95 259 ms (límite 500) y dashboard p95 1,5 s (límite 2 s), sin errores.
  5. **No se agregó k6.** La prueba propia reutiliza la semilla y la aplicación real sin binarios nuevos. Cliente y servidor comparten proceso y procesador, así que la cifra es más severa que la de un servidor dedicado; con 12 muestras del dashboard su p95 es orientativo (se puede alargar con `SIGAUD_RENDIMIENTO_SEGUNDOS`).
- **Pendiente de T-707:** OWASP ZAP (*baseline*): necesita descargar la herramienta (y Java), lo que requiere autorización expresa. También la lista de 100 000 contraseñas comprometidas.
- **Cómo revertir (rollback):** punto de partida con la etiqueta `antes-seguridad-t707` y rama `feature/seguridad-t707`. No hay cambios de base de datos. La firma de archivos se puede quitar sin riesgo de datos (los archivos ya guardados no cambian).

### ADR-074 · Mejoras de experiencia tras la evaluación funcional (7 dic 2026)

- **Contexto:** la evaluación por interfaz con los seis roles (`build/evaluacion/INFORME_FINAL_EVALUACION.md`) encontró mensajes genéricos que no decían el campo, sesiones que terminaban sin aviso, un acceso denegado que parecía un error, y «Mis hallazgos» del auditor que no mostraba los hallazgos de informes en borrador.
- **Decisión:**
  - **Validación de formularios:** el mensaje dice el campo y el motivo (`textoDeValidacion`, en `api/mensajes.ts`), con los mismos códigos de `errores.problemas` que usa la API.
  - **Duplicados:** la API indica el campo repetido (`detalles.campo`) y la interfaz lo nombra («Ya existe otro registro con este «Nombre de usuario»»).
  - **Sesión:** la pestaña recuerda que tenía sesión (`sessionStorage`). Si al recargar la API dice que no hay sesión, la pantalla de ingreso explica que terminó. Al ingresar se vuelve a la página pedida, solo si es una ruta interna.
  - **Hallazgo o informe no encontrado:** «No encontramos… Puede que no exista o que no tenga acceso». La API responde 404 también a los ajenos, a propósito, para no revelar que existen. `/informes/nuevo` cuenta como no encontrado.
  - **«Mis hallazgos» del auditor:** incluye los abiertos de informes en borrador, como dice ADR-052 (B2). El área sigue viendo solo lo emitido.
  - **Cabecera del hallazgo:** no repite «Cerrado» cuando el estado ya lo dice. El paso de verificación posterior explica qué falta para registrarla. El dashboard sin abiertos dice «No hay hallazgos abiertos» con la explicación de los dos casos.
- **Pendiente de decisión, sin cambios:** exportar un `.xlsx` real o usar punto y coma en el CSV (requiere librería y su ADR; 05 §3 fija el CSV con coma); quién ve la bitácora del sistema (la Jefatura hoy la lee); si el Consejo debe ver el detalle de un hallazgo.
- **Lint:** se excluye `build/evaluacion/**`, que son scripts de evaluación fuera del producto.

### ADR-075 · Aplicación de la revisión de la plataforma (8 dic 2026)

- **Contexto:** la revisión del 8 dic 2026 (`build/evaluacion/REVISION_PLATAFORMA_8_DIC_2026.md`) y el informe de evaluación (`INFORME_FINAL_EVALUACION.md`) dejaron decisiones pendientes. La persona responsable pidió aplicarlas todas.
- **Decisiones:**
  - **Exportación CSV:** separador punto y coma (`SEPARADOR_CSV` en `comun/csv.ts`), con BOM UTF-8. En configuración española Excel espera «;», y con coma todo cae en una columna. Se aplica a todos los CSV del sistema (hallazgos, bitácora, historial del PAAR y solicitudes de cambio). Los estados se exportan con los nombres de la pantalla y las fechas como DD/MM/AAAA. El botón dice «Exportar a CSV». El `.xlsx` real queda para una decisión posterior, porque exige una dependencia y su propio ADR. La importación del PAAR ya acepta «;» y no cambia.
  - **Bitácora del sistema (G-01):** solo la ve el Administrador (`bitacora_sistema.ver`). La Jefatura deja de leerla; el informe de cambios para la Jefatura queda como pendiente.
  - **Auditado sin área (A-04):** el usuario con rol Auditado debe tener un área (`cargoId` o `areaSugeridaId`).
  - **Reunión de cierre (fecha futura):** la fecha real no puede ser posterior a hoy (fecha de negocio). La API responde `FECHA_FUTURA`.
  - **Nombres de persona (A-05):** no se aceptan los caracteres `<` ni `>`. Se rechaza en lugar de guardarlo y mostrarlo literal.
  - **Consulta de informe con identificador no UUID (R-01):** no se consulta a la API; la pantalla dice «No encontramos este informe» al instante.
  - **Etiqueta del PAAR en el dashboard (R-02):** dice el año del tablero («Todavía no hay un plan aprobado o enviado para 2026»), en vez de «Este año».
- **No aplicado (decisión pendiente):** el aviso de reprogramación «fuera de plazo» (C-01). La regla vigente (`12_DECISIONES`, ADR de reprogramaciones) no tiene tope de plazo: el escalonamiento por número de reprogramaciones es el control. El tope de 90, 180 o 365 días aplica a la respuesta del plan de acción, no a la reprogramación.
- **Verificado sin cambio:** R-03 (`/bitacora`): el menú usa `/administracion/bitacora`; no es un defecto.
- **Pruebas:** lint (0 errores), typecheck y suite completa, ver sección de la revisión.

### ADR-076 · Acento teal de marca y lenguaje vidrio (8 dic 2026)

- **Contexto:** la persona responsable pidió que toda la plataforma (ingreso, cambio de contraseña y el resto) siga un estilo teal estandarizado. La guía (§10) ya fija el lenguaje «vidrio ligero» y la paleta teal de marca; el acento era ámbar.
- **Decisión:**
  - Se mantiene el lenguaje vidrio (§10) y no se adopta el estilo de superficies sólidas del catálogo propuesto.
  - El acento `--accent` pasa de ámbar a teal de marca (`#0E7C7B`), con texto `--accent-texto` blanco. Se usa en la marca del menú y en los contadores de pendientes.
  - El fondo ambiental pierde el tono ámbar y queda en teal. Los tokens siguen siendo la única fuente de color.
- **Pendiente:** no existe una pantalla de cambio de contraseña dentro de la sesión (solo «olvidé mi contraseña» y restablecer). Si se necesita, requiere un endpoint nuevo en la API (05 §3) y su pantalla.
- **Verificación:** pruebas de tokens y de contraste en `packages/ui`, y revisión visual de ingreso y panel.

### ADR-077 · Fuera de alcance: T-703, lo que queda de T-707 y LDAP/Entra ID (T-205/T-206)

- **Contexto:** la persona responsable indicó que no se deben hacer estas tareas en esta entrega.
- **Decisión:**
  - T-703 (paquete de Linux `install.sh` + systemd) queda fuera de alcance. Por eso el manual de instalación de T-708 para Linux tampoco se hace.
  - De T-707 se dan por cerrados OWASP ZAP (*baseline*), la lista de 100 000 contraseñas comprometidas y la migración a Prisma 7. Lo hecho en ADR-073 se mantiene.
  - LDAP y Entra ID (T-205/T-206) quedan fuera de alcance para la entrega. Su código y pruebas simuladas siguen en ADR-064.
- **Consecuencias:** T-705 (actualización) y T-706 (pruebas en VM) se hacen solo para Windows, según confirmó la persona responsable. T-706 queda solo con Windows Server 2022 y T-705 no incluye la ruta de Linux. Siguen pendientes el instalador de Windows (T-702), esas dos tareas y la parte de Windows del manual de instalación (T-708).

### ADR-078 · Pendientes fuera de alcance para esta versión y descarga de herramientas del instalador (T-702)

- **Contexto:** la persona responsable revisó los pendientes y autorizó solo la descarga de los instaladores. Indicó que la aplicación es local, de Windows, y no se expone a internet.
- **Decisión:**
  - Se descargan Inno Setup, WinSW y Node.js portable para armar el instalador de Windows (T-702).
  - Quedan **fuera de alcance para esta versión**: la escucha HTTPS directa, la rotación de registros, el `.xlsx`, las fechas de entrega de lo normativo, el memorando de inicio de trabajo y la firma de código del instalador (certificado).
- **Consecuencias:** estos puntos salen de los pendientes del backlog. Si la escucha HTTPS vuelve a ser necesaria, se abre una tarea nueva con su ADR.

### ADR-079 · Pendientes cerrados: aviso «listo», logo en la barra, estado del NAS y del correo, y verificación de integridad

- **Contexto:** la lista de pendientes técnicos (11_TAREAS) tenía cuatro puntos sin decisiones de producto pendientes.
- **Decisión:**
  - `POST /planes/:anio/listo` avisa a la Jefatura por correo y campana. Solo funciona con el plan en borrador y con `plan.editar_borrador`.
  - La barra lateral muestra el logo guardado. La sesión trae `organizacion.tieneLogo`. Limitación: al cambiar el logo, la barra se actualiza al recargar la página.
  - `/salud` informa el NAS (`no_configurado`, `activo` o `caido`, sin revelar la ruta) y el último correo enviado.
  - `archivos.integridad` revisa cada domingo a las 03:00 una muestra de hasta 50 evidencias del NAS. Si una huella no coincide o el archivo no se puede leer, queda en la bitácora y avisa al Administrador. No modifica ni borra el archivo.
- **Pendiente:** la prueba automática de `archivos.integridad` (hace falta una evidencia real en el NAS en la base de pruebas). El buscador y el resumen de bitácora para la Jefatura siguen siendo decisiones de producto.

### ADR-080 · Excel con `write-excel-file` y `read-excel-file` en lugar de ExcelJS (seguridad, T-413 y T-605)

- **Contexto:** la auditoría de producción bloqueó el instalador con ExcelJS 4.4.0. Esa versión arrastra `unzipper` 0.10.14, vulnerable a *Zip Slip*, y no hay corrección en la línea de ExcelJS. Un intento de forzar `unzipper` 0.12.5 con `overrides` dejó el árbol sin `unzipper` y ExcelJS dejó de cargar; se revirtió. La persona responsable pidió sustituir la librería y mantener la seguridad.
- **Decisión:**
  - `write-excel-file` 4.1.9 (MIT) escribe los libros del PAAR, los reportes por informe y los vencidos. `read-excel-file` 9.3.25 (MIT) lee el `.xlsx` de importación (RF-14).
  - Ambos son JavaScript puro para Node, sin compilación nativa. Dependencias transitivas nuevas, todas MIT: `archiver-node` 8.0.9, `unzipper-esm` 0.13.3, `fflate` 0.8.4, `saxen` 11.2.0 y `worker-f` 0.1.26. `unzipper-esm` es otro paquete que `unzipper`; la auditoría de producción no marca la vulnerabilidad de ExcelJS en el árbol nuevo.
  - La protección contra inyección de fórmulas (ADR-047) se mantiene: todo texto de los datos pasa por `textoSeguro`. El motor no escribe fórmulas ni texto enriquecido.
  - `apps/api/src/modulos/reportes/libro-excel.ts` centraliza el estilo de las celdas y la escritura del libro.
  - Se retira la excepción de `uuid` de `scripts/auditar-produccion.mjs`: ya no hay `uuid` en el árbol (la excepción dependía de ExcelJS).
- **Diferencias conocidas:**
  - La impresión no se ajusta a un ancho de página (`fitToWidth`). El motor solo fija el papel A4 y la orientación. Las hojas del PAAR salen horizontales; las del informe, con la orientación predeterminada.
  - Los colores se escriben como `#RRGGBB`. Los filtros de la hoja de hallazgos y de las tablas de vencidos se conservan, y el encabezado se fija.
  - Una fecha vacía se escribe como celda vacía, porque el formato de fecha solo aplica a fechas y números.
- **Auditoría:** `npm audit --omit=dev` después del cambio. Hallazgos altos del árbol nuevo: ninguno. Moderado: `minimatch` (denegación de servicio y `escape`, rango 7.0.0 a 11.0.7), que llega por `readdir-glob` y `archiver-node`. SIGAUD no alcanza esa ruta: `write-excel-file` solo llama a `archive.add` con datos en memoria y no usa la función de globbing de `archiver`. Queda como aviso de la auditoría hasta que `write-excel-file` publique una versión sin esa dependencia. Los altos de Prisma (`@prisma/config`, `deepmerge-ts`, `effect`) vienen de la herramienta de Prisma y no de este cambio.
- **Consecuencias:** `exceljs` sale de `apps/api/package.json`. La documentación de ADR-009, ADR-010 y ADR-047 describe la decisión original y queda como historia; la vigente es esta.

### ADR-081 · PostgreSQL 17 incluido en el instalador de Windows (T-702)

- **Contexto:** la persona responsable pidió que el instalador incluya todas las dependencias: si no hay PostgreSQL, lo instala; si ya existe, pregunta qué hacer. El asistente de `/instalacion` necesita una base de datos y un usuario con permiso para crearla.
- **Decisión:**
  - Se empaquetan los binarios oficiales de EDB para Windows x64 de PostgreSQL 17.12, revisión 17.12-3 (licencia PostgreSQL, permisiva). El SHA-256 del ZIP coincide con el publicado por EDB. Se omiten pgAdmin 4 y StackBuilder, que SIGAUD no usa.
  - Si no hay PostgreSQL registrado (`HKLM64\SOFTWARE\PostgreSQL\Installations`), el instalador crea una copia nueva con `preparar-postgresql.ps1`: cuenta local dedicada `sigaud_pg` (PostgreSQL no corre como administrador ni como SYSTEM), clúster en `%ProgramData%\SIGAUD\postgresql\datos`, servicio `SIGAUD-PostgreSQL` con arranque automático y el puerto que elija la persona (5432 por defecto).
  - Si ya hay PostgreSQL, el instalador pregunta: usarlo (sus datos se piden en el asistente de SIGAUD) o instalar una copia nueva en otro puerto (5433 por defecto).
  - La contraseña del superusuario `postgres` la escribe la persona en el instalador y no se guarda en ningún archivo permanente. La contraseña de la cuenta `sigaud_pg` es aleatoria y no se guarda.
  - La desinstalación detiene y quita el servicio de PostgreSQL, pero conserva sus datos en ProgramData.
- **Pendiente:** la prueba del flujo completo en una sesión de administrador (cuenta de servicio, derecho «Iniciar sesión como servicio», `initdb` como `sigaud_pg` y la rama de PostgreSQL existente). En esta sesión solo se probó `initdb`, el arranque y una conexión como usuario normal.

### ADR-082 · Microsoft Entra ID retirado; sincronización de personas con Active Directory (T-205, RF-02, RF-03)

- **Contexto:** la persona responsable decidió quitar Microsoft Entra ID y que las personas se tomen del directorio activo de la cooperativa. Antes, ADR-064 dejaba las cuentas `ldap` creadas a mano por el Administrador; ahora el directorio es la fuente de las personas, y SIGAUD sigue siendo quien decide el rol.
- **Decisión:**
  - **Entra ID se retira** de la API (`EntraServicio`, rutas, configuración y secreto), de `packages/shared`, de la interfaz, de las pruebas y de la base. La migración `20261209120000_quitar_microsoft_entra` aborta si quedan cuentas `entra`; no toca la migración ya publicada `20261110152500_restricciones_y_triggers`.
  - **Las cuentas `ldap` las trae la sincronización**; no se crean a mano. `POST /administracion/usuarios` solo crea cuentas `local`, y el rol por defecto es **Auditado**.
  - **Sincronización** (`SincronizacionDirectorioServicio`): lee con paginación (`ldapts`, 500 por página) las personas que cumplen `filtroPersonas`. Crea las nuevas activas como Auditado sin área, actualiza nombre, correo, DN y atributos (`cargo`/`title`, `departamento`/`department`, `telefono`/`telephoneNumber`, `oficina`/`physicalDeliveryOfficeName`) y marca `sincronizado_en`.
  - **Baja:** si el directorio deshabilita la cuenta (bit 0x0002 de `userAccountControl`) o ya no la trae, la cuenta queda inactiva y se cierran sus sesiones. No se elimina nada.
  - **Aviso de cambio de responsable:** si la persona dada de baja es titular de áreas con hallazgos abiertos o tiene actividades normativas a su cargo, la Jefatura y quien levantó cada hallazgo reciben una notificación. **No se reasigna nada automáticamente**: el cambio de responsable se hace como hoy, desde Cargos.
  - **Conflicto:** si una cuenta local tiene el mismo nombre de usuario que una persona del directorio, no se toca y la sincronización lo reporta en `conflictos`.
  - **Si el directorio no responde**, la sincronización falla y no da de baja a nadie.
  - **Frecuencia:** un trabajo revisa cada 5 minutos y sincroniza cuando pasó `minutosSincronizacion` desde la última sincronización (configurable, de 5 minutos a una semana, 60 por defecto). El botón «Sincronizar desde AD» corre ahora, con permiso `sistema.administrar`.
  - **Edición y baja a mano:** solo las cuentas `local`. Una cuenta `ldap` responde `CUENTA_DEL_DIRECTORIO`. Una cuenta local se elimina solo si nunca ingresó, no tiene bitácora, hallazgos a su nombre ni actividades normativas; si ya fue titular, se resuelve antes con el reemplazo de la baja.
- **Consecuencias:** la pantalla Personas y áreas muestra el origen (Directorio o Cuenta de SIGAUD), los atributos del directorio y la última sincronización. La configuración de LDAP suma `filtroPersonas` y `minutosSincronizacion`. ADR-064 queda vigente para el ingreso con LDAP y no para el alta de cuentas.
- **Pendiente:** no se pudo probar contra un Active Directory real. Las pruebas usan un directorio simulado. Falta la prueba en la instalación de la cooperativa con «Probar la conexión» y una sincronización real. La notificación de cambio de responsable se verificó por lectura de código; falta una prueba automática con hallazgos reales.

### ADR-083 · Código de integrante asignado por el servidor; la Jefatura es AI (RF-91)

- **Contexto:** al agregar un integrante había que escribir su código a mano, y la Jefatura de Auditoría figuraba como `JA`. La persona responsable pidió que el código sea automático, igual para externos y para personas del AD, y que solo la Jefatura tenga un código especial.
- **Decisión:**
  - **El servidor asigna el código** en la misma transacción del alta: `A1`, `A2`… siguiendo el mayor número libre. La entrada `esquemaCrearIntegrante` ya no lo lleva.
  - **La Jefatura de Auditoría recibe `AI`** si ese código está libre; si no, sigue la numeración A. Lo decide el rol de la cuenta (`claveRolBase = jefatura_auditoria`). Regla pura en `apps/api/src/dominio/codigo-integrante.ts`.
  - **Dos formas de alta en la interfaz:** «Sin cuenta de SIGAUD» (externo: nombre, cargo, especialidad) y «Usuario del AD» (elige una cuenta activa del directorio que no esté ya en el equipo; nombre y cargo vienen del AD).
  - **Semilla y datos de prueba:** la Jefatura pasa de `JA` a `AI`, y el informático de la demostración pasa de `AI` a `A3`. El código no cambia después de creado.
- **Consecuencias:** la instalación crea a la Jefatura con `AI`. Las cooperativas que ya tengan la ficha `JA` la conservan; no se renombra nada automáticamente.
- **Pendiente:** en el modo de edición el código se muestra, pero no se puede cambiar. Falta decidir qué pasa si una segunda persona con rol de Jefatura se agrega cuando `AI` ya está ocupado (hoy recibe la numeración A).

### ADR-084 · La Jefatura de Auditoría crea cuentas locales, con trazabilidad y sin cuentas de Administrador

- **Contexto:** para agregar a alguien al equipo que todavía no tiene cuenta, la Jefatura necesita crear la cuenta local desde la pestaña Equipo. Crear usuarios estaba reservado al Administrador (`sistema.administrar`).
- **Decisión:**
  - Nuevo permiso `usuarios.crear_local`, concedido al Administrador y a la Jefatura. Reemplaza a `sistema.administrar` solo en `POST /administracion/usuarios`; listar y editar usuarios sigue siendo del Administrador.
  - **Segregación:** la Jefatura no crea cuentas con rol Administrador (`403 VIOLACION_SEGREGACION`).
  - **Trazabilidad:** cada alta queda en `usuarios.creado_por` y en la bitácora (`usuario.creado`) con el actor que la hizo.
- **Consecuencias:** el Administrador ya no es el único que crea personas; la Jefatura puede hacerlo sin tocar roles de sistema.

### ADR-085 · Doble rol Jefatura + Auditor, solo en cooperativas pequeñas y para una sola persona

- **Contexto:** en una cooperativa pequeña la misma persona puede cumplir la Jefatura de Auditoría y el trabajo de auditora. Con varios auditores, en cambio, la Jefatura debe tener solo su rol. El tamaño lo decide cada cooperativa, no el sistema.
- **Decisión:**
  - **Sin interruptor de la cooperativa.** Una versión anterior tenía un permiso de la cooperativa en Configuración; se quitó porque el flujo resultaba confuso (la casilla de Configuración y la de Usuarios no decían lo mismo). Ahora el único control es la casilla «También es auditor» en Usuarios.
  - **Una sola persona a la vez:** tabla `doble_rol_jefatura` con clave primaria booleana y restricción `CHECK (id)`, de modo que la base admite como mucho una fila. Además, el servicio responde `DOBLE_ROL_YA_ASIGNADO` si otra persona ya la tiene.
  - **Solo la Jefatura** puede tenerlo (`DOBLE_ROL_REQUIERE_JEFATURA`).
  - **Quién lo asigna:** el Administrador, con `PATCH /administracion/usuarios/:id` (`auditorAdicional`). La Jefatura no se asigna permisos a sí misma.
  - **Permisos:** la sesión suma los permisos del rol Auditor a los de la Jefatura (`permisosEfectivos`). El rol principal sigue siendo Jefatura para todo lo demás.
  - **Segregación:** no cambia. La regla de que nadie revisa ni emite su propio informe se basa en `creado_por`, no en el rol, así que aplica también con el doble rol.
- **Consecuencias:** las migraciones `doble_rol_jefatura` (tabla) y `quitar_interruptor_jefatura` (quita la columna del interruptor); no se tocan migraciones publicadas. Quien tiene el doble rol no puede revisar ni emitir un informe que creó él mismo, igual que cualquier otro usuario.

### ADR-086 · Áreas: apagar para hallazgos, y áreas que llegan del directorio

- **Contexto:** la cooperativa tiene áreas que no reciben hallazgos (por ejemplo, áreas de apoyo), y el AD trae departamentos con varias personas (por ejemplo, Asesores de crédito). Antes no había forma de apagar un área, y el AD no creaba áreas.
- **Decisión:**
  - Nuevo campo `cargos.usa_para_hallazgos` (por defecto `true`). Un área apagada no recibe hallazgos nuevos ni reasignados (`422 AREA_NO_USA_HALLAZGOS`). Los hallazgos existentes no cambian.
  - Cada departamento activo del AD crea un área sin titular y **apagada**, salvo que ya exista un área con ese nombre (la comparación ignora tildes y mayúsculas, igual que el resto de áreas). Se registra en la bitácora (`cargo.creado`, origen `directorio`).
  - Si varias personas comparten departamento, el área no tiene titular: aparece «Por definir» hasta que alguien la asigne a mano. Nadie se asigna automáticamente.
  - Activar o apagar un área se hace con un icono en las acciones (`PATCH` con `usaParaHallazgos`).
- **Consecuencias:** el titular sigue restringido a cuentas con rol Auditado (ADR-075); asignar a otro rol requiere decidirlo aparte. Un área que el AD deja de traer no se borra (ya puede tener hallazgos).

### ADR-087 · El jefe del área determina el nombre, el puesto y el correo del área

- **Contexto:** al crear o editar un área, el administrador escribía el nombre y el correo, y el jefe se elegía aparte. Eso permitía que el nombre del área no coincidiera con la persona que la dirige.
- **Decisión:**
  - Primero se elige al jefe de la lista de cuentas activas.
  - El **nombre del área** toma el departamento de la cuenta en el directorio, y el **correo del área** toma el correo de la cuenta. Ambos quedan bloqueados.
  - El **puesto** (denominación) toma el cargo de la cuenta. Igual que el nombre y el correo, queda bloqueado: todo viene del directorio.
  - Al editar sin cambiar el jefe, el área conserva su nombre y correo actuales. Si el jefe cambia, el nombre y el correo se actualizan con la nueva cuenta.
  - Sin departamento en el directorio, el nombre queda vacío y el servidor no guarda el área.
  - Se quita el catálogo de áreas habituales (ADR-069) de este formulario. El catálogo sigue en la pantalla de Usuarios.
- **Consecuencias:** cambiar el jefe de un área existente puede renombrarla. Un área sin departamento no se puede crear desde el formulario.
- **Actualización (ADR-087):** si al guardar el área ya existe (por ejemplo, la creó la sincronización del directorio), no se crea otra: se le asigna el jefe y el correo de su cuenta. El titular no cambia desde este formulario; se asigna con el icono de titular. Los textos de ayuda de puesto, área y correo se quitaron: el origen de esos datos no se explica en pantalla.
- **Responsable por departamento:** al asignar el responsable de un área, la lista muestra primero las personas del departamento del directorio que coincide con el nombre del área. Si ninguna persona de ese departamento es Auditado, se muestran todas las de rol Auditado. Personas muestra el departamento y el cargo de cada cuenta del directorio.
- **Un solo campo, Responsable (ADR-087, segunda actualización):** el formulario de área ya no tiene «Jefe del área». Solo hay un campo, **Responsable**, que es el titular del cargo: al crear, se envía como titular; al editar, se asigna con el cambio de titular (RF-61). Así, el nombre elegido se ve en la tabla. Se quitaron las áreas que llegaron fuera del directorio y no tienen hallazgos (borrado lógico con motivo y bitácora). Las que tienen hallazgos no se pueden borrar (RF-63).

### ADR-088 · Origen de cada área y eliminación de áreas con hallazgos

- **Origen:** cada área tiene `origen`: `directorio` si nació del departamento del AD (o si su nombre coincide con un departamento del directorio al sincronizar), `local` si se creó en SIGAUD. La pantalla de Áreas muestra la marca **Del AD** o **Local**.
- **Eliminación de áreas fuera del AD con hallazgos:** el disparador `cargos_proteger_eliminacion` (migración 20261210140000) ahora cuenta solo hallazgos vigentes; un hallazgo borrado lógicamente ya no bloquea el área. El servicio de eliminación usa la misma regla. Los eventos de hallazgo y la bitácora nunca se borran. Se eliminaron así las áreas fuera del AD: Jefatura de TI, Gerencia de Negocios, Gerencia Financiera, Oficial de Cumplimiento y Contador General, con sus hallazgos (33 eliminaciones en bitácora con el motivo).

### ADR-090 · Responsable, alta y baja de áreas

- **Contexto:** en la pantalla de Áreas, al editar se podía elegir otro responsable sin usar «Cambiar el responsable»; al crear un área con responsable, el responsable no recibía el correo de confirmación (el alta lo daba por confirmado); elegir al responsable llenaba el área y el correo aunque el área fuera local; y la baja no tenía reglas claras.
- **Decisión:**
  - **Responsable:** si el área ya tiene responsable, el formulario lo muestra solo de lectura. El cambio se hace con «Cambiar el responsable de», que pasa por el aviso y la revisión (F-09). Si el área no tiene responsable, sí se puede elegir uno al editar.
  - **Alta con responsable:** usa el mismo camino que un cambio de responsable: el responsable recibe un aviso sin enlace y no tiene que aceptar nada.
  - **Datos del área:** elegir al responsable no llena el nombre del área, el puesto ni el correo. Un área local se escribe a mano; un área del AD mantiene esos datos bloqueados (ADR-089).
  - **Eliminar:** solo áreas locales (origen `local`). Se puede eliminar aunque tenga responsable actual o anteriores y suplencias, siempre que **ningún hallazgo** esté ligado al área (vigente, cerrado o eliminado lógicamente) ni a sus responsables. Si hay hallazgos, el área no se elimina nunca, para mantener la trazabilidad. Al eliminar se conserva la trazabilidad: borrado lógico con motivo, cierre del responsable actual con fecha, historial de responsables intacto y registro en la bitácora. El icono de eliminar aparece solo en áreas locales. Si el área no se puede eliminar, la ventana dice la razón (número de hallazgos) en lugar de abrir el formulario de baja. La API valida lo mismo y responde `CARGO_DEL_DIRECTORIO` o `CARGO_CON_HALLAZGOS`.
  - **Cambio de responsable (sin aceptación):** el nuevo responsable no acepta nada. Recibe un aviso por correo solo para que se entere. El cambio es inmediato: los hallazgos **abiertos** pasan al nuevo responsable, para que sepa qué tiene a su cargo. Los hallazgos **cerrados** se quedan con el responsable que los tenía, para mantener la trazabilidad y la auditoría. Cada hallazgo guarda quién responde por él y desde cuándo.
- **Implementado (migración 20261211100000):** cada hallazgo guarda su responsable en `hallazgos.titular_id`. Al cambiar el responsable, los abiertos pasan al nuevo y los cerrados conservan al anterior; el aviso no tiene enlace ni pide aceptar; se quitan las columnas del enlace de confirmación; el disparador impide eliminar un área con hallazgos de cualquier estado. F-09, RF-61/67, 04, 05 y 09 (CA-09.1) quedan al día.

### ADR-089 · Áreas nuevas se escriben a mano; áreas del AD quedan bloqueadas; filtros en el listado

- **Contexto:** ADR-087 bloqueaba el nombre, el puesto y el correo del área aunque el área no viniera del directorio. Un área nueva (que no está en el AD) no tenía forma de cargar esos datos.
- **Decisión:**
  - Al crear un área, el nombre, el puesto y el correo son campos editables. Elegir un responsable no los llena (ADR-090; antes se llenaban con su cuenta).
  - Un área **de origen AD** (al editarla, o cuando al guardar ya existe) mantiene el nombre, el puesto y el correo bloqueados: los trae el directorio.
  - Un área local se edita libremente.
  - El nombre del área es obligatorio para crear un área nueva; el formulario lo indica antes de enviar.
  - El listado tiene filtros tipo píldora con conteo: **Todas**, **Del AD**, **Locales** (origen, excluyentes) y **Sin responsable** (se combina con el origen). Se marcan con `aria-pressed`. Los filtros se hacen en el cliente sobre la lista completa.
  - En cada fila, las acciones frecuentes son Editar y Cambiar el responsable. Suplencias, activar o desactivar para hallazgos y eliminar van en un menú «Más acciones», que se cierra al elegir una opción o al hacer clic fuera.
  - Las columnas se mantienen: Área, Responsable, Suplente, Hallazgos abiertos y Acciones. Un área sin responsable se muestra como texto «Por definir», sin pastilla.
- **Consecuencias:** ADR-087 queda superado en lo que dice de bloquear el nombre, el puesto y el correo de un área nueva. Sigue vigente la regla de tomar los datos de la cuenta al elegir al responsable.

### ADR-091 · Sin datos reales del directorio en desarrollo; todo Auditado tiene área

> **Superado en parte por ADR-099:** el área pendiente, `AUDITADO_SIN_AREA` y el filtro «Pendientes de área» se retiran; el rol Auditado lo da el área que se responde.

- **Contexto:** la revisión de QA del 16 dic 2026 (`md/qa/informe-pruebas-integral-2026-12-16.md`) encontró 83 cuentas del directorio reales y correos pendientes a direcciones reales en la base de desarrollo (H-SEC-1). También encontró que el alta de un Auditado sin área se rechaza con un mensaje engañoso, mientras la sincronización del AD creaba Auditados sin área (H-AD15).
- **Decisiones:**
  - **Base de desarrollo sin datos reales.** En desarrollo, la autenticación por directorio queda deshabilitada (`configuracion_sistema.autenticacion.ldap.habilitado = false`), sin URL ni cuenta de servicio, y se elimina el secreto de la cuenta de servicio. Las cuentas de origen `ldap` se purgan junto con sus roles, sesiones, notificaciones, suplencias y titularidades. Los mensajes pendientes con correos reales se eliminan, y los datos de jefes de área reales se limpian. La purga se hizo en una transacción sin revisiones de accesos certificadas ni hallazgos ligados a esas titularidades. Las 15 cuentas locales se conservan.
  - **Todo Auditado tiene área.** Como se audita el área y no a la persona, cada área tiene un responsable, y una cuenta con rol Auditado debe estar asociada a un área (`cargoId` o `areaSugeridaId`). Se confirma ADR-075 (A-04).
- **Implementado (sincronización):** el alta de una cuenta del directorio nace **pendiente**: sin activar, hasta que la Jefatura le asigne un área. Una cuenta ya activa sin área se conserva (no se desactiva sola). Una cuenta solo se activa si el directorio la tiene activa **y** tiene área.
  - Al perder su última área (reemplazo o retiro de titular), el Auditado queda pendiente: se desactiva, se cierran sus sesiones y se registra `usuario.pendiente_de_area` en la bitácora.
  - Activar manualmente un Auditado sin área responde `AUDITADO_SIN_AREA`.
  - Un área sin titular vigente no recibe hallazgos nuevos ni reasignados (`AREA_SIN_RESPONSABLE`).
  - El alta del Auditado sin área muestra «El auditado debe tener un área» junto al selector de área.
- **Consecuencias:** en desarrollo no hay datos reales. La bitácora conserva nombres históricos de cuentas del directorio, porque no se puede borrar (AGENTS.md §3.2). Ese punto queda como decisión pendiente.

### ADR-092 · Correcciones de la revisión integral (sin directorio activo)

- **Contexto:** la revisión integral (`md/qa/informe-pruebas-integral-2026-12-16.md`) dejó hallazgos funcionales y de diseño. El directorio activo queda fuera de esta decisión: sus cuentas y áreas no se tocan.
- **Decisión:**
  - El selector de áreas del hallazgo ofrece solo áreas que usan hallazgos y tienen responsable (`recibeHallazgos` en `GET /cargos`).
  - Al asignar el primer responsable a un área, los hallazgos abiertos del área pasan a esa persona y quedan como evento `titular_cambiado`.
  - La revisión de accesos no tiene decisión por defecto: certificar exige decidir cada cuenta.
  - Un aviso de solicitud de PAAR se marca como leído al aprobarla o rechazarla. El enlace apunta a la solicitud (`?solicitud=<id>`).
  - No se repite en la campana un aviso no leído con el mismo tipo, título y enlace.
  - Los identificadores de ruta inválidos se etiquetan «(identificador)», no «(cuerpo)».
  - El mensaje de dominio no permitido lista los dominios permitidos.
  - Diseño: «Emitir» queda deshabilitado de verdad con el motivo visible; las acciones de las tablas quedan fijadas a la derecha; la barra lateral conserva etiquetas desde 1024 px; en celular los títulos pueden ocupar dos líneas; el cronograma tiene leyenda de celdas pendientes.
- **Fuera de alcance:** todo lo del directorio activo (sincronización, cuentas y áreas que vienen del directorio, reactivación automática). Queda pendiente de decisión con el usuario.
- **Pendientes registrados en el informe (§9):** H-AD7, D-4 (mensajes junto a cada campo), la tabla de Hallazgos fuera de `Tabla`, H-QA-1 (suite E2E) y la verificación visual de H-A3.

### ADR-093 · Pruebas de punta a punta con Playwright

- **Contexto:** `09_ESTRATEGIA_DE_PRUEBAS.md` pide pruebas E2E con Playwright en la canalización, y no existían. La revisión integral (H-QA-1) lo señaló.
- **Decisión:** se agrega `@playwright/test` (versión 1.66.0, licencia **Apache-2.0**, uso comercial sin costo, sin compilar código nativo en el servidor de la cooperativa: solo se usa en desarrollo y en la canalización). Se instala el navegador Chromium de Playwright para las pruebas.
- **Alcance de esta versión:** 26 pruebas en `e2e/`: ingreso y menú por rol (`roles.spec.ts`, 5); flujos F-01 a F-05 y F-09 a F-13 (`flujos.spec.ts`, 11); respuesta, reprogramación, verificación y requisitos de emisión (`cierre-y-respuesta.spec.ts`, 5); emisión del informe, aprobación del cierre y verificación posterior con cambio de estado (`emision-y-cierre.spec.ts`, 3); y revisión de diseño (`visual.spec.ts`, 2: modal del hallazgo a 768 px y barra lateral a 1440 px).
- **Base de pruebas:** `npm run e2e` ejecuta antes `scripts/e2e/preparar-bd.mjs`, que borra `sigaud_e2e`, aplica las migraciones y carga la demostración. Cada corrida parte del mismo estado; las pruebas que cambian datos (emisión, cierre) dependen de ese orden. La suite se niega a correr si la base no se llama `sigaud_e2e`.
- **Modo serie:** `emision-y-cierre.spec.ts` comparte el hallazgo INF2026-2-01: el cierre aprobado en la prueba F-06 es el punto de partida de la verificación posterior.
- **Límite de intentos de ingreso:** el API permite 10 ingresos por minuto por IP (08 §6). La suite espera la ventana cuando el API responde con el límite (`e2e/ingreso.ts`); no se cambia el límite del servidor.
- **Quién hace cada paso (F-04 a F-08):** la reunión de cierre la registra el dueño del informe; la emisión y el visto bueno de papeles, la Jefatura; la verificación posterior, quien levantó el hallazgo.
- **Límites de la cobertura:** no se prueban las pruebas de reversión (revertir emisión, reabrir cierre) ni la reincidencia desde la interfaz; la reincidencia se verifica solo en la semilla.
- **Base de datos:** la variable que lee el API es `SIGAUD_URL_BASE_DATOS`; Prisma lee `URL_BASE_DATOS`. Un error anterior pasó el nombre equivocado y el servidor de prueba escribió en la base de desarrollo; ver el informe de QA.
- **Base de pruebas:** la suite corre contra una base aparte con la demostración cargada (`SIGAUD_URL_BASE_DATOS_E2E`). No usa la base de desarrollo. El servidor de prueba usa puertos propios (API 3180, web 5180) y no reutiliza un servidor ya levantado.
- **Consecuencias:** se agrega `npm run e2e`. Para que la interfaz de desarrollo pueda usar otros puertos, `apps/web/vite.config.ts` lee `SIGAUD_PUERTO_WEB` y `SIGAUD_PUERTO` del proceso antes que el archivo `.env`.

### ADR-094 · Nombre del área vigente en los mensajes y sin duplicados al renombrar

- **Contexto:** al renombrar un área, sus mensajes pendientes seguían con el nombre de cuando se encolaron, y el renombrado no comparaba el nombre sin tildes ni mayúsculas, así que podía quedar «CONTABILIDAD» junto a «Contabilidad».
- **Decisión:** el área se identifica por su código. El mensaje guarda `cargo_id` y escribe la marca `{{area}}`; al alquilarse para envío se reemplaza por el nombre vigente (en el cuerpo, escapado) y esa versión queda registrada. Los mensajes ya enviados no cambian. Al renombrar se aplica la misma comparación que al crear: el nombre no puede coincidir con el de otra área vigente.
- **Límite:** los mensajes encolados antes de esta versión no tienen `cargo_id` y conservan el texto con que se encolaron.

### ADR-095 · Personas sin pestaña de áreas: áreas en una ventana y responsable desde la persona

- **Contexto:** en una estructura pequeña la pestaña «Áreas» y la de «Personas» duplicaban el trabajo: el responsable se elegía en el área y la persona no mostraba sus áreas.
- **Decisión:** la pantalla es solo «Personas». Las áreas se gestionan en la ventana «Áreas» (crear, renombrar, suplencias, activar para hallazgos, eliminar sin hallazgos). Un área es solo su nombre: no tiene puesto ni correo propios. El responsable se asigna desde la fila de la persona («Asignar área»), con la misma revisión del aviso de traspaso (ADR-090). Las rutas `/administracion/usuarios` y `/administracion/cargos` llevan a Personas.
- **Límite:** las áreas que vienen del directorio no se renombran: su nombre lo trae el AD. Los campos de puesto y correo de áreas ya guardadas se conservan en la base de datos, pero ya no se editan.

### ADR-096 · Responsables y suplentes en una sola ventana; la Jefatura también los asigna

- **Contexto:** el Administrador crea usuarios y áreas una sola vez; después el responsable y los suplentes cambian, y la Jefatura de Auditoría también debe poder hacerlo sin tocar la estructura. Había varias acciones separadas (cambiar responsable, suplencias, asignar área) que confundían.
- **Decisión:** permiso `responsables.administrar` para el Administrador y la Jefatura. Cubre listar áreas, cambiar el responsable (con revisión del aviso), designar y quitar suplentes, y leer las cuentas y roles para elegir personas. Crear, editar y eliminar áreas, y activarlas para hallazgos, siguen con `sistema.administrar`. La ventana «Responsable» es la única para estos cambios: se abre desde la fila del área o de la persona y muestra lo mismo. El cambio de responsable sigue moviendo los hallazgos abiertos (ADR-090).
- **Límite:** la Jefatura no ve el panel de la persona ni las acciones de cuenta (desactivar, restablecer, eliminar).

### ADR-097 · Baja de una persona solo sin responsabilidades; sin reemplazo en la baja

- **Contexto:** la baja con reemplazo (ADR-070) obligaba a elegir, dentro de la ventana de baja, quién recibía cada área. Eso duplicaba el cambio de responsable que ya existe en Áreas (ADR-096), con un flujo aparte y más riesgo de error. Se pidió que no haya acciones separadas para la misma responsabilidad.
- **Decisión:** desactivar o eliminar a una persona exige que no tenga áreas a su cargo ni suplencias vigentes o próximas. La API responde `422 TIENE_RESPONSABILIDADES` con las áreas y la cantidad de suplencias, sin cambiar nada. El cambio de responsable se hace solo en Áreas (ADR-096) y la suplencia se termina en su propia acción. El icono de desactivar de la pantalla de personas se deshabilita mientras la persona tenga áreas.
- **Consecuencias:** se retiran de la baja `reemplazos`, los códigos `REEMPLAZO_REQUERIDO` y `REEMPLAZO_INVALIDO`, y el traspaso y la terminación de suplencias que la baja hacía en la misma transacción. ADR-070 queda superado en esa parte; el resto de ADR-070 (cambio de titular con aviso y traspaso de hallazgos) sigue vigente en Áreas.
- **Límite:** el icono se deshabilita solo por las áreas que trae el listado; las suplencias las valida la API al desactivar.

### ADR-098 · Cuenta local con los mismos datos que el directorio activo

- **Contexto:** las cuentas que llegan del directorio traen cargo, departamento, teléfono y oficina; las cuentas locales se creaban sin ellos y quedaban incompletas en la lista de personas.
- **Decisión:** en una cuenta local son obligatorios nombre completo, usuario, correo, rol, área (para el Auditado), cargo, teléfono y oficina. La interfaz no guarda mientras falte alguno y dice cuáles; la API valida lo mismo (`ERROR_VALIDACION` con `campos`). Los tres datos (cargo, teléfono, oficina) se guardan en `atributos_directorio`, igual que en las cuentas del directorio, y se editan para las cuentas locales. El departamento no se pide aparte: es el área.
- **Consecuencias:** la columna Área / Cargo de la lista solo toma el cargo del directorio en cuentas `ldap`. Las cuentas locales existentes sin esos datos quedan incompletas hasta editarlas.

### ADR-099 · Rol Usuario; el Auditado lo da el área que responde; área de pertenencia obligatoria

- **Contexto:** con ADR-091, una persona que perdía su última área quedaba pendiente y desactivada, y el alta obligaba a elegir el rol Auditado. La Jefatura necesita que cada persona pertenezca a un área y que el responsable de un área pueda ser cualquier persona de la lista (local o del directorio). Auditar es sobre el área: quien responde por ella es quien debe ver y responder sus hallazgos.
- **Decisiones:**
  1. **Rol base `usuario`** (sin permisos de auditoría). Es el rol por defecto de toda persona nueva, local o del directorio. Se agrega a `CLAVES_ROL_BASE`, a la configuración por defecto y a la migración `20261217175105_rol_usuario_y_area_de_pertenencia`, que además amplía las restricciones de `roles`.
  2. **El rol Auditado se deriva.** Lo tiene quien es responsable vigente de un área (titular sin `hasta`, área no eliminada) o suplente vigente o próximo (`terminada_en` nulo y `hasta` no vencido). Quien deja de serlo vuelve a `usuario`. Una persona con otro rol (Auditor, Jefatura, Gerencia, Consejo, Administrador) conserva ese rol: el rol derivado solo cambia entre `usuario` y `auditado`. Se cierran sus sesiones y se registra `usuario.rol_cambiado` (motivo: responsable de área o dejó de serlo).
  3. **Cualquier persona activa con correo** puede ser responsable o suplente de un área, de cualquier rol.
  4. **Área de pertenencia obligatoria:** `usuarios.area_pertenencia_id` (FK a `cargos`, `ON DELETE SET NULL`). Es obligatoria al crear una cuenta local y al activar una cuenta sin área (`SIN_AREA_DE_PERTENENCIA`). No define permisos. En cuentas del directorio sale del departamento, y la sincronización la mantiene.
  5. **El rol Auditado no se elige.** La API responde `ROL_AUDITADO_DERIVADO` si se pide en el alta o en la edición, y a quien responde por un área no le cambia el rol a mano: primero se cambia el responsable en Áreas. La interfaz no ofrece ese rol.
  6. **Sin ingreso.** Una cuenta con rol Usuario no puede ingresar: el ingreso (local o del directorio) la rechaza con `CREDENCIALES_INVALIDAS`, sin sumar fallos, y sus sesiones abiertas dejan de valer. Así la pantalla vacía no existe. Si una persona debe ingresar, necesita un rol con funciones.
  7. **Supersede a ADR-091** en lo que hacía pendiente a la persona y en `AUDITADO_SIN_AREA`. Se retiran `PERSONA_NO_ES_AUDITADO` (ahora `PERSONA_SIN_CUENTA_ACTIVA`) y `AUDITADO_SIN_AREA`. Se conserva `AREA_SIN_RESPONSABLE`.
- **Supuestos aceptados:**
  - Una **suplencia** da el rol Auditado mientras está vigente o próxima, y lo quita al terminarla o cuando el cargo se elimina.
  - Una persona con otro rol que responde por un área no cambia de rol.
- **Consecuencias y brechas conocidas:**
  - **Sin proceso diario:** una suplencia que vence sin terminarse conserva el rol Auditado hasta que alguien la termine. Queda como pendiente de resolver (ver T-210).
  - La sincronización con el directorio recalcula el rol y el área de todas las cuentas `ldap` al final de cada pasada.
  - Los datos de la demostración se ajustan: cada persona tiene área de pertenencia, y quien no responde por un área queda como Usuario.
  - Los datos de la base de desarrollo que se inventaron (áreas de pertenencia, cargos y responsables) son ficticios.

### ADR-100 · Página de inicio por rol

- **Contexto:** al ingresar, cada persona llegaba a la primera opción del menú que le correspondía, y el Administrador podía caer en una pantalla que no era la suya.
- **Decisión:** una tabla fija `PAGINA_INICIAL_POR_ROL` en la interfaz: Administrador → Sistema; Auditor, Jefatura de Auditoría y Gerencia → Dashboard; Auditado → Mi panel; Consejo de Vigilancia → Informes. Si la página no corresponde por permisos o el rol no está en la tabla (rol propio), se usa la primera opción del menú.
- **Consecuencias:** los valores son de la aplicación y no de una cooperativa; si una cooperativa quiere otra página de inicio, hay que convertirla en parámetro.

### ADR-101 · La Jefatura no administra personas ni áreas

- **Contexto:** ADR-096 dio a la Jefatura el permiso `responsables.administrar` para asignar responsables y suplentes. La Jefatura pidió no tener Personas y áreas en su menú.
- **Decisión:** el permiso `responsables.administrar` queda solo para el Administrador. La Jefatura pierde la opción Personas y áreas y no puede leer cuentas ni roles ni asignar responsables o suplentes por la API (403). Conserva la configuración de auditoría, los informes y el PAAR.
- **Consecuencias:** las pruebas de la Jefatura pasan a 403 en áreas y cuentas. La matriz de acceso no ingresa con el rol Usuario, que no puede ingresar (ADR-099).


### ADR-102 · Colores de botones de ícono y sugerencias

- **Contexto:** la sugerencia (*tooltip*) era translúcida con texto oscuro, distinta de lo que pide la guía, y todos los botones de ícono se volvían teal al pasar el mouse, incluso los de peligro.
- **Decisión:** la sugerencia es sólida (`--brand-900`, texto blanco). Cada variante del botón de ícono tiene su propio color al pasar el mouse. La sombra de la columna fija sale de un token.
- **Segunda vuelta:** los iconos de acción tienen color según su significado (desactivar en ámbar con la variante `advertencia`; habilitar en verde; restablecer el doble factor en teal). El dashboard usa borde neutro cuando no hay meta y la cifra toma el color del estado en verde y en rojo.
- **Consecuencias:** cambio solo visual; no altera permisos ni comportamiento.

### ADR-103 · Dashboard ejecutivo: gráficos que responden preguntas de gestión

- **Contexto:** el dashboard tenía muchas tarjetas con solo una cifra y pocos gráficos. Los usuarios no veían qué aportaba para entender el estado de la gestión, y la pantalla principal obligaba a desplazarse.
- **Decisión:** cada pieza responde una pregunta de gestión con un gráfico. La pantalla «Resumen» tiene cuatro indicadores en una franja (con su meta y semáforo) y cuatro gráficos: abiertos por área y riesgo (barras apiladas), evolución de abiertos y vencidos (línea mensual), abiertos por etapa (dona) y cumplimiento de compromisos por área frente a la meta (barras con marca de meta). El resto va en pestañas: Hallazgos, Plazos, PAAR y cobertura, Decisiones e Informes.
- **Datos:** `GET /tablero/hallazgos` agrega `distribucion` (por estado y por riesgo). `GET /tablero` agrega `vencidos` a cada mes de `serieAbiertos`; los vencidos de meses anteriores usan la fecha compromiso vigente, sin reconstruir las reprogramaciones. No se agregan permisos ni endpoints nuevos.
- **Desplazamiento (ADR-103, tercera entrega):** se retira la restricción de no desplazarse en 1366×768 para que las gráficas tengan el tamaño del prototipo aprobado; el resumen puede bajar.
- **Estilo visual (ADR-103, segunda entrega):** las cifras de abiertos y vencidos llevan una mini gráfica de su serie mensual; los gráficos mantienen los colores y tarjetas de la plataforma (teal, tokens de superficie), no una paleta nueva.
- **Lo que queda fuera:** la distribución por responsable (el sistema no tiene ese dato agregado) y los filtros cruzados entre gráficos.
- **Consecuencias:** la lógica de los indicadores, el filtro por tipo de auditoría y los permisos no cambian. Las pruebas de la pantalla se adaptaron a las pestañas.

### ADR-104 · Chart.js para los gráficos del dashboard

- **Contexto:** los gráficos del dashboard se dibujaban con componentes SVG propios. Su aspecto no se parecía al prototipo aprobado (áreas suaves, línea punteada, dona con leyenda, barras con meta), que está hecho con Chart.js.
- **Decisión:** se agrega `chart.js` 4.6.3 (licencia MIT, sin código nativo ni servicios externos; cumple las reglas de §3 de AGENTS.md). Se usa directamente, sin `react-chartjs-2`, para no sumar otra dependencia. Solo se usa en el dashboard; los demás gráficos de la aplicación no cambian.
- **Consecuencias:** el paquete web pesa más. Las pruebas del dashboard simulan el canvas. Los textos de la leyenda y del eje siguen en `es.json`.
