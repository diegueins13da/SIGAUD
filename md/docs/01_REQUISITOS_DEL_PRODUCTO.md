# 01 · Requisitos del producto

## 1. Problema

Las unidades de auditoría de las cooperativas siguen sus hallazgos y su plan anual en hojas de Excel. Esto provoca varios problemas:

- **Sin alertas:** nadie avisa a los responsables cuando un compromiso está por vencer o vencido.
- **Sin trazabilidad:** no queda registro de quién cambió una fecha, un estado o una actividad del plan, ni por qué.
- **Evidencias dispersas:** se reciben por correo y en carpetas, sin control de versiones ni de integridad.
- **Reportes manuales:** cada informe para la Gerencia, el Consejo de Vigilancia o el ente de control se arma a mano.
- **Sin controles de aprobación:** el auditado no presenta un plan de acción formal y las reprogramaciones o riesgos asumidos no tienen nivel de aprobación.
- **Cambios sin control:** el plan anual se modifica sin aprobación formal.

## 2. Objetivo

Dar a la cooperativa un sistema web, **instalable en sus propios servidores**, que:

1. reemplace la matriz de Excel como fuente única del seguimiento de auditoría;
2. notifique por correo, de forma automática, a cada responsable y escale los incumplimientos;
3. deje trazabilidad completa e inmutable de cada decisión;
4. aplique los controles de aprobación y segregación de funciones de una auditoría profesional (Normas Globales de Auditoría Interna del IIA);
5. sea **parametrizable para cualquier cooperativa**, sin cambiar código.

### Indicadores de éxito

| Indicador | Meta a 12 meses de uso |
|---|---|
| Hallazgos gestionados fuera del sistema | 0 |
| Hallazgos sin plan de acción a 10 días de emitido el informe | < 5 % |
| Tiempo para preparar el informe trimestral al Consejo | < 15 minutos |
| Cambios al PAAR sin aprobación registrada | 0 |

## 3. Usuarios

| Rol (nombre configurable) | Quién es | Qué hace |
|---|---|---|
| **Auditor** | Integrante del equipo de auditoría bajo la Jefatura (por ejemplo, Auditor 1, Auditor 2 o Auditor informático) | Carga el PAAR y sus actividades, registra informes y hallazgos (de Auditoría Informática o de Auditoría Interna), aprueba planes de acción y valida evidencias de sus hallazgos, y solicita cambios al plan aprobado |
| **Auditoría Interna** (Jefatura) | Jefe o jefa de Auditoría Interna | Aprueba el PAAR (con acta), aprueba cambios al plan aprobado, revisa papeles de trabajo, emite informes, aprueba los cierres de riesgo alto, gestiona sus propios informes y hallazgos, envía el informe trimestral, certifica la revisión de accesos y administra la **configuración de auditoría** |
| **Auditado** | Titular de un cargo responsable | Responde los hallazgos de su cargo (plan de acción, discrepancia o riesgo asumido), registra el avance, sube evidencias, solicita reprogramaciones y responde encuestas |
| **Gerencia General** | Gerente | Consulta, aprueba riesgos asumidos y reprogramaciones de tercer nivel, y confirma la recepción de informes |
| **Consejo de Vigilancia** (órgano aprobador) | Consejo o comité | Consulta, toma conocimiento de riesgos asumidos e informes trimestrales con su número de acta, y confirma la recepción de informes |
| **Administrador** | TI de la cooperativa | Usuarios, cargos y titulares, correo saliente, almacenamiento (NAS/SharePoint), autenticación, reglas de alerta y bitácora del sistema. No ve contenido de auditoría |
| **Roles adicionales** | Por ejemplo, Comité de Auditoría o auditor externo | Se crean con nombre propio y heredan los permisos de un rol base |

## 4. Alcance

### Incluido (versión 1.0)

