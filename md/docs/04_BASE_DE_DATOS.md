# 04 · Base de datos

Los nombres de las tablas y de las columnas siguen `13_VOCABULARIO.md`. El esquema vigente está en `apps/api/src/prisma/schema.prisma`; este documento lo explica y registra las reglas que Prisma no expresa.

## 1. Convenciones

- Motor: **PostgreSQL 15+**. Esquema único `public`. Las migraciones se gestionan con Prisma (`apps/api/src/prisma/migraciones`).
- Tablas y columnas en español, `snake_case`, sin tildes; las tablas, en plural (la única fila de configuración se llama en singular: `organizacion`).
- Columnas comunes:
  - `id`: `uuid`, por defecto `gen_random_uuid()`.
  - `creado_en`, `actualizado_en`: `timestamptz`.
  - `creado_por`, `actualizado_por` y las demás columnas de "quién lo hizo" (`aprobado_por`, `subido_por`, `solicitado_por`, `decidido_por`…): `uuid` del usuario. **No llevan clave foránea**: los usuarios con historial nunca se borran y las tablas de historial son de solo inserción; el servicio valida el valor.
  - `eliminado_en`: `timestamptz`, solo en entidades de negocio con borrado lógico.
  - `version`: `int`, para el control de concurrencia optimista en las entidades editables.
- Los enums se guardan como `text` con `CHECK`, para facilitar las migraciones. Sus valores se definen en `packages/shared/src/enumeraciones.ts` y se listan en `13_VOCABULARIO.md` §3. Una prueba de integración verifica que ambos coincidan.
- Los `CHECK`, índices parciales, triggers y la cadena de hashes están en la migración `…_restricciones_y_triggers` (SQL manual). Prisma no los expresa, pero `prisma migrate diff` no los reporta como diferencia.
- Los textos comparables sin distinguir mayúsculas (`usuarios.nombre_usuario`) usan `text` con un índice único sobre `lower(...)` en lugar de `citext`, porque Prisma no tipa `citext`. La aplicación guarda el usuario en minúsculas.
- Fechas de negocio sin hora (fecha compromiso, acta) como `date`. Los eventos, como `timestamptz` (UTC); la zona horaria de presentación se configura.
- Las horas son `integer` (horas enteras). Los porcentajes son `smallint` de 0 a 100.
- **Tablas de solo inserción** (`bitacora`, `historial_cambios_plan`, `eventos_hallazgo`, `accesos_evidencia`, `instantaneas_indicador`): un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE` (ver §6).

## 2. Diagrama de relaciones (resumen)

```
organizacion (1 fila)      configuracion_auditoria (1 fila) ── niveles_riesgo, puntos_escala_riesgo
usuarios ─┬─ roles_usuario ─ roles (clave_rol_base)    integrantes_equipo_auditoria ─ usuarios?
          └─ secretos_doble_factor, sesiones

cargos ─ titulares_cargo (historial) ─ suplencias

planes_auditoria ─┬─ unidades_auditables
                  ├─ actividades_plan ─┬─ horas_actividad ─ integrantes_equipo_auditoria
                  │                    └─ inicios_actividad
                  ├─ capacidad_plan (1:1)  ├─ horas_adicionales_plan ─ integrantes_equipo_auditoria
                  ├─ solicitudes_cambio_plan
                  ├─ historial_cambios_plan (solo inserción)
                  └─ valores_indicador_plan

informes_auditoria ─┬─ papeles_trabajo
 (actividad_id?)    ├─ reuniones_cierre (1:1)
                    ├─ distribuciones_informe
                    └─ encuestas
                      │
hallazgos ─┬─ entregables_hallazgo ─ evidencias ─ accesos_evidencia
 (cargo_id)├─ planes_accion
           ├─ riesgos_asumidos
           ├─ reprogramaciones
           ├─ verificaciones_posteriores
           ├─ eventos_hallazgo (solo inserción)
           └─ reincidencia_de_id → hallazgos

