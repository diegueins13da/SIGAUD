# 11 · Tareas y estado de implementación

**Estados:** ⬜ pendiente · 🟦 en curso · ✅ hecho · ⛔ bloqueado.
**Prioridad:** P0 (imprescindible para la versión 1.0) · P1 (importante) · P2 (deseable).

Actualice el estado en el mismo PR que completa la tarea. Cada tarea indica los requisitos (RF/RNF) y flujos (F) que cubre.

## Hito 0 · Definición (completado)

| ID | Tarea | Estado |
|---|---|---|
| T-000 | Prototipo navegable con todos los flujos y datos ficticios (Claude Design) | ✅ |
| T-001 | Documentación del proyecto (AGENTS, CLAUDE, README, 01–12) | ✅ |
| T-003 | Todo el código y los documentos en español (ADR-020, `13_VOCABULARIO.md`); migraciones reescritas | ✅ |
| T-002 | Repositorio git inicializado, `.gitignore`, `CLAUDE.md` raíz y entorno verificado (Node 24, npm 11, PostgreSQL 18, Docker; ADR-016/017) | ✅ |

## Hito 1 · Base técnica

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-101 | Monorepo con npm workspaces (`apps/api`, `apps/web`, `packages/shared`, `packages/ui`), TS estricto, ESLint, Prettier y Husky | P0 | 07 | ✅ (`apps/web` y `packages/ui` se crean en T-108/T-109) |
| T-102 | NestJS + Fastify, configuración (`sigaud.configuracion.json` + `SIGAUD_*`), Pino y `/salud` | P0 | 03 | ✅ (pendiente: rotación diaria de archivos de registro y comprobaciones de BD/cola/NAS/SMTP en `/salud`, que llegan con T-103, T-106 y T-501) |
| T-103 | Prisma: esquema inicial completo (04), triggers de solo inserción y cadena de hashes | P0 | 04, 08 §7 | ✅ (19 pruebas contra PostgreSQL real) |
| T-103b | Semilla de demostración: cooperativa ficticia COAC Horizonte Andino (`bd:sembrar:demo`) | P0 | 04 §7 | ✅ (18 pruebas; se actualizará cuando existan las pantallas) |
| T-104 | Paquete `shared`: enums, permisos (matriz de 02), códigos de error y esquemas base | P0 | 02, 05 | ✅ (los enums se comparan con los CHECK de la base en una prueba de integración) |
| T-105 | Filtro global de errores, `TuberiaZod`, `GuardiaPermisos`, `BitacoraServicio` y `BandejaSalidaServicio` | P0 | 05 §2, 07 §3 | ✅ (la guardia lee `request.actor`, que completará el módulo de autenticación en T-202/T-204) |
| T-106 | pg-boss: registro de trabajos y `correo.despachar` con reintentos | P0 | 03 §6, RF-71 | ✅ (el transporte SMTP real se enlaza en T-306; mientras tanto los mensajes esperan sin gastar intentos) |
| T-107 | CI: lint, typecheck, unitarias, integración con PostgreSQL (15 y 17), *build* y `npm audit` (`.github/workflows/ci.yml`; la corrida real solo se ve al subirlo a GitHub) | P0 | 09 §4 | ✅ |
| T-108 | `packages/ui`: tokens, Button, IconButton + Tooltip, Pill, Table/Card, Drawer, Modal, ConfirmDialog, Toast, EmptyState, Tabs y Stepper | P0 | 06 | ✅ (11 componentes más `CampoTexto` y `CabeceraPagina`, 18 pruebas; el *gantt*, el mapa de calor y `FileDrop` llegan con sus módulos) |
| T-109 | *Shell* de la interfaz: barra lateral plegable, barra superior, cabecera de página, rutas *lazy* e i18n `es.json` | P0 | 06 §2 | ✅ (más la pantalla de ingreso con doble factor; 40 pruebas) |