- PAAR: matriz de riesgos, actividades, cronograma, recursos, indicadores, aprobación, cambios y su historial.
- Informes, papeles de trabajo, reunión de cierre, emisión, distribución y encuesta.
- Hallazgos con su ciclo completo, evidencias, reprogramaciones, riesgos asumidos y verificación posterior.
- Cargos, titulares, cambio de titular con traspaso y suplencias.
- Notificaciones por correo y en la aplicación, con escalamiento.
- Dashboard, reportes, exportaciones a Excel y PDF, e informe trimestral.
- Pendientes por rol, dentro de cada pantalla (PAAR, Informes y Hallazgos) y con un contador en el menú.
- Configuración de auditoría y administración del sistema.
- Instalador web, actualizaciones y respaldos.

### Fuera de alcance (versión 1.0)

- Multi-inquilino (varias cooperativas en una misma instalación).
- Aplicación móvil nativa (la web es *responsive*).
- Firma electrónica de informes (se adjunta el PDF firmado).
- Gestión de riesgos empresariales (ERM) o cumplimiento normativo en general: el sistema es de **seguimiento de auditoría**, no de *compliance*.
- Edición de documentos en línea (el sistema guarda y enlaza archivos).

## 5. Módulos y requisitos funcionales

Los códigos RF-xx se usan en tareas, *commits* y pruebas.

### M1 · Autenticación y sesión

| Código | Requisito |
|---|---|
| RF-01 | Ingreso con usuario y contraseña locales, con doble factor TOTP obligatorio u opcional según configuración. |
| RF-02 | Ingreso con Active Directory (LDAP/LDAPS) cuando el Administrador lo habilita, y sincronización de sus personas: cada cierto tiempo y a pedido («Sincronizar desde AD»). Las cuentas nuevas entran como Auditado; la persona que el directorio deshabilita queda inactiva en SIGAUD y, si tenía hallazgos a su cargo, se avisa para cambiar el responsable (ADR-082, F-15). |
| RF-03 | ~~Ingreso con Microsoft Entra ID~~ **Retirado** (ADR-082): no se implementa en esta versión. |
| RF-04 | Bloqueo temporal tras 5 intentos fallidos, cierre de sesión por inactividad (configurable, 30 min por defecto) y recuperación de contraseña por correo (solo cuentas locales). |

### M2 · PAAR

**Enfoque híbrido PAA + PAAR (ADR-028).** El plan anual combina dos lógicas que la cooperativa necesita a la vez:

- el **PAA** (Plan de Auditoría Anual tradicional): el cronograma institucional con todos los trabajos del año, sus horas por persona y su alcance, incluidos los que responden a la **norma** (periodicidad del ente de control), a la **operación continua** y a **solicitudes específicas de la alta dirección**;
- el **PAAR** (Plan Anual de Auditoría Basado en Riesgos): la priorización estratégica a partir de la matriz de riesgos. Las unidades con mayor impacto y probabilidad **deben programarse primero**.

En SIGAUD es un solo documento, el "PAAR": la matriz de riesgos decide **qué es obligatorio y en qué orden**, y los demás tipos de trabajo (normativo, continuo, solicitud de la dirección) completan el cronograma y la carga de horas. Las reglas que lo hacen cumplir son RF-24 a RF-26.