actividades_normativas · definiciones_indicador · reglas_alerta
informes_trimestrales · revisiones_acceso ─ detalles_revision_acceso
notificaciones · mensajes_salida · bitacora · configuracion_sistema · importaciones · archivos
```

## 3. Tablas

### 3.1 Configuración

**`organizacion`** (una sola fila, `id = 1`)

| Columna | Tipo | Notas |
|---|---|---|
| nombre | text NOT NULL | Nombre legal |
| nombre_corto | text | |
| ruc | varchar(13) | |
| ciudad | text | |
| segmento | text | "1"…"5" o el valor que use el ente de control |
| sigla_ente_control | text NOT NULL | Ej.: SEPS |
| nombre_ente_control | text | |
| archivo_logo_id | uuid → archivos | |
| referencia_activos, referencia_cartera, referencia_morosidad, referencia_socios, referencia_agencias | text | Cifras de referencia (texto libre) |

**`configuracion_auditoria`** (una sola fila)

| Columna | Tipo | Notas |
|---|---|---|
| tamano_escala | smallint CHECK (3..5) | Tamaño de la escala de riesgo |
| organo_aprobador | text NOT NULL | Ej.: Consejo de Vigilancia |
| firma_elabora, firma_aprueba | text | Cargos que firman |
| fecha_limite_envio | char(5) | `dd/mm` del año anterior al plan |
| plazo_dias_alto / _medio / _bajo | smallint | Plazos máximos (90 / 180 / 365) |
| dias_por_vencer | smallint | Días para "Por vencer" (15) |
| dias_verificacion_posterior | smallint | Días para la verificación posterior (180) |
| patron_codigo_informe_inf, patron_codigo_informe_int | text | Patrones con `{n}` y `{aaaa}` |

**`doble_rol_jefatura`** (como mucho una fila, ADR-085)

| Columna | Tipo | Notas |
|---|---|---|
| id | boolean PK, CHECK (id) | Solo admite `true`: una sola fila en toda la base |
| usuario_id | uuid UNIQUE, FK `usuarios` | La persona que además es auditora |
| creado_por, creado_en | uuid, timestamptz | Quién lo asignó y cuándo |
| niveles_cobertura_obligatoria | smallint CHECK (1..25) | Cuántos de los niveles de riesgo más altos obligan a programar sus unidades (2). ADR-028 |
| anios_retencion | smallint | 10 |

**`puntos_escala_riesgo`**: `(eje: impacto|probabilidad, valor smallint, nombre text, criterio text)`. Clave primaria `(eje, valor)`. El valor está entre 1 y `tamano_escala`.

**`niveles_riesgo`**: `nombre text`, `desde_puntaje smallint`, `color text CHECK IN (verde, amarillo, naranja, rojo, morado, azul)`, `frecuencia_auditoria text`, `orden smallint`. Clave única `desde_puntaje`. Debe haber al menos 2 niveles y el primero empieza en 1. Se valida en el servicio.

**`integrantes_equipo_auditoria`**: `codigo varchar(10) UNIQUE` (encabezado de la columna de horas; lo asigna el servidor: `A1`, `A2`…, y `AI` para la Jefatura), `nombre`, `puesto`, `especialidad`, `usuario_id uuid NULL → usuarios`, `activo bool`. No se elimina si tiene horas asignadas (`ON DELETE RESTRICT` desde `horas_actividad`).

**`actividades_normativas`**: `nombre`, `periodicidad text` (texto que entiende el analizador de meses), `horas_sugeridas int`, `integrante_responsable_id → integrantes_equipo_auditoria`, `activa`.

**`definiciones_indicador`**: `clave text UNIQUE` (`cumplimiento`, `cobertura`, `normativas_a_tiempo`, `informes_30_dias`, `recomendaciones_en_plazo`, `desviacion_horas` o `personalizado_<n>`), `nombre`, `criterio` (texto del criterio), `operador CHECK IN ('>=','<=')`, `meta smallint`, `tipo CHECK IN (automatico, manual)`, `activo`.

**`reglas_alerta`**: `clave text PK` (`informe_emitido`, `sin_plan_despues_de`, `por_vencer`, `vencido`, `escalamiento_vencido`, `cambio_titular`, `solicitud_aprobacion`, `resumen_semanal`), `habilitada`, `dias smallint NULL`, `roles_copia text[]`, `asunto_plantilla`, `cuerpo_plantilla`.

**`configuracion_sistema`**: `clave text PK`, `valor jsonb`, `cifrado bool`. Claves:
- `smtp`: servidor, puerto, TLS, usuario, contraseña cifrada, remitente;
- `almacenamiento`: raíz del NAS, cuenta, contraseña cifrada, dominios de SharePoint, tamaño máximo, extensiones;
- `autenticacion`: `cuentasLocales`, `ldap.habilitado`, `entra.habilitado`, `politicaDobleFactor` (`todos`, `roles_auditoria_y_administrador` por defecto u `opcional`) e `inactividadMinutos` (30 por defecto). El esquema está en `packages/shared/src/esquemas/autenticacion.ts`; lo que falte toma su valor por defecto;
- `respaldos`: hora, carpeta, retención;
- `zona_horaria`.

### 3.2 Usuarios y acceso

**`usuarios`**

| Columna | Tipo | Notas |
|---|---|---|
| nombre_usuario | text UNIQUE | Además, índice único sobre `lower(nombre_usuario)` |
| nombre_completo | text NOT NULL | Único entre los usuarios activos, sin distinguir mayúsculas (SoD-1): índice parcial `lower(nombre_completo) WHERE activo` |
| correo | text | |
| origen_autenticacion | text CHECK IN (local, ldap) | `ldap` = cuenta del directorio activo, la mantiene la sincronización (ADR-082). Sin Microsoft Entra ID (retirado, ADR-082) |
| id_externo | text | DN de la persona en el directorio activo (cuentas `ldap`) |
| atributos_directorio | jsonb NULL | Datos de la persona: en cuentas `ldap`, lo que trajo el directorio (`{cargo, departamento, telefono, oficina}`), reemplazado en cada sincronización. En cuentas `local`, `{cargo, telefono, oficina}`, obligatorios al crear y editar (ADR-098) |
| area_pertenencia_id | uuid NULL, FK a `cargos` `ON DELETE SET NULL` | Área a la que pertenece la persona (ADR-099). Obligatoria al crear y al activar; no define permisos. En cuentas `ldap`, sale del departamento del directorio |
| sincronizado_en | timestamptz NULL | Última vez que el directorio confirmó la cuenta (o la dio de baja). Sirve para saber si toca sincronizar de nuevo |
| hash_contrasena | text NULL | argon2id, solo cuentas locales |
| requiere_doble_factor | bool | |
| activo | bool | Con historial no se borra; se desactiva |
| intentos_fallidos, ultimo_intento_fallido_en, bloqueado_hasta, ultimo_ingreso_en | | Bloqueo: 5 fallos dentro de 15 minutos bloquean 15 minutos; los intentos viejos no se acumulan |

**`roles`**:
- `clave text UNIQUE`: las siete claves base (ADR-099 agrega `usuario`) o `personalizado_<n>`;
- `nombre text`, `descripcion text`: configurables;
- `clave_rol_base text NULL`: obligatoria en los roles personalizados; referencia a una clave base.

Los permisos se derivan del rol base y están en código (`packages/shared/src/permisos.ts`), versionados con la matriz de `02_FLUJOS_DE_USUARIO.md`.

**`roles_usuario`**: `usuario_id` (clave primaria, por eso un usuario tiene un solo rol), `rol_id → roles`.

**`secretos_doble_factor`**: `usuario_id PK`, `secreto_cifrado bytea` (AES-256-GCM, ligado al contexto `totp:<usuario>`), `codigos_recuperacion_hash text[]` (SHA-256 de cada código; se consume al usarlo), `confirmado_en` (nulo = inscripción pendiente), `ultimo_paso_usado bigint` (impide reutilizar un código TOTP).

**`sesiones`**: `id text PK` (**SHA-256 del token de la cookie**; el token nunca se guarda), `usuario_id`, `expira_en` (12 horas desde el ingreso), `ip`, `agente_usuario`, `ultima_actividad_en` (se actualiza como mucho cada minuto; la inactividad se mide contra ella), `token_csrf` (token CSRF sincronizado de la sesión), `requiere_doble_factor`, `doble_factor_verificado_en` (nulo con `requiere_doble_factor` = sesión parcial) y `reautenticada_en` (última confirmación de identidad, para las acciones sensibles).

**`tokens_recuperacion_contrasena`**: `usuario_id`, `hash_token char(64) UNIQUE` (SHA-256 del enlace enviado por correo), `expira_en` (30 minutos), `usado_en`, `creado_en`. Un enlace nuevo anula los anteriores.

**`revisiones_acceso`**: `periodo` (ej. `2026-Q4`), `certificado_por` (usuario), `certificado_en`, `mantenidos int`, `revocados int`. **`detalles_revision_acceso`**: `revision_id`, `usuario_id`, `decision CHECK IN (mantener, revocar)`.

### 3.3 Cargos

**`cargos`**: `area text UNIQUE`, `denominacion text`, `alias_correo text NULL`, `nombre_jefe text`, `correo_jefe` (copia del nombre y el correo de la cuenta elegida como jefe; se mantiene al día cuando se edita la persona, ADR-071). `usa_para_hallazgos boolean` (por defecto `true`; las áreas que llegan del AD nacen en `false`, ADR-086). `origen text` (`directorio` o `local`, por defecto `local`; ADR-088). Un cargo se elimina solo si nunca tuvo hallazgos, ni vigentes, ni cerrados, ni borrados (disparador de la migración 20261211100000, ADR-090). `eliminado_en`. No se borra si tiene hallazgos (`RESTRICT`).

**`titulares_cargo`** (historial de responsables): `cargo_id`, `nombre_titular`, `correo_titular`, `usuario_id NULL`, `desde date`, `hasta date NULL`. No hay aceptación ni enlace de confirmación (ADR-090). Los hallazgos apuntan a su fila con `hallazgos.titular_id`. Restricción: un único titular con `hasta IS NULL` por cargo (índice único parcial).

**`suplencias`**: `cargo_id`, `nombre`, `correo`, `usuario_id NULL`, `desde`, `hasta`, `terminada_en NULL`. `CHECK (hasta >= desde)`.

**`areas_sugeridas`** (ADR-069): `nombre text UNIQUE`, `denominacion text` (nombre habitual del puesto que encabeza el área), `descripcion text`, `orden smallint`. Es un catálogo de sugerencias con 26 áreas habituales de una cooperativa, cargadas por la migración; **no son cargos** hasta que se crea el cargo, y por eso no tiene relación con `cargos`: la API marca como ya existente la sugerencia cuyo `nombre` o `denominacion` coincide (sin mayúsculas ni tildes, y con «jefa» igual a «jefe») con el área **o el puesto** de un cargo vigente. Cada área tiene un solo titular vigente: lo garantiza el índice único parcial `titulares_cargo_vigente_key` (`cargo_id` donde `hasta IS NULL`). No se edita desde la interfaz.

### 3.4 PAAR

**`planes_auditoria`**

| Columna | Tipo | Notas |
|---|---|---|
| anio | smallint | Único **entre los planes vigentes**: índice parcial `UNIQUE (anio) WHERE eliminado_en IS NULL`; eliminar un borrador libera el año |
| estado | text CHECK IN (borrador, aprobado, enviado) | |
| numero_acta_aprobacion | text | Número de acta |
| aprobado_en, aprobado_por | | |
| enviado_en | date | Envío al ente de control |
| origen | text | `en_blanco`, `importacion:<archivo>` o `copia:<anio>` |
| contexto | jsonb | Pares {etiqueta, valor}; se inicializa desde `organizacion` |
| objetivos | text[] | |
| brechas | text[] | Brechas y riesgo aceptado |
| eliminado_en | | Solo en borrador |

**`capacidad_plan`** (1:1 con el plan): `personas smallint`, `dias_laborables smallint`, `horas_por_dia smallint`, `horas_capacitacion smallint`, `porcentaje_administracion smallint`, `porcentaje_reserva smallint`.

**`horas_adicionales_plan`**: `plan_id`, `integrante_id`, `horas_seguimiento int`, `horas_informes int`. Clave única `(plan_id, integrante_id)`.

**`unidades_auditables`**: `plan_id`, `codigo varchar(10)`, `nombre`, `dueno_proceso`, `normativa`, `impacto smallint`, `probabilidad smallint`, `ultima_auditoria text`, `es_normativa bool`, `justificacion text`. Clave única `(plan_id, codigo)`. `CHECK impacto BETWEEN 1 AND 5`; el máximo efectivo lo valida el servicio con `tamano_escala`. El puntaje y el nivel **se calculan** y no se guardan. `justificacion` explica por qué se calificó así el riesgo; **`justificacion_sin_trabajo text NOT NULL DEFAULT ''`** explica por qué una unidad de los niveles obligatorios queda sin trabajo este año (vacía = sin justificar, RF-25). No se copia a un plan nuevo.

**`actividades_plan`**

| Columna | Tipo | Notas |
|---|---|---|
| plan_id | uuid | |
| codigo_unidad | varchar(10) NULL | NULL en actividades normativas sin unidad (código `N<n>`) |
| codigo | varchar(10) | Único por plan |
| nombre, objetivo | text | |
| tipo | text CHECK IN (basada_en_riesgo, normativa, continua, solicitud_direccion) | |
| solicitada_por | text NULL | Quién pidió el trabajo. Obligatorio en `solicitud_direccion` y nulo en los demás tipos (CHECK) |
| fecha_solicitud | date NULL | Cuándo se pidió; solo en `solicitud_direccion` |
| estado | text CHECK IN (planificada, inicio_por_aprobar, en_ejecucion, reprogramada, ejecutada, cancelada) | |
| meses | smallint[] | Valores de 1 a 12, ordenados |
| texto_periodo | text NULL | Ej.: "Según calendario SEPS" |
| no_planificada | bool | Agregada después de la aprobación |
| horas_reales | int NULL | |
| dias_trabajo_campo | int NULL | |
| informe_id | uuid NULL → informes_auditoria | Informe con el que se cerró |
| solicitud_pendiente_id | uuid NULL → solicitudes_cambio_plan | |
| actividad_normativa_id | uuid NULL → actividades_normativas (ON DELETE SET NULL) | De qué ítem del catálogo viene; evita agregarlo dos veces al mismo plan y se copia a un plan nuevo. Índice por esta columna |
| eliminado_en | | Solo en borrador. El código (`plan_id`, `codigo`) sigue reservado aunque la actividad se elimine |

**`horas_actividad`**: `actividad_id`, `integrante_id → integrantes_equipo_auditoria (RESTRICT)`, `horas int CHECK > 0`. Clave única `(actividad_id, integrante_id)`.

**`inicios_actividad`**: `actividad_id UNIQUE`, `referencia_programa text`, `cargo_notificado_id`, `independencia_declarada_por`, `declarada_en`, `aprobado_por NULL`, `aprobado_en NULL`, `nota_devolucion NULL`.

**`solicitudes_cambio_plan`**: `plan_id`, `tipo CHECK IN (agregar, modificar, reprogramar, cancelar)`, `actividad_id NULL`, `datos jsonb` (los datos propuestos), `motivo text NOT NULL`, `estado CHECK IN (pendiente, aprobada, rechazada, aplicada)`, `solicitado_por`, `solicitado_en`, `resuelto_por`, `resuelto_en`, `motivo_rechazo`. Una sola solicitud pendiente por actividad (índice único parcial).

**`historial_cambios_plan`** (solo inserción): `plan_id`, `ocurrido_en timestamptz`, `actor_id`, `nombre_actor`, `rol_actor`, `accion text`, `objeto text`, `antes text`, `despues text`, `motivo text`, `fase_borrador bool`, `solicitud_cambio_id NULL`, `secuencia bigserial` (orden de inserción: las filas de una misma operación comparten la hora de la transacción).

**`valores_indicador_plan`**: `plan_id`, `clave_indicador`, `valor smallint`, `registrado_por`, `registrado_en`. Solo para los indicadores manuales. Clave única `(plan_id, clave_indicador)`.

### 3.5 Informes

**`informes_auditoria`**

| Columna | Tipo | Notas |
|---|---|---|
| codigo | text UNIQUE | Según el patrón configurado |
| asunto | text | |
| origen | text CHECK IN (INF, INT) | Tipo de auditoría: Informática o Interna. No restringe quién lo crea (Q-09) |
| estado | text CHECK IN (borrador, en_revision, devuelto, emitido) | |
| actividad_id | uuid NULL | |
| emitido_en, emitido_por | | |
| nota_devolucion | text | |
| carpeta_nas | text | Ruta relativa |
| creado_por | uuid | Es el **dueño** del informe |
| eliminado_en | | Solo en borrador o devuelto |

**`papeles_trabajo`**: `informe_id`, `nombre`, `tipo CHECK IN (nas, sharepoint)`, `archivo_id NULL → archivos`, `url NULL`, `subido_por`, `revisado_por NULL`, `revisado_en NULL`, `eliminado_en` (solo si `revisado_en IS NULL`). `CHECK ((tipo='nas' AND archivo_id IS NOT NULL) OR (tipo='sharepoint' AND url IS NOT NULL))`.

**`reuniones_cierre`**: `informe_id UNIQUE`, `realizada_el date`, `numero_acta`, `asistentes text`, `respuesta_escrita bool`.

**`distribuciones_informe`**: `informe_id`, `destinatario CHECK IN (gerencia, organo_aprobador)`, `acuse_dado_por NULL`, `acuse_en NULL`. Clave única `(informe_id, destinatario)`.

**`encuestas`**: `informe_id`, `cargo_id`, `claridad smallint`, `utilidad smallint`, `conducta smallint` (cada una con `CHECK 1..5`), `comentario`, `respondida_por` (solo evita duplicados), `respondida_en`. Anónima para el auditor: la vista de auditoría no expone `respondida_por`. Clave única `(informe_id, cargo_id)`.

**`informes_trimestrales`**: `periodo char(7)` (ej. `2026-Q3`) UNIQUE, `estado CHECK IN (borrador, enviado, conocido)`, `instantanea jsonb` (datos congelados al generar), `enviado_en`, `enviado_por`, `acta_organo`, `conocido_en`.

### 3.6 Hallazgos

**`hallazgos`**

| Columna | Tipo | Notas |
|---|---|---|
| codigo | text UNIQUE | Ej.: INF2026-12; reincidencia: `<código>-R` |
| informe_id | uuid NOT NULL | |
| origen | text CHECK IN (INF, INT) | Igual al del informe |
| titulo, condicion, criterio, causa_raiz, recomendacion | text | |
| riesgo | text CHECK IN (alto, medio, bajo) | Riesgo del hallazgo, distinto de los niveles de la matriz |
| cargo_id | uuid NOT NULL → cargos | |
| levantado_por | uuid NULL | Usuario que levantó el hallazgo: es su **dueño** |
| nombre_levantado_por | text NOT NULL | Nombre mostrado (conserva el dato si cambia el nombre) |
| estado | text | Ver `02_FLUJOS_DE_USUARIO.md` §4.4 |
| porcentaje_avance | smallint CHECK 0..100 | |
| fecha_compromiso | date NULL | Fecha compromiso vigente |
| fecha_compromiso_original | date NULL | |
| cantidad_reprogramaciones | smallint | |
| cerrado_el | date NULL | |
| reincidencia_de_id | uuid NULL → hallazgos | |
| titular_id | uuid NULL → titulares_cargo | Responsable que responde por el hallazgo (ADR-090). Los abiertos siguen al responsable vigente del área; los cerrados conservan al que los tenía. `RESTRICT` |
| eliminado_en | | |

Índices: `(cargo_id, estado)`, `(informe_id)`, `(estado, fecha_compromiso)`.

**`entregables_hallazgo`**:
- `hallazgo_id UNIQUE` (un único entregable esperado por hallazgo, RF-45), `descripcion` (entregable esperado);
- `estado CHECK IN (en_preparacion, enviado, devuelto, pendiente_jefatura, aprobado)`;
- `nota_devolucion`;
- `validado_por`, `validado_en` (1.er nivel);
- `aprobado_por`, `aprobado_en` (2.º nivel).

**`evidencias`**: `entregable_id`, `tipo CHECK IN (nas, sharepoint)`, `archivo_id NULL`, `url NULL`, `nombre_mostrado`, `nombre_base`, `version smallint`, `sha256 char(64) NULL`, `tamano_bytes bigint`, `subido_por`, `subido_en`, clave única `(entregable_id, nombre_base, version)`, `eliminado_en` (solo si el entregable no está aprobado; se valida en el servicio y con un trigger).

**`accesos_evidencia`** (solo inserción): `evidencia_id`, `usuario_id`, `ocurrido_en`, `ip`.

**`planes_accion`**: `hallazgo_id`, `postura CHECK IN (acepta, discrepa, asume_riesgo)`, `accion text`, `ejecutor text`, `fecha_propuesta date`, `excede_plazo bool`, `argumento text`, `estado CHECK IN (pendiente_auditor, pendiente_jefatura, aprobado, devuelto, discrepancia_abierta, discrepancia_aceptada, reemplazado)`, `nota_revision`, `enviado_por`, `enviado_en`, `revisado_por`, `revisado_en`, `revisado_jefatura_por`, `revisado_jefatura_en`. Solo un plan "vigente" por hallazgo: índice único parcial donde `estado NOT IN ('reemplazado','devuelto')`.

**`riesgos_asumidos`**: `hallazgo_id` (uno vigente: índice único parcial donde `estado <> 'rechazado'`), `justificacion`, `estado CHECK IN (pendiente_gerencia, aprobado, rechazado, conocido)`, `solicitado_por`, `solicitado_en`, `decidido_por`, `decidido_en`, `motivo_rechazo`, `acta_organo`, `conocido_en`.

**`reprogramaciones`**: `hallazgo_id`, `fecha_origen`, `fecha_nueva`, `motivo`, `nivel CHECK IN (auditor, jefatura, gerencia)`, `estado CHECK IN (pendiente, aprobada, rechazada)`, `solicitado_por`, `solicitado_en`, `decidido_por`, `decidido_en`, `nota_decision`. Una sola `pendiente` por hallazgo (índice único parcial).

**`verificaciones_posteriores`**: `hallazgo_id UNIQUE`, `vence_el date`, `resultado CHECK IN (confirmada, reincidente) NULL`, `nota`, `verificado_por`, `verificado_en`, `hallazgo_nuevo_id NULL`.

**`eventos_hallazgo`** (solo inserción): `hallazgo_id`, `ocurrido_en`, `actor_id`, `nombre_actor`, `tipo text` (ej. `creado`, `notificado`, `plan_enviado`, `plan_aprobado`, `titular_cambiado`, `evidencia_subida`, `reprogramado`, `cerrado`, `reabierto`, `eliminado`), `datos jsonb`.

### 3.7 Archivos, notificaciones y bitácora

**`archivos`**: `almacenamiento CHECK IN (nas, bd)` (`bd` solo para el logo; en ese caso `contenido bytea` guarda el archivo), `ruta_relativa text`, `nombre_original`, `tipo_mime`, `tamano_bytes`, `sha256`, `escaneado bool` (resultado del antivirus opcional, 08 §5), `creado_por`, `creado_en`. La ruta absoluta se arma con la raíz configurada.

**`notificaciones`** (campana): `usuario_id`, `tipo`, `titulo`, `cuerpo`, `enlace`, `leida_en`.

**`mensajes_salida`**: `destinatarios text[]`, `con_copia text[]`, `asunto`, `html`, `cargo_id uuid NULL` (área cuyo nombre vigente reemplaza la marca `{{area}}` al enviarse; ADR-094), `estado CHECK IN (pendiente, enviado, fallido)`, `intentos smallint`, `ultimo_error`, `proximo_intento_en` (cuándo vuelve a estar disponible: espera entre reintentos o alquiler mientras un despachador lo envía), `enviado_en`, `clave_deduplicacion text UNIQUE NULL` (evita repetir la alerta del mismo día).

**`importaciones`**: `tipo CHECK IN (plan_completo, actividades_plan)`, `nombre_archivo`, `resumen jsonb`, `advertencias jsonb`, `datos jsonb` (datos analizados que espera la confirmación, 05 §4.4), `creado_por`. Sirve de trazabilidad de cada importación.

**`bitacora`** (solo inserción, bitácora del sistema):

| Columna | Tipo | Notas |
|---|---|---|
| id | bigserial | |
| ocurrido_en | timestamptz | |
| actor_id, nombre_actor, rol_actor | | |
| ip | inet | |
| accion | text | Ej.: `configuracion.actualizada`, `usuario.desactivado`, `informe.emitido` |
| entidad, entidad_id | text | |
| antes, despues | jsonb | Sin secretos |
| hash_anterior, hash | char(64) | Cadena de integridad: `hash = sha256(hash_anterior ‖ fila)`. **Los calcula el trigger `bitacora_encadenar`**: la aplicación no los envía y el primero encadena con 64 ceros |

### 3.8 Fotografía de indicadores

**`instantaneas_indicador`** (solo inserción): `id bigserial`, `periodo char(7)` (el mes que la foto cierra, `AAAA-MM`), `clave text` (clave del indicador del dashboard), `alcance text` (`todos`, `INF` o `INT`), `valor double precision NULL` (sin dato ese día), `numerador int NULL`, `denominador int NULL`, `corte_el date` (el día real en que se tomó), `generada_en timestamptz`. Único por (`periodo`, `clave`, `alcance`); CHECK de formato del periodo, del alcance y de que el numerador no supere al denominador. La toma el trabajo programado `indicadores.instantanea` el día 1 de cada mes y, una vez, al arrancar el servicio si la del mes no existe (ADR-049). El dashboard compara contra la última foto con `corte_el` anterior a hoy.

### 3.9 Esquema de pg-boss

pg-boss guarda sus colas y programaciones en el esquema `pgboss` de la misma base de datos (ADR-006, ADR-021). Lo crea y lo migra el propio pg-boss al iniciar, y su arranque ejecuta `CREATE SCHEMA IF NOT EXISTS`, que exige el permiso `CREATE` en la base aunque el esquema ya exista. Por eso el asistente de instalación (T-201) crea el esquema `pgboss` con el rol de aplicación como dueño y le da `CREATE` en la base; en `public` ese rol no puede crear nada. No se modifica a mano.

## 4. Restricciones de negocio en la base

- `hallazgos.origen = informes_auditoria.origen`: se valida en el servicio y con un trigger.
- No se puede pasar un plan a `aprobado` sin actividades: se valida en el servicio.
- Un plan solo se elimina en borrador, y un informe solo en borrador o devuelto.
- No se borra (ni lógicamente):
  - un informe emitido;
  - un cargo con hallazgos;
  - un integrante del equipo con horas;
  - un papel de trabajo revisado;
  - una evidencia aprobada.

  Se refuerza con triggers `BEFORE UPDATE OF eliminado_en` y `BEFORE DELETE`.
- Edición de actividades de un plan `aprobado` o `enviado`: solo por la ruta de solicitudes. El servicio lo valida y la columna `solicitud_pendiente_id` lo marca en la interfaz.

## 5. Índices y rendimiento

- Índices en todas las claves foráneas.
- Índices parciales para los estados activos, por ejemplo `hallazgos WHERE eliminado_en IS NULL AND estado NOT IN ('completado','riesgo_asumido','desestimado')`.
- `historial_cambios_plan (plan_id, ocurrido_en DESC)`, `bitacora (ocurrido_en DESC)`, `bitacora (entidad, entidad_id)`.
- Vistas materializadas para el tablero, refrescadas por evento o cada 5 minutos, si los volúmenes lo requieren. No son necesarias para la versión 1.0.

## 6. Inmutabilidad

```sql
CREATE FUNCTION prohibir_cambio() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'tabla de solo inserción: %', TG_TABLE_NAME; END $$ LANGUAGE plpgsql;
CREATE TRIGGER bitacora_solo_lectura BEFORE UPDATE OR DELETE ON bitacora
  FOR EACH ROW EXECUTE FUNCTION prohibir_cambio();