## Hito 2 · Instalación y acceso

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-201 | Modo instalación y asistente `/instalacion` (9 pasos) con token: **API** (requisitos, conexión, migraciones propias, roles y permisos, cooperativa, Administrador, Jefatura, correo y NAS, finalización y reinicio en proceso) | P0 | F-14, RNF-01, 10 §3.4 | ✅ (backend; las pantallas están en T-201b) |
| T-201b | Pantallas del asistente `/instalacion` en React (9 pasos con el *stepper*, progreso por SSE y envío de `X-Token-Instalacion`) | P0 | F-14, 10 §3.4 | ✅ (28 pruebas; recorrido real en el navegador contra PostgreSQL, con reinicio en proceso e ingreso posterior) |
| T-202 | Ingreso local con argon2id, bloqueo y recuperación | P0 | RF-01, RF-04 | ✅ |
| T-203 | Doble factor TOTP con enrolamiento y códigos de recuperación | P0 | RF-01 | ✅ |
| T-204 | Sesiones en el servidor, CSRF, inactividad y reautenticación | P0 | 08 §2 | ✅ (la reautenticación se aplica con `@RequiereReautenticacion()`; las acciones sensibles del Administrador la usarán en T-306) |
| T-205 | LDAP/AD: ingreso y sincronización de personas | P1 | RF-02 | 🟡 Código y pruebas hechos (ADR-064, ADR-082): ingreso con el directorio; sincronización periódica y a pedido («Sincronizar desde AD»), atributos del directorio, baja de quien el directorio deshabilita y aviso de cambio de responsable. Desde ADR-091 las altas nacen pendientes de área (sin activar) y solo se activan con área. Probado con un directorio simulado; **falta probarlo contra un Active Directory real** en la instalación de la cooperativa |
| T-208 | Todo Auditado tiene área y toda área tiene responsable (ADR-091, superado por ADR-099) | P0 | RF-02, RF-64, RF-65 | ✅ Código, pruebas de integración (área sin responsable, última área, activación sin área, sincronización) y pruebas de interfaz (filtro «Pendientes de área» y mensaje del alta) hechos |
| T-209 | Correcciones de la revisión integral, sin directorio activo (ADR-092) | P0 | RF-01, RF-12, RF-64, RF-65, RF-101 | 🟢 Hecho. Error junto al campo en todos los formularios con validación del servidor; avance de evidencias y SMTP opcional incluidos. E2E: 26 pruebas (ADR-093). Lo del directorio activo queda fuera de esta versión |
| T-210 | Rol Usuario, Auditado derivado del área y área de pertenencia obligatoria (ADR-099) | P0 | RF-02, RF-60, RF-65, RF-100 | 🟡 Código, migración, pruebas de API y de interfaz hechos. Pendientes: revisión de la vista de Áreas y la brecha de la suplencia vencida no terminada (sin tarea de vencimiento automático) |
| T-206 | Microsoft Entra ID (OIDC + PKCE) | — | RF-03 | ⛔ Retirado (ADR-082): se quitó de la API, la interfaz, la base de datos y las pruebas |
| T-207 | Alcance por fila por rol (repositorios con `Actor`) y pruebas de matriz rol × endpoint | P0 | 02 §2, CA-S.1/2/6 | ✅ (rutas de consulta de hallazgos, informes y PAAR; el alcance de archivos y evidencias llega con T-501) |