| Código | Requisito |
|---|---|
| RF-10 | Crear un plan anual con el botón **"Nuevo plan"** de tres formas: en blanco (conserva la matriz de riesgos del último plan), importando un Excel o copiando un plan anterior. Nace en **Borrador**. |
| RF-11 | Matriz de riesgos: unidades auditables con código, nombre, dueño, normativa, impacto, probabilidad, última auditoría y justificación. Se calcula I × P, el nivel según los umbrales configurados y el mapa de calor. |
| RF-12 | Actividades: código de unidad (o actividad sin unidad), nombre, objetivo, tipo (**basada en riesgo**, **normativa**, **continua** o **solicitud de la dirección**), meses de ejecución y horas por cada integrante del equipo de auditoría. La solicitud de la dirección registra además quién la pidió (obligatorio) y la fecha de la solicitud, y no necesita estar en la matriz de riesgos. |
| RF-13 | En borrador, las actividades se crean, editan, mueven en el cronograma (clic en el mes) y eliminan libremente. |
| RF-14 | Importar actividades y matriz desde Excel (.xlsx) o CSV. Se detectan las tablas por encabezado ("Código", "Unidad auditable", "Trabajo", "Actividad", "Periodo", una columna de horas por integrante, y meses Ene–Dic del cronograma). Antes de guardar se muestra una vista previa con advertencias, y se puede elegir entre agregar las actividades u omitir las repetidas. Se ofrece una plantilla descargable. |
| RF-15 | Agregar actividades desde el **catálogo de actividades normativas** configurado. Las que ya están en el plan se marcan. |
| RF-16 | Recursos: supuestos de capacidad del plan (personas, días laborables, horas por día, capacitación, % de administración y % de reserva), con el cálculo de horas disponibles, el uso por destino y la carga por persona con su diferencia frente a la capacidad. |
| RF-17 | **Aprobación:** Auditoría Interna pulsa "Aprobar plan anual" e ingresa el número de acta del órgano aprobador. El plan pasa a **Aprobado** y queda bloqueado. Después se registra el envío al ente de control con su fecha. La aprobación se puede anular (vuelve a borrador), con registro en el historial. |
| RF-18 | **Cambios al plan aprobado:** agregar, modificar, reprogramar o cancelar una actividad genera una **solicitud pendiente** con motivo obligatorio. Se ve en el cronograma con estilo "pendiente" y la aprueba o rechaza Auditoría Interna. Si la Jefatura hace el cambio, queda aprobado en el mismo acto con su motivo. Las actividades aprobadas no se eliminan: se cancelan. |
| RF-19 | **Historial de cambios** del PAAR, inmutable y exportable: fecha y hora, responsable, rol, cambio, antes → después y motivo. Se genera automáticamente para actividades, cronograma, horas, estados, matriz y supuestos. |
| RF-20 | Ejecución de actividades: inicio formal (programa de auditoría, notificación al área y declaración de independencia), aprobación del programa por la Jefatura cuando lo inicia el Auditor, cierre con horas reales e informe vinculado, recordatorios, revertir inicio y reabrir. |
| RF-21 | Indicadores del PAAR: los automáticos (cumplimiento, cobertura del nivel de riesgo más alto, actividades normativas a tiempo, informes en ≤ 30 días, recomendaciones en plazo y desviación de horas) y los manuales que defina la cooperativa, con su meta y su estado. |
| RF-22 | Exportar el PAAR a Excel y generar el resumen ejecutivo en PDF para el órgano aprobador. |
| RF-23 | Eliminar un plan en borrador con confirmación (Auditor o Auditoría Interna). |
| RF-24 | **Programación obligatoria por riesgo.** Los `N` niveles de riesgo más altos (parámetro `niveles_cobertura_obligatoria`, por defecto 2: por ejemplo Alto y Crítico) son de programación obligatoria: toda unidad de la matriz que caiga en ellos debe tener al menos una actividad en el plan, de cualquier tipo. |
| RF-25 | **Advertir y exigir justificación.** Al aprobar, el sistema lista las unidades obligatorias que no tienen actividad. El plan no se puede aprobar mientras alguna no tenga una **justificación escrita** (campo propio `justificacion_sin_trabajo` de la unidad, distinto de `justificacion`, que sustenta la calificación del riesgo); con ella se aprueba, y la justificación queda en el historial. |
| RF-26 | **Orden sugerido por puntaje.** El cronograma muestra el ranking de las unidades de mayor a menor puntaje (impacto × probabilidad) con el mes en que empieza su primer trabajo, y advierte cuando un trabajo basado en riesgo de menor puntaje empieza antes que uno de mayor puntaje. Es una advertencia: no impide guardar ni aprobar. |