CREATE TRIGGER bitacora_sin_truncar BEFORE TRUNCATE ON bitacora
  FOR EACH STATEMENT EXECUTE FUNCTION prohibir_cambio();
-- ídem: historial_cambios_plan, eventos_hallazgo, accesos_evidencia, instantaneas_indicador
```

- El usuario de base de datos de la aplicación **no** es dueño de las tablas en producción. El asistente (T-201) crea dos roles con contraseñas aleatorias:
  - `sigaud_propietario` (nombre configurable): dueño de la base, del esquema `public`, de las tablas, secuencias y funciones. Solo lo usan las actualizaciones (`baseDatos.urlMigraciones`); no es superusuario.
  - `sigaud_aplicacion` (nombre configurable): lo usa el servicio. Tiene `SELECT`, `INSERT`, `UPDATE` y `DELETE` sobre las tablas, `USAGE` en las secuencias y `EXECUTE` en las funciones; **no** puede `TRUNCATE`, `ALTER` ni `DROP`, no ve `_prisma_migrations` y, en las cinco tablas de solo inserción, tampoco tiene `UPDATE` ni `DELETE` (además del trigger). Lo que el propietario cree en el futuro hereda estos permisos (`ALTER DEFAULT PRIVILEGES`).
  Si la persona que instala no puede crear roles, usa una sola cuenta para todo; la prueba de conexión lo indica con `puedeCrearRoles`.
- La cadena de hashes de `bitacora` se calcula en la base de datos (`bitacora_encadenar` serializa las inserciones con un bloqueo y asigna el `id` dentro del bloqueo) y se verifica con la función `bitacora_verificar()` (`valida`, `revisadas`, `id_roto`), que usa "Sistema → Integridad de la bitácora".

## 7. Datos de demostración

`npm run bd:sembrar:demo` carga la cooperativa ficticia **COAC Horizonte Andino Ltda.** (código en `apps/api/src/prisma/semilla/`):

- 13 usuarios (contraseña `demo`, un rol cada uno), el equipo de auditoría (AI la Jefatura, A1, A2, A3), 6 cargos con su titular y una suplencia vigente;
- 9 informes en los cuatro estados (2 borradores, 1 en revisión, 1 devuelto y 5 emitidos) y 23 hallazgos en los 12 estados, con sus planes de acción, evidencias (algunas en el NAS con SHA-256 y versiones), reprogramaciones escalonadas, riesgos asumidos y verificaciones posteriores; uno es reincidente (`-R`);
- PAAR 2026 aprobado (acta CV-061-2025), enviado a la SEPS y en ejecución, con actividades en todos los estados y solicitudes de cambio pendientes y aplicadas; y PAAR 2027 en borrador, tal como quedaría tras importar el Excel de ejemplo: 12 unidades, 15 actividades y 4 650 horas;
- la configuración por defecto: escala 5×5, niveles Bajo 1 / Medio 5 / Alto 10 / Crítico 16, y las 4 actividades normativas y los 6 indicadores.

Los vencimientos de los hallazgos se calculan respecto a la fecha en que se carga la demostración, por lo que siempre hay hallazgos vencidos, por vencer y en plazo. Nunca se ejecuta en producción: el asistente no lo ofrece y el comando se niega si `NODE_ENV` es `production`, si la base no es local (salvo `SIGAUD_FORZAR_SEMILLA=si`) o si la base ya tiene datos.