## Hito 3 · Configuración

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-301 | Cooperativa (incluido el logo) | P0 | RF-90 | ✅ (datos, cifras de referencia y logo con validación de firma) |
| T-302 | Equipo de auditoría (columnas dinámicas de horas) | P0 | RF-91, CA-13.2 | ✅ (alta, edición, activar/desactivar y baja con `INTEGRANTE_CON_HORAS`) |
| T-303 | Metodología de riesgo: escala, criterios y niveles con validaciones y vista previa | P0 | RF-92, CA-13.1 | ✅ (escala 3×3 a 5×5, niveles con validaciones, vista previa del mapa de calor y ajuste de los borradores) |
| T-304 | Catálogo normativo, indicadores, aprobación y plazos, y codificación de informes | P0 | RF-93–95 | ✅ (catálogo normativo, indicadores automáticos y manuales, y aprobación y plazos) |
| T-305 | Roles: renombrar y crear a partir de un rol base | P1 | RF-96, CA-13.3 | ✅ (ADR-061; pestaña «Roles» en Configuración; los roles creados se eliminan solo si nadie los usa) |
| T-306 | Administración: usuarios (SoD-1), SMTP con prueba, almacenamiento con prueba, autenticación y reglas de alerta | P0 | RF-100–104 | ✅ (ADR-060; pantallas de usuarios, correo, almacenamiento, autenticación, reglas de alerta y estado del sistema; el correo ya sale por el SMTP guardado; las acciones sensibles piden confirmar identidad. La revisión trimestral de accesos (T-607) está hecha. LDAP entra con la sincronización de ADR-082 (T-205); Entra ID retirado (T-206)) |
| T-307 | Cargos, cambio de titular con traspaso y enlace de confirmación, y suplencias | P0 | RF-60–63, F-09, F-10 | ✅ (ADR-059; `/administracion/cargos` con ventanas de alta, edición, cambio de titular en dos pasos con revisión del aviso, suplencias y baja. **ADR-090:** el enlace público `/traspaso/:token` y «Falta confirmar» se quitaron: el responsable nuevo solo recibe aviso y los hallazgos abiertos pasan a él; las áreas con hallazgos no se eliminan El suplente aún no puede actuar sobre los hallazgos del cargo desde la interfaz más allá de lo que ya resuelve el alcance por cargo) |
| T-308 | Bitácora del sistema con filtros, exportación y verificación de la cadena | P0 | RF-105, 08 §7 | ✅ (ADR-058; filtros por acción, persona y día, exportación a CSV con constancia, verificación de la cadena de hashes) |
| T-309 | Catálogo de áreas sugeridas, titular y suplente elegidos de las cuentas, área al crear una persona y panel lateral flotante | P1 | RF-64, RF-65 | ✅ (ADR-069; migración `agregar_areas_sugeridas` con su reversa en `apps/api/src/prisma/reversas/`. Las pantallas de Cargos y Usuarios del manual ya se recapturaron) |
| T-310 | «Personas y áreas» en una sola pantalla, baja de un titular con reemplazo de sus áreas y área al editar una persona | P1 | RF-66, RF-67, F-09 | ✅ (ADR-070; `/administracion/usuarios` y `/administracion/cargos` redirigen a las pestañas. Sin cambios de base de datos: no hay migración que revertir) |
| T-322 | Personas sin pestaña de áreas: ventana «Áreas», área solo con nombre y «Asignar área» desde la persona; renombrar cambia los avisos pendientes | P1 | RF-66, RF-60, F-09 | ✅ (ADR-094 y ADR-095; migración `mensajes_salida_cargo`. Pruebas de API y web; E2E F-09 y F-10 actualizados) |
| T-311 | Las áreas solo relacionan: titular, suplente y jefe elegidos de las cuentas, y datos de la persona mantenidos al día en las áreas | P1 | RF-68 | ✅ (ADR-071; sin cambios de base de datos. Los titulares y jefes escritos a mano antes se siguen mostrando) |
| T-312 | Cargar el área desde Personas: catálogo incluido, rol Auditado automático y área siempre habilitada | P1 | RF-69 | ✅ (ADR-072; sin cambios de base de datos) |
| T-313 | Un solo titular por área, modales que no se cierran con un clic fuera y encabezado de tabla fijo | P1 | RF-64 | ✅ (ADR-072; sin cambios de base de datos) |