### M3 · Informes y papeles de trabajo

| Código | Requisito |
|---|---|
| RF-30 | Registrar un informe con su **origen** (Auditoría Informática, INF, o Auditoría Interna, INT; cualquier auditor puede crear los dos), código (formato configurable `{n}`/`{aaaa}` según el origen), asunto y actividad del PAAR vinculada. Quien lo crea es su dueño. Se crea su carpeta en el NAS: `\\<NAS>\<raíz>\<año>\<código>\01_Informe firmado`, `02_Papeles de trabajo` y `03_Evidencias\<ID hallazgo>`. |
| RF-31 | Estados del informe: Borrador → En revisión → (Devuelto) → Emitido. Los informes de la Jefatura van de Borrador a Emitido, porque no tienen un revisor superior (SoD-5). |
| RF-32 | Papeles de trabajo: subir archivos al NAS o registrar enlaces de SharePoint. La Jefatura da el **visto bueno** a cada uno. Un papel revisado no se puede quitar. |
| RF-33 | Reunión de cierre: fecha, número de acta, asistentes y si el área entregó respuesta escrita dentro del plazo. |
| RF-34 | **Emisión controlada:** solo se emite si todos los papeles tienen visto bueno y está registrada la reunión de cierre. El sistema indica qué falta. |
| RF-35 | Al emitir: se notifica a los responsables de cada hallazgo, se distribuye a Gerencia y al órgano aprobador con **acuse de recibo**, y se envía la **encuesta de satisfacción** al área auditada. |
| RF-36 | Retirar un envío a revisión y revertir una emisión, esta última solo si ningún responsable registró plan ni avance. Ambas acciones con registro en la bitácora. |
| RF-37 | Panel **"Control del informe"** con los requisitos, la distribución y los resultados de la encuesta. |

### M4 · Hallazgos

| Código | Requisito |
|---|---|
| RF-40 | Cargar un hallazgo: informe, título, descripción (condición), criterio, causa raíz, recomendación, nivel de riesgo, cargo responsable y entregable esperado. Lo carga el auditor dueño del informe. |
| RF-41 | **Respuesta de la administración:** el titular del cargo elige entre (a) aceptar con un plan de acción (acción, quién la ejecuta y fecha propuesta), (b) discrepar con su argumento o (c) proponer asumir el riesgo con su justificación. |
| RF-42 | **Plazo máximo por nivel de riesgo** (configurable; por defecto 90, 180 y 365 días). Una fecha posterior requiere además la aprobación de la Jefatura. |
| RF-43 | El auditor que levantó el hallazgo aprueba o devuelve el plan (con observación). Ante una discrepancia, mantiene el hallazgo (el área debe presentar un plan) o acepta el descargo (el hallazgo se cierra como **Desestimado**). |
| RF-44 | **Riesgo asumido:** lo aprueba la Gerencia General y el órgano aprobador toma conocimiento con su número de acta. El hallazgo se cierra como **Riesgo asumido**, distinto de "Completado". |
| RF-45 | Seguimiento: el responsable registra el % de avance y sube **varias evidencias** (archivos al NAS o enlaces de SharePoint) para un único entregable esperado. Luego las envía a revisión y puede retirar el envío mientras el auditor no lo revise. |
| RF-46 | **Integridad de evidencias:** cada archivo guarda su huella SHA-256, quién lo subió y cuándo. Si se sube un archivo con el mismo nombre, se guarda como nueva versión sin borrar la anterior. Cada apertura de una evidencia queda registrada. |
| RF-47 | **Cierre en dos niveles:** el auditor valida las evidencias. Si el hallazgo es de riesgo alto, la Jefatura aprueba el cierre. Si el dueño del hallazgo es la propia Jefatura, ella lo valida y lo cierra, y el órgano aprobador toma conocimiento (SoD-5). |
| RF-48 | **Reprogramación escalonada:** la 1.ª la aprueba el auditor, la 2.ª la Jefatura y desde la 3.ª la Gerencia General, informando al órgano aprobador. Siempre con justificación y conservando la fecha original. |
| RF-49 | **Verificación posterior:** los hallazgos de riesgo alto cerrados se verifican a los 180 días (configurable). El resultado es "Implementación confirmada" o "Reincidente"; en este último caso se crea un nuevo hallazgo vinculado al original. |
| RF-50 | Estados y alertas: Sin plan, Plan por aprobar, En plazo, Por vencer (≤ 15 días, configurable), Vencido, Completado, Riesgo asumido y Desestimado. |
| RF-51 | Editar y eliminar un hallazgo: el auditor dueño puede hacerlo antes de la emisión, o después si el responsable no registró nada (se avisa al responsable). Reabrir un hallazgo cerrado por error. |
| RF-52 | Panel de detalle con un botón para abrir la carpeta de papeles de trabajo del informe y la bitácora completa del hallazgo. |
| RF-53 | Filtros por estado, origen (Informática / Interna), informe, cargo y riesgo. Exportación a Excel. |