## Hito 4 · PAAR

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-401 | Dominio: nivel de riesgo, capacidad, carga por persona, analizador de periodos y *diff* del plan | P0 | RF-11, RF-16, RF-19, RF-24 a RF-26 | ✅ (nivel y puntaje, capacidad y carga igual al Excel —con el redondeo a la decena, ADR-029—, cobertura y orden por riesgo, ciclo de vida del plan en `dominio/plan.ts`, analizador de periodos en `shared/periodos.ts`, reglas de la actividad y de su ejecución en `dominio/actividad.ts` y `dominio/ejecucion.ts`; el *diff* del plan se resolvió con el historial por campo, ADR-031) |
| T-402 | "Nuevo plan" (en blanco, copia o importación) y eliminación del borrador | P0 | RF-10, RF-23 | ✅ (en blanco, copia e importación desde Excel, T-405) |
| T-403 | Matriz de riesgos, mapa de calor y panel de prioridad (ranking por puntaje, cobertura y orden sugerido) | P0 | RF-11, RF-24 a RF-26 | ✅ |
| T-404 | Actividades y cronograma (Gantt con clic en el mes) | P0 | RF-12, RF-13 (incluye el tipo solicitud de la dirección) | ✅ (borrador: alta, edición, mes por clic, baja lógica y horas por persona; la API, las pestañas «Cronograma» y «Actividades» y el componente `Cronograma`. La barra rayada de lo pendiente llega con T-409) |
| T-405 | Importación Excel/CSV en dos pasos con vista previa y plantilla | P0 | RF-14, CA-01.1 | ✅ (ADR-062; el Excel de ejemplo da 12 unidades y 15 actividades con 4 650 h; «Nuevo plan → importar» y «Actividades → importar»; CSV con plantilla) |
| T-406 | Agregar desde el catálogo normativo | P1 | RF-15 | ✅ |
| T-407 | Recursos y carga por persona | P0 | RF-16 | ✅ (capacidad, uso por destino y carga por persona, con edición de seguimiento e informes) |
| T-408 | Aprobación con acta (y validación de cobertura de riesgo con justificación), anulación y registro del envío | P0 | RF-17, RF-25, CA-01.2/3/6 | ✅ |
| T-409 | Solicitudes de cambio al plan aprobado (agregar, modificar, reprogramar, cancelar) con filas pendientes en el cronograma | P0 | RF-18, F-03, CA-01.4 | ✅ (API, panel de solicitudes con aprobar y rechazar, y la barra rayada; el aviso por correo a la Jefatura y al solicitante ya sale (T-601); la bandeja "Por aprobar" la muestra desde T-603) |
| T-410 | Historial de cambios (pestaña "Cambios") y exportación | P0 | RF-19 | ✅ (lectura paginada con filtro de fase y descarga en CSV; el `.xlsx` del plan ya existe, T-413) |
| T-411 | Ejecución: inicio formal con programa e independencia, aprobación del programa, cierre, revertir y reabrir | P0 | RF-20, F-02 | ✅ (sin el memorando de inicio por correo, T-601, ni el informe vinculado, que llega con el Hito 5: hoy `informeId` es opcional) |
| T-412 | Indicadores automáticos y manuales | P1 | RF-21 | ✅ (cumplimiento, cobertura y desviación de horas se calculan; `normativas_a_tiempo`, `informes_30_dias` y `recomendaciones_en_plazo` salen «sin dato» con su motivo hasta tener fechas de entrega, informes y hallazgos) |
| T-413 | Exportación a Excel y resumen PDF para el órgano aprobador | P1 | RF-22 | ✅ (ADR-062; el libro exportado se puede volver a importar con las mismas cifras) |

## Hito 5 · Informes y hallazgos

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-501 | `AlmacenamientoServicio` (NAS): carpetas del informe, subida en *streaming*, SHA-256, versiones y descarga con registro | P0 | RF-30, RF-46, 08 §5 | ✅ (papeles de trabajo; las versiones de evidencias y `accesos_evidencia` llegan con T-509; falta la verificación periódica de integridad `archivos.integridad`) |
| T-502 | Informes: CRUD, estados, retirar, devolver y revertir emisión | P0 | RF-31, RF-36 | ✅ (ADR-032) |
| T-503 | Papeles de trabajo con visto bueno | P0 | RF-32 | ✅ |
| T-504 | Reunión de cierre, verificación de requisitos y emisión controlada | P0 | RF-33, RF-34, CA-04.1/2 | ✅ (al emitir se crean distribuciones y encuestas; los correos salen con T-601) |
| T-505 | Distribución con acuse y encuesta | P1 | RF-35 | ✅ (los acuses pendientes aparecen en la bandeja «Por aprobar» (T-603) y el enlace de la encuesta en el correo con T-601) |
| T-506 | Hallazgos: CRUD con las reglas de edición y eliminación, filtros y exportación | P0 | RF-40, RF-51, RF-53 | ✅ (ADR-033; la exportación es CSV para Excel, el `.xlsx` del plan ya existe, T-413; «reabrir» llega con T-510) |
| T-507 | Dominio y casos de uso: respuesta, plan de acción, plazo máximo, 2.º nivel y discrepancia | P0 | RF-41–43, F-05, CA-05.* | ✅ (ADR-034; la postura «asume el riesgo» queda pendiente de la Gerencia hasta T-508; los avisos salen con T-601) |
| T-508 | Riesgo asumido: Gerencia y conocimiento del órgano aprobador | P0 | RF-44, CA-05.3 | ✅ (ADR-034; la bandeja «Por aprobar» del órgano la muestra desde T-603 y el aviso en el trimestral con T-701) |
| T-509 | Avance, evidencias, envío y retiro | P0 | RF-45 | ✅ (ADR-035; incluye la apertura de evidencias con registro de acceso de RF-46; la verificación periódica de huellas `archivos.integridad` llega con T-703) |
| T-510 | Cierre en dos niveles | P0 | RF-47, CA-06.1 | ✅ (ADR-036; incluye «reabrir» de RF-51; el aviso en el trimestral de los cierres de la Jefatura llega con T-701) |
| T-511 | Reprogramación escalonada | P0 | RF-48, CA-07.* | ✅ (ADR-037; el aviso al órgano aprobador desde la 3.ª va en el trimestral, T-701) |
| T-512 | Verificación posterior y reincidencia | P1 | RF-49, CA-08.1 | ✅ (ADR-038; la bandeja del auditor muestra las verificaciones vencidas desde T-603 y el plazo de la alerta `verificacion_vencida` con T-602) |
| T-513 | Panel de detalle (drawer) con bitácora, accesos a evidencias y enlace a los papeles | P0 | RF-52 | ✅ (ADR-039; cierra el Hito 5) |

## Hito 6 · Notificaciones, bandeja y reportes

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-601 | Plantillas de correo (HTML accesible) y reglas de alerta: diario, escalamiento y resumen semanal | P0 | RF-70 | ✅ (ADR-040; el cambio de titular llega con T-307, el correo real sale con T-306; los acuses y las verificaciones vencidas ya aparecen en la bandeja (T-603), pero no hay recordatorio por correo) |
| T-602 | Notificaciones en la aplicación (campana) | P1 | RF-72 | ✅ (ADR-041; la bandeja «Por aprobar» de RF-72 es T-603; el plazo de `verificacion_vencida` queda para cuando exista esa alerta) |
| T-603 | Bandeja "Por aprobar" por rol (`GET /bandeja`) | P0 | RF-72, 02 §6 | ✅ (ADR-042; el informe trimestral y la revisión de accesos ya aparecen (T-606, T-607); faltan los papeles sin visto bueno) |
| T-604 | Dashboard gerencial | P0 | RF-80 | ✅ (ADR-043; gráficos propios en SVG, sin librería; la variación frente al periodo anterior de 06 §5 llegó con la fotografía mensual de indicadores, ADR-049; ver Q-12) |
| T-605 | Reporte por informe (Excel/PDF) | P1 | RF-81 | ✅ (ADR-047; conclusiones y recomendaciones por reglas explícitas, sin texto libre; el logo en el PDF llega con T-109) |
| T-606 | Informe trimestral: generación, envío y acta | P1 | RF-82, F-11 | ✅ (ADR-063; el borrador sale solo el primer día hábil tras el cierre; cifras congeladas; PDF; aviso por correo al órgano. Q-02 sigue abierta: hoy solo incluye los hallazgos de las auditorías de SIGAUD) |
| T-607 | Revisión trimestral de accesos | P1 | RF-101, F-12 | ✅ (ADR-063; la certifica la Jefatura (SoD-6) y los revocados se desactivan) |

## Hito 7 · Empaquetado y publicación

> **Orden decidido (4/12/2026):** fuera de los instaladores la plataforma está funcionalmente terminada. Los instaladores y lo que depende de ellos (T-702, T-705 y T-706, solo Windows, y el manual de instalación de T-708) se hacen **al final de todo**, después de los pendientes técnicos y de producto de abajo. **Fuera de alcance (ADR-077):** T-703 (paquete de Linux) y el resto de T-707. LDAP (T-205) vuelve al alcance con ADR-082; Entra ID (T-206) queda retirado.