### M5 · Cargos, titulares y suplencias

| Código | Requisito |
|---|---|
| RF-60 | Los hallazgos se asignan a un **cargo**, no a una persona. Cada cargo tiene un titular con correo y un jefe. Al elegir al responsable, el puesto, el nombre del área (su departamento en el directorio) y el correo del área se toman de su cuenta. Un área que viene del AD mantiene esos datos bloqueados; un área nueva (fuera del AD) se escribe a mano, y su nombre es obligatorio (ADR-087, ADR-089). |
| RF-61 | **Cambio de responsable (ADR-090 y ADR-096):** el Administrador o la Jefatura lo hace desde una sola ventana «Responsable», desde la fila del área o de la persona; al registrar la nueva persona, los hallazgos **abiertos** del área pasan a ella y se le envía un aviso por correo con el detalle, sin pedirle aceptación. Los hallazgos **cerrados** se quedan con el responsable que los tenía. El auditor recibe copia y queda constancia en cada hallazgo reasignado. |
| RF-62 | **Suplencias (ADR-096):** un suplente por periodo (desde–hasta), designado en la misma ventana «Responsable» por el Administrador o la Jefatura. Recibe las alertas del cargo con copia al titular, y al vencer el periodo el responsable principal no cambia. |
| RF-63 | Un cargo con hallazgos no se elimina; se edita o se cambia su titular. Las áreas pueden apagarse para hallazgos (`usa_para_hallazgos`): una área apagada no recibe hallazgos nuevos ni reasignados, y los existentes no cambian. Cada departamento del AD crea un área sin titular y apagada; si varias personas comparten departamento, el titular queda «Por definir» hasta asignarlo a mano (ADR-086). |
| RF-64 | **Áreas sugeridas:** al crear un cargo se ofrece un catálogo de las áreas habituales de una cooperativa (con el puesto que las encabeza y qué cubren). Las que ya tienen cargo no se repiten y siempre se puede escribir un área propia. Cada área tiene **un solo titular**: no se crean dos áreas con el mismo nombre (aunque cambien mayúsculas, tildes o espacios) y el catálogo no ofrece un área que otro cargo ya cubre por su nombre o por su puesto. |
| RF-65 | **Titular desde las cuentas:** el responsable y el suplente se eligen de las cuentas activas con correo, de cualquier rol (ADR-099), para que la persona vea los hallazgos de su área al ingresar; quien no tiene cuenta se escribe a mano. Al crear una persona puede quedar como responsable de un área que aún no tiene responsable: el rol Auditado lo da esa área (ADR-099). |
| RF-66 | **Personas, con las áreas en una ventana (ADR-095):** la pantalla es solo «Personas», sin pestañas. Las áreas se administran en la ventana «Áreas» del botón de la barra: solo el Administrador las crea o renombra, y un área es solo su nombre; dos áreas no pueden llamarse igual (sin tildes ni mayúsculas). El responsable se asigna desde la fila de la persona con «Asignar área», y un área tiene como máximo un responsable. Renombrar un área cambia su nombre en toda la plataforma, también en los avisos pendientes. |
| RF-67 | **Baja de un titular:** no se desactiva ni se elimina a quien es titular de un área con hallazgos abiertos sin elegir antes quién la reemplaza; el cambio de responsable, el aviso y la baja ocurren en una sola operación. Un área sin hallazgos abiertos puede quedar sin titular. Las suplencias de la persona se terminan. |
| RF-68 | **Las áreas solo relacionan:** el titular, el suplente y el jefe de un área se eligen de las cuentas y nunca se escriben a mano; el nombre y el correo se piden una sola vez, en «Personas», y se mantienen al día en las áreas. |
| RF-69 | **El área se carga desde Personas:** al crear o editar a una persona se elige su área entre las que existen sin titular y las del catálogo que aún no son un cargo (se crean al guardar). Si todavía no se eligió rol, al elegir el área el rol pasa a Auditado; con otro rol, el área se descarta. |