| ID | Tarea | Prioridad | Cubre | Estado |
|---|---|---|---|---|
| T-701 | *Build* de producción y servicio estático de la interfaz desde la API. `npm run release -- --version x.y.z` compila, arma el paquete con las dependencias de producción, Node.js, migraciones e interfaz, lo prueba arrancando y genera `.tar.gz` y `.sha256` (ADR-066). **Fuera de alcance para esta versión (ADR-078):** rotación de registros y HTTPS directo. Armarlo en Linux queda fuera (T-703, ADR-077) | P0 | 03 | ✅ |
| T-702 | Instalador de Windows (Inno Setup + WinSW + Node portable + opción PostgreSQL). **Sin firma de código: fuera de alcance para esta versión (ADR-078).** **Herramientas descargadas** en `build/out/instalador-herramientas/` (ignorada por git): Node.js 22.23.5 portable (SHA-256 verificado contra la publicación oficial), Inno Setup 7.1.1 (firma válida de Jordan Russell) y WinSW 2.14.2 (sin firma Authenticode: es el binario oficial del proyecto WinSW). Pendiente de T-702: armar el instalador | P0 | RNF-01, 10 §3.2 | ⬜ |
| T-703 | Paquete de Linux (tar.gz + `install.sh` + systemd) | P0 | 10 §3.3 | ⛔ **Fuera de alcance (decisión de la persona responsable, ADR-077).** No se hace; el paquete de Linux no entra en la entrega |
| T-704 | Respaldos programados, restauración y verificación de huellas. **Hecho:** `pg_dump` diario con verificación, cifrado con frase, huella SHA-256, retención, API `/administracion/respaldos` y `npm run bd:restaurar`. Pantalla *Respaldos*, API (05 §4.10), 10 §6 y ADR-065 hechos. **Hecho también:** verificación semanal (`archivos.integridad`, domingo 03:00) de una muestra de hasta 50 evidencias del NAS; si una huella no coincide o el archivo no se puede leer, queda en la bitácora y avisa al Administrador. **Falta:** los accesos de restauración del instalador de Windows (T-702). La prueba automática de esa verificación está pendiente | P0 | RNF-04, 10 §6 | 🟡 |
| T-705 | Actualización con respaldo previo, modo actualización y vuelta atrás (solo Windows, ADR-077) | P0 | RNF-09, 10 §7 | ⬜ |
| T-706 | Pruebas de instalación en VM limpia de Windows Server 2022 (la de Ubuntu 24.04 queda fuera, ADR-077) | P0 | 09 §1 | ⬜ |
| T-707 | Pruebas de rendimiento (k6) y de seguridad (ZAP), y corrección de hallazgos | P0 | RNF-03, RNF-05 | 🟡 **Cerrada en lo hecho; el resto está fuera de alcance (ADR-077).** **Hecho (ADR-073):** prueba de rendimiento propia en Node (`npm run rendimiento`; con 10 000 hallazgos y 50 usuarios, API p95 259 ms y dashboard p95 1,5 s, 0 errores); suite dedicada de seguridad de 28 pruebas; auditoría de las dependencias que realmente se instalan en producción (en `npm run release`); firma de archivos en las subidas, rechazo del byte nulo y `Retry-After` en el 429. **Fuera de alcance (ADR-077):** OWASP ZAP (*baseline*), la lista de 100 000 contraseñas comprometidas y la migración a Prisma 7 (lo vulnerable no se instala en producción) |
| T-708 | Manuales: instalación (TI), Administrador, Auditoría y Auditado (con capturas). **Hecho:** el manual de usuario (`md/manual/`, 10 capítulos con capturas reales, guía por rol y versión HTML imprimible; `npm run manual:capturas` y `npm run manual`). **Falta:** el manual de instalación para TI con capturas del instalador (depende de T-702 y T-703) | P1 | — | 🟡 |

## Pendientes técnicos registrados