### M6 · Notificaciones

| Código | Requisito |
|---|---|
| RF-70 | Reglas de alerta configurables: informe emitido (presentar plan de acción), sin plan a los N días, por vencer a los N días, vencido, vencido más de N días (escala a Gerencia y Auditoría Interna), cambio de titular, solicitudes de aprobación y resumen semanal. |
| RF-71 | Los correos salen por el SMTP de la cooperativa a través de una bandeja de salida con reintentos, y queda registro de cada envío. |
| RF-72 | Notificaciones dentro de la aplicación (campana) y **pendientes por rol** en la pantalla de lo que se decide (PAAR, Informes y Hallazgos, sin una pantalla aparte), con todo lo que espera la decisión del usuario y un contador por opción del menú (ADR-056). |

### M7 · Dashboard y reportes

| Código | Requisito |
|---|---|
| RF-80 | Dashboard gerencial con: hallazgos abiertos por estado, por cargo y por riesgo; vencidos y antigüedad; cumplimiento del PAAR; recomendaciones en plazo; riesgos asumidos y satisfacción del auditado. |
| RF-81 | Reportes por informe, exportables a Excel y PDF. |
| RF-82 | **Informe trimestral de seguimiento** para el órgano aprobador: el sistema lo genera al cierre del trimestre, la Jefatura lo revisa y envía, y el órgano registra el acta en que lo conoció. |

### M8 · Configuración de auditoría (rol Auditoría Interna)

| Código | Requisito |
|---|---|
| RF-90 | **Cooperativa:** nombre, nombre corto, RUC, ciudad, segmento, ente de control (sigla y nombre), logo y cifras de referencia (activos, cartera, morosidad, socios y agencias). |
| RF-91 | **Equipo de auditoría:** integrantes con código (encabezado de la columna de horas), nombre, cargo y especialidad. No se puede quitar a alguien con horas asignadas. |
| RF-92 | **Metodología de riesgo:** tamaño de la escala (3×3, 4×4 o 5×5), nombre y criterio de cada nivel de impacto y de probabilidad, y niveles de riesgo (nombre, umbral "desde", color y frecuencia de auditoría), con vista previa del mapa de calor y validaciones. |
| RF-93 | **Catálogo de actividades normativas:** nombre, periodicidad, horas sugeridas y responsable. |
| RF-94 | **Indicadores:** activar o desactivar los automáticos, cambiar su nombre, criterio y meta, y crear indicadores manuales. |
| RF-95 | **Aprobación y plazos:** órgano aprobador, cargos que firman, fecha límite de envío al ente de control (dd/mm del año anterior), plazos máximos por riesgo, días de verificación posterior y formatos de código de los informes. |
| RF-96 | **Roles:** renombrar los roles y su descripción, y crear roles adicionales a partir de los permisos de un rol base. |
| RF-97 | Todo cambio de configuración queda en la bitácora con el valor anterior y el nuevo. |