| Tema | Detalle | Se resuelve en |
|---|---|---|
| Vulnerabilidad en `prisma` 6 | `npm audit --omit=dev` marca `deepmerge-ts` < 8 (GHSA-ggr8-5vv4-36mx, consumo de pila al fusionar grafos recursivos) dentro de `@prisma/config`, la herramienta de línea de comandos. No se expone a datos del usuario. Prisma 6 fija la versión exacta, por lo que un `override` no funciona; la solución es migrar a Prisma 7 | Antes de publicar (T-107 y T-707) |
| Lista de contraseñas comprometidas | 08 §1 pide una lista local de 100 000 entradas. Hoy la política (`dominio/politica-contrasena.ts`) usa una lista corta de palabras comunes más reglas (secuencias, repeticiones, datos personales). Falta incorporar la lista completa con una licencia compatible | Endurecimiento de seguridad (T-707) |
| Escucha HTTPS directa | El servicio escucha en HTTP; 10 §3.1 prevé un certificado TLS. **Fuera de alcance para esta versión (ADR-078):** la aplicación es local, de Windows, y no se expone a internet | Fuera de alcance (ADR-078) |
| `.env` de desarrollo | `@prisma/client` carga `apps/api/.env` al importarse y esas variables ganan sobre `sigaud.configuracion.json`. Es cómodo en desarrollo y no afecta a producción (no hay `.env`), pero para probar el modo instalación en desarrollo hay que vaciar `SIGAUD_URL_BASE_DATOS=` en la línea de comandos | Documentado en 03 §9 |
| Logo en barra y reportes | Hecho en la barra lateral: la sesión trae `organizacion.tieneLogo` y la barra muestra el logo (`GET /configuracion/organizacion/logo`) en lugar de la letra. Limitación: al cambiar el logo, la barra se actualiza al recargar la página, porque la sesión no se vuelve a pedir. El PDF del reporte sigue pendiente (T-109) | Barra: hecho; PDF: T-109 |
| Aviso «listo para revisión» | Hecho: `POST /planes/:anio/listo` (F-01, paso 6) avisa a la Jefatura por correo y campana; solo en borrador y solo con `plan.editar_borrador` (prueba `listo-revision.prueba-integracion.ts`) | Hecho |
| Pestañas del PAAR | Resumen, Matriz de riesgos, Cronograma, Actividades, Recursos, Indicadores y Cambios: completas | — |
| Avisos de inicio | Pedir un cambio al PAAR avisa a la Jefatura y su resultado, al solicitante (T-601). El memorando de inicio de un trabajo para el área notificada queda **fuera de alcance para esta versión (ADR-078)** | Fuera de alcance (ADR-078) |
| Fechas de entrega de lo normativo | `normativas_a_tiempo` necesita la fecha en que se entregó cada actividad normativa al ente de control. **Fuera de alcance para esta versión (ADR-078)** | Fuera de alcance (ADR-078) |
| Contexto del plan | El contexto (pares etiqueta-valor) se muestra pero solo se edita por API; la pantalla edita objetivos y brechas | Sin tarea; se agrega a la pestaña «Resumen» cuando se pida |
| Buscador | La barra superior (06 §2) todavía no tiene el buscador; la campana ya está (T-602). **Pendiente de decisión:** qué busca (hallazgos, actividades, informes, personas) y con qué permisos por rol. Hoy no hay endpoint de búsqueda, y no se inventa la regla | Decisión del producto; luego T-304 |
| Contador de pendientes | Hecho: un contador por opción del menú (ADR-056) | — |
| Paquete de la interfaz | Resuelto: el paquete copia la interfaz en `apps/web/dist`, y el servicio la encuentra por esa ruta relativa a su código (o por `SIGAUD_DIRECTORIO_INTERFAZ`). La prueba de humo de `npm run release` comprueba que se localiza | Hecho (T-701) |
| Tamaño del paquete web | El *bundle* inicial pesa unos 540 kB (Zod, React Router, Radix y Lucide); se dividirá por rutas cuando haya módulos reales | T-701 |
| Rotación de archivos de registro | Pino escribe en la salida estándar. **Fuera de alcance para esta versión (ADR-078).** | Fuera de alcance (ADR-078) |
| Exportación a Excel y separador del CSV | Aplicado (ADR-075): CSV con punto y coma, estados con los nombres de la pantalla y fechas DD/MM/AAAA; el botón dice «Exportar a CSV». El `.xlsx` real queda **fuera de alcance para esta versión (ADR-078)** | Parcial (ADR-075); `.xlsx` fuera de alcance (ADR-078) |
| Bitácora del sistema para la Jefatura | Aplicado (ADR-075): solo la ve el Administrador (`bitacora_sistema.ver`). Queda pendiente un resumen de cambios para la Jefatura. **Pendiente de decisión:** qué debe mostrar ese resumen y con qué alcance | Parcial (ADR-075); decisión del producto |
| Detalle de hallazgo para el Consejo | Se mantiene la lectura sin acciones, como se recomendó (ADR-075). No hubo cambio de código | Resuelto (ADR-075) |
| Reprogramación fuera de plazo (C-01) | Diseño confirmado: las reprogramaciones no tienen tope de plazo; el control es el escalonamiento por número de reprogramaciones aprobadas, y el diálogo ya muestra quién aprobará. Un aviso por plazo exigiría una regla nueva | Resuelto: sin cambio de código (ADR-075) |
| Comprobaciones de `/salud` | Hecho: `nas` (configurado y con la carpeta accesible, sin revelar la ruta) y `correo` (último correo enviado). Prueba `salud-comprobaciones.prueba-integracion.ts` | Hecho |

## Preguntas abiertas