### M9 · Administración del sistema (rol Administrador)

| Código | Requisito |
|---|---|
| RF-100 | Usuarios: crear, editar, activar o desactivar (los que tienen historial no se borran), asignar un solo rol por persona (segregación) y definir el doble factor. Toda persona pertenece a un área (área de pertenencia, obligatoria) y tiene el rol Usuario por defecto; el rol Auditado lo da el área que responde (ADR-099). Excepción (ADR-085): la Jefatura de Auditoría puede ser también auditora, solo una persona a la vez. |
| RF-101 | Revisión trimestral de accesos certificada por la Jefatura de Auditoría Interna. Los accesos revocados se desactivan. |
| RF-102 | Correo saliente (SMTP: servidor, puerto, TLS, usuario y remitente) con prueba de envío. |
| RF-103 | Almacenamiento: ruta raíz del NAS (UNC), credenciales de la cuenta de servicio, prueba de escritura y dominio permitido para los enlaces de SharePoint. |
| RF-104 | Autenticación: habilitar y configurar LDAP/AD (filtro de personas e intervalo de sincronización). Microsoft Entra ID retirado (ADR-082). |
| RF-105 | Bitácora del sistema con filtros y exportación. |

## 6. Requisitos no funcionales

| Código | Requisito |
|---|---|
| RNF-01 | **Instalación** en menos de 30 minutos por personal de TI sin conocimientos de Docker ni de Node.js: instalador de Windows o tar.gz de Linux, ambos con Node.js incluido, y asistente web. |
| RNF-02 | **Base de datos:** PostgreSQL 15+ existente o instalado por el instalador de Windows. |
| RNF-03 | **Rendimiento:** respuesta de la API p95 < 500 ms con 10 000 hallazgos y 50 usuarios concurrentes; dashboard < 2 s. |
| RNF-04 | **Disponibilidad:** el servicio se reinicia solo ante fallas. Respaldos diarios automáticos (ver `10_DESPLIEGUE.md`). |
| RNF-05 | **Seguridad:** HTTPS obligatorio, OWASP ASVS nivel 2 y bitácora inmutable (ver `08_SEGURIDAD.md`). |
| RNF-06 | **Protección de datos:** cumplimiento de la Ley Orgánica de Protección de Datos Personales del Ecuador; datos alojados en la infraestructura de la cooperativa. |
| RNF-07 | **Usabilidad:** interfaz en español, *responsive* (desde 360 px) y accesibilidad WCAG 2.2 AA. |
| RNF-08 | **Mantenibilidad:** cobertura de pruebas ≥ 80 % en el dominio y en los casos de uso; versionado semántico. |
| RNF-09 | **Actualizaciones** sin pérdida de datos: el instalador detecta la versión, respalda la base y aplica las migraciones. |
| RNF-10 | **Retención:** bitácora y evidencias conservadas al menos 10 años (configurable); purga solo con autorización. |
| RNF-11 | **Portabilidad de datos:** exportación completa a Excel/CSV de hallazgos, informes, PAAR e historial. |

## 7. Supuestos y dependencias

- La cooperativa tiene un servidor de correo SMTP y un NAS o carpeta compartida accesibles desde el servidor de SIGAUD.
- SharePoint se usa solo como **enlace**: el sistema no lee su contenido ni se integra por API en la versión 1.0.
- La aprobación del PAAR ocurre en la sesión del órgano aprobador. El sistema **registra** el número de acta; no reemplaza la sesión.