| ID | Pregunta | Afecta |
|---|---|---|
| Q-01 | ¿Se necesita una matriz de permisos editable por función, o basta con roles base + roles derivados? (decisión actual: roles derivados, ADR-012) | ✅ Resuelta en T-305 (ADR-061): solo roles derivados |
| Q-02 | ¿El informe trimestral debe incluir también los hallazgos de otras auditorías (externa o del ente de control)? | T-606 |
| Q-03 | ¿Se importarán los hallazgos históricos desde la matriz Excel actual? Si es así, hay que definir el mapeo de columnas | Nuevo T-514 |
| Q-04 | Licencia y modelo de distribución del producto (ADR-015) | Publicación |
| Q-05 | **Decisión provisional (11/11/2026):** el resultado es agregado y anónimo para todo el equipo de auditoría, Jefatura incluida (sin área ni persona; la bitácora no guarda calificaciones ni quién respondió). A confirmar con el usuario. Pregunta original: ¿las encuestas deben ser completamente anónimas también para la Jefatura? | T-505 |
| Q-06 | **Resuelta (10/11/2026):** el rol `it_auditor` se generaliza como `auditor`, el rol de todos los integrantes del equipo bajo la Jefatura (Auditor 1, Auditor 2, Auditor informático). La Jefatura (`jefatura_auditoria`) queda por encima. Consecuencias abiertas en Q-09. Pregunta original: | El Excel de ejemplo tiene un equipo de 4 personas: Jefe (JA), Auditor 1 (A1), Auditor 2 (A2) y Auditor informático (AI). Hoy solo hay dos roles que levantan hallazgos (`auditor` para INF y `jefatura_auditoria` para INT). ¿A1 y A2 necesitan un rol base nuevo (por ejemplo `internal_auditor`) que levante hallazgos INT y no los cierre (SoD-5)? | 02 §1–2, SoD-5, T-104 |
| Q-07 | **Resuelta (11/11/2026):** `devuelto` es un estado propio, con la observación visible; el diagrama de 02 §4.3 se ajustó. Pregunta original: el estado `devuelto` del informe (RF-31, 04) no coincidía con el diagrama de 02 §4.3, que devuelve el informe a Borrador | T-502 |
| Q-08 | **Resuelta (12/11/2026):** es aceptable. Si el dueño del hallazgo es la Jefatura, ella aprueba la 1.ª y la 2.ª reprogramación (SoD-5, igual que en el plan y el cierre); desde la 3.ª decide la Gerencia. Pregunta original: ¿la 2.ª debía pasar a la Gerencia? | T-511 |
| Q-09 | **Resuelta (10/11/2026):** el origen INF/INT es la clasificación del informe (Auditoría Informática o Auditoría Interna). Cualquier auditor puede crear informes de los dos. Consecuencias aplicadas (a confirmar en Q-10) | 02, RF-30, RF-47 |
| Q-10 | **Confirmada por el responsable del producto (10/11/2026).** Cuatro reglas derivadas de Q-09: (1) los auditores ven todo el contenido de auditoría y editan solo lo propio; (2) el flujo del informe depende del dueño: el de un Auditor pasa por revisión y lo emite la Jefatura, el de la Jefatura va directo a emisión; (3) el cierre de dos niveles aplica a todo hallazgo de riesgo alto, de cualquier origen, y los de riesgo medio o bajo los cierra el auditor dueño (antes, la Jefatura cerraba todos los INT); (4) si la Jefatura es dueña, el órgano aprobador toma conocimiento en el trimestral (SoD-5) | 02, T-104, T-502, T-510 |
| Q-11 | **Resuelta (10/11/2026):** Gerencia General y el órgano aprobador ven solo los PAAR aprobados y enviados, no los borradores. Aplicado en `AlcanceDatosServicio.filtroPlanes` | T-401 |
| Q-12 | **Aplicada el 16/11/2026, a confirmar:** «cumplimiento de fechas» (antes «recomendaciones en plazo») mide solo lo exigible: los hallazgos completados y los que, con el plan aprobado, ya pasaron su fecha compromiso vigente sin cerrarse; cumplen los completados a tiempo (`cerrado_el` ≤ fecha compromiso). Lo que corre dentro de plazo no cuenta como cumplido ni como incumplido (el 82 % anterior lo contaba como cumplido). El avance del PAAR se mide contra los trabajos cuyo último mes planificado ya llegó. La meta y el sentido salen de `definiciones_indicador`. La satisfacción se publica desde 3 respuestas. El margen del semáforo (amarillo a menos de 10 % de la meta) es un valor por defecto a confirmar | T-604, T-412 |
| Q-13 | **Aplicada el 16/11/2026, a confirmar:** el reporte de vencidos informa al órgano aprobador los hallazgos con 90 días o más de atraso (propuesta de la revisión). Hoy es un valor fijo en el código; si la cooperativa lo quiere configurable, hace falta una regla de alerta nueva | T-605 |
