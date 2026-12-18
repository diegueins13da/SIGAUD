# 05 · Especificación de la API

Las rutas, los campos JSON y los códigos de error siguen `13_VOCABULARIO.md`. Las rutas usan `kebab-case`; los campos, `camelCase`.

## 1. Generalidades

- **Base:** `/api/v1`. JSON en UTF-8. Las fechas de negocio van en `AAAA-MM-DD` y las marcas de tiempo en ISO 8601 UTC. Fuera de la base están `/salud` y `/instalacion`.
- **Autenticación:**
  - cookie de sesión `sigaud_sesion` con `HttpOnly`, `Secure` y `SameSite=Lax`;
  - en métodos que cambian datos, la cabecera `X-CSRF-Token`, que se obtiene en `GET /autenticacion/sesion`.
- **Autorización:** cada endpoint declara su permiso (ver `02_FLUJOS_DE_USUARIO.md` §2). Las reglas de alcance (por ejemplo, el auditado solo ve sus cargos) se aplican en el servicio.
- **Validación:** esquemas Zod de `packages/shared/src/esquemas/*`, los mismos que usa la interfaz.
- **Concurrencia:** las entidades editables devuelven `version`. Los `PATCH` y las transiciones aceptan `If-Match: <version>`; si no coincide, la API responde `409 CONFLICTO_VERSION`.
- **Paginación:** `?pagina=1&tamanoPagina=25` (máximo 100) y respuesta `{ "datos": [...], "pagina": 1, "tamanoPagina": 25, "total": 240 }`.
- **Filtros y orden:** `?estado=en_curso,vencido&cargoId=…&orden=-fechaCompromiso`.
- **Idempotencia:** las acciones de transición aceptan `Idempotency-Key`, que se guarda 24 h.
- **Documentación viva:** OpenAPI 3.1 generado desde los esquemas en `/api/docs`, solo en desarrollo o para el Administrador.

## 2. Formato de respuesta

```jsonc
// Éxito
{ "datos": { ... } }

// Error
{
  "error": {
    "codigo": "PLAZO_EXCEDIDO",                  // código estable; la interfaz lo traduce
    "mensaje": "La fecha propuesta supera el plazo máximo", // solo para registros y depuración
    "detalles": { "fechaMaxima": "2027-02-06" },
    "campos": { "fechaPropuesta": "FUERA_DE_PLAZO" }   // errores de validación por campo
  }
}
```

| HTTP | Uso |
|---|---|
| 200 / 201 / 204 | Correcto |
| 400 `ERROR_VALIDACION` | Esquema inválido (incluye `campos`) |
| 401 `NO_AUTENTICADO` / `CREDENCIALES_INVALIDAS` / `DOBLE_FACTOR_REQUERIDO` / `CODIGO_DOBLE_FACTOR_INVALIDO` | Sin sesión o sesión vencida; ingreso fallido; falta el doble factor (ver §4.2) |
| 403 `PROHIBIDO` / `VIOLACION_SEGREGACION` / `CSRF_INVALIDO` / `REAUTENTICACION_REQUERIDA` | Sin permiso, violación de segregación, token CSRF ausente o inválido, o acción sensible sin reautenticación reciente |
| 404 `NO_ENCONTRADO` | No existe o no está en el alcance del usuario (no se revela que existe) |
| 423 `CUENTA_BLOQUEADA` | Cuenta bloqueada temporalmente por intentos fallidos |
| 409 `TRANSICION_INVALIDA` / `CONFLICTO_VERSION` / `DUPLICADO` | Conflicto de estado o de datos |
| 401 `TOKEN_INSTALACION_INVALIDO` · 409 `INSTALACION_BLOQUEADA` / `INSTALACION_INCOMPLETA` / `INSTALACION_EN_CURSO` | Solo en `/instalacion` (ver §4.1) |
| 422 *código de negocio* | Regla de negocio incumplida (ver §3) |
| 429 `LIMITE_EXCEDIDO` | Demasiadas peticiones |
| 500 `ERROR_INTERNO` | Error inesperado (sin detalles internos en la respuesta) |
| 503 `NO_INSTALADO` / `ACTUALIZACION_REQUERIDA` | Modo instalación o actualización pendiente |

## 3. Códigos de error de negocio (422)

| Código | Cuándo |
|---|---|
| `PLAN_VACIO` | Aprobar un plan sin actividades |
| `UNIDAD_CON_ACTIVIDADES` | Quitar de la matriz una unidad que todavía tiene actividades (`detalles.actividades`) |
| `COBERTURA_RIESGO_INCOMPLETA` | Aprobar con unidades de los niveles de riesgo obligatorios sin actividad ni justificación (`detalles.unidades[]`, RF-25) |
| `PLAN_BLOQUEADO` | Editar directamente un plan aprobado (use solicitudes) |
| `PLAN_ANIO_EXISTE` | Crear un plan para un año existente |
| `ACTA_REQUERIDA` | Aprobación o conocimiento sin número de acta |
| `MOTIVO_REQUERIDO` | Cambio a un plan aprobado, rechazo o devolución sin motivo |
| `INDEPENDENCIA_NO_DECLARADA` | Iniciar una actividad sin la declaración |
| `BASE_DATOS_EN_USO` | Solo en el progreso de la instalación (§4.1): la base ya tiene actividad de una instalación en uso |
| `INFORME_NO_LISTO` | Emitir con papeles sin visto bueno o sin reunión de cierre (`detalles.faltantes[]`) |
| `INFORME_CON_ACTIVIDAD` | Revertir la emisión cuando un responsable ya actuó |
| `HALLAZGO_CON_ACTIVIDAD` | Editar o eliminar un hallazgo de un informe emitido cuando el responsable ya registró plan o avance |
| `PAPEL_YA_REVISADO` | Quitar un papel con visto bueno |
| `PLAZO_EXCEDIDO` | Información: requiere 2.º nivel (no bloquea; la respuesta trae `requiereJefatura: true`) |
| `FECHA_NO_FUTURA` | Fecha propuesta igual o anterior a hoy |
| `EVIDENCIA_REQUERIDA` | Enviar a revisión sin evidencias |
| `EVIDENCIA_BLOQUEADA` | Quitar una evidencia aprobada |
| `REPROGRAMACION_PENDIENTE` | Ya existe una solicitud pendiente |
| `INTEGRANTE_CON_HORAS` | Quitar a un integrante con horas asignadas |
| `CARGO_CON_HALLAZGOS` | Eliminar un cargo con hallazgos |
| `CARGO_DEL_DIRECTORIO` | Eliminar un área que viene del directorio (se apaga para hallazgos) |
| `NIVELES_RIESGO_INVALIDOS` | Umbrales repetidos, fuera de rango o con menos de 2 niveles |
| `UN_ROL_POR_PERSONA` | SoD-1 |
| `TIPO_ARCHIVO_NO_PERMITIDO` / `ARCHIVO_MUY_GRANDE` / `DOMINIO_URL_NO_PERMITIDO` | Subidas y enlaces |
| `CONTRASENA_DEBIL` / `TOKEN_RECUPERACION_INVALIDO` | Contraseña que no cumple la política; enlace de recuperación inválido (ver §4.2) |

## 4. Endpoints

En las tablas, *Permiso* indica la clave de `02_FLUJOS_DE_USUARIO.md`.

### 4.1 Instalación (solo en modo instalación; fuera de `/api/v1`)

Todas las rutas, salvo `GET /instalacion/estado`, exigen la cabecera **`X-Token-Instalacion`** con el token que muestra el registro al iniciar el servicio (también está en `<datos>/instalacion.token`; se ignoran mayúsculas y guiones). El token se pide siempre, esté la persona donde esté. Sin token o con uno incorrecto responde `401 TOKEN_INSTALACION_INVALIDO`; si ya existe `instalacion.bloqueo`, `409 INSTALACION_BLOQUEADA`. Límite: 60 peticiones por minuto y dirección. Estas rutas no usan sesión ni token CSRF, y mientras no esté instalado todo lo demás (salvo `/salud`) responde `503 NO_INSTALADO`.

| Método y ruta | Descripción |
|---|---|
| `GET /instalacion/estado` | Sin token. `{bloqueado, pasosCompletos[]}` |
| `GET /instalacion/requisitos` | Lista `{clave, estado: ok \| advertencia \| error, detalle}`: Node, escritura en la carpeta de datos, espacio en disco, migraciones del paquete, anfitrión y puerto, hora |
| `POST /instalacion/base-datos/probar` | `{servidor, puerto, baseDatos, usuario, contrasena, ssl: no \| si \| si_sin_verificar}` → `{conectado, version, versionSoportada, puedeCrearRoles, puedeCrearBaseDatos, existeBaseDatos, tieneTablas, desfaseRelojSegundos, advertencias[]}`. No modifica nada; un fallo de conexión responde 200 con `conectado: false` |
| `POST /instalacion/base-datos/aplicar` | `{conexion, crearRoles, nombreRolPropietario, nombreRolAplicacion}`. Responde `202` y trabaja en segundo plano: crea la base y los roles, aplica las migraciones y asigna permisos. Repetirla es seguro. El avance llega por SSE en `GET /instalacion/progreso` (`{mensaje, porcentaje, terminado, error?, codigoError?}`); si la base ya tiene actividad de una instalación en uso, termina con `codigoError: BASE_DATOS_EN_USO` |
| `POST /instalacion/organizacion` | Datos de la cooperativa (`esquemaOrganizacionInstalacion`). Crea `organizacion` y la configuración por defecto; repetirla solo actualiza la cooperativa |
| `POST /instalacion/administrador` | `{nombreUsuario, nombreCompleto, correo, contrasena}`. Aplica la política de contraseñas (`422 CONTRASENA_DEBIL`). Queda con doble factor obligatorio |
| `POST /instalacion/jefatura` | Mismos campos. Crea la Jefatura de Auditoría y su ficha `JA` del equipo. Una persona no puede tener los dos roles (`422 UN_ROL_POR_PERSONA`) |
| `POST /instalacion/opcional` | `{smtp?, nas?}`. Prueba el servidor de correo (con mensaje de prueba si se indica `correoPrueba`) y la ruta del NAS (escribe y borra un archivo). Devuelve `{smtp?: {ok, mensaje}, nas?: {ok, mensaje}}`. Solo lo que funciona se guarda, y se hace al finalizar; se puede omitir enviando `{}` |
| `POST /instalacion/finalizar` | `{urlPublica}`. Guarda el correo y el NAS, escribe `sigaud.configuracion.json` e `instalacion.bloqueo`, borra el token y reinicia el servicio en modo normal. Antes exige los pasos de base de datos, cooperativa, Administrador y Jefatura (`409 INSTALACION_INCOMPLETA`) |
| `GET /instalacion/actualizacion` · `POST /instalacion/actualizacion/aplicar` | Actualización: respaldo previo y migraciones pendientes (T-702) |

### 4.2 Autenticación

Las respuestas de éxito van en `{ "datos": ... }`. La cookie de sesión `sigaud_sesion` se establece en el ingreso y se renueva al completar el doble factor.

| Método y ruta | Cuerpo / respuesta |
|---|---|
| `GET /autenticacion/proveedores` | Métodos habilitados `{local, ldap, entra}`. Público |
| `POST /autenticacion/ingreso` | `{nombreUsuario, contrasena}` → `200 {requiereDobleFactor, requiereInscripcion, tokenCsrf}` y la cookie de sesión. Si falta el doble factor, la sesión es **parcial**: solo sirve para las rutas de `doble-factor/*` y `salida`. Público; sin token CSRF |
| `POST /autenticacion/doble-factor/verificar` | `{codigo}` (TOTP de 6 dígitos o código de recuperación) → `{verificado, tokenCsrf, codigosRecuperacionRestantes?}`. Completa el ingreso y **rota** la sesión (cookie y token CSRF nuevos) |
| `POST /autenticacion/doble-factor/inscribir` | → `{secreto, uriOtpauth}` para el código QR. Falla con `DUPLICADO` si ya está activo |
| `POST /autenticacion/doble-factor/confirmar` | `{codigo}` → `{codigosRecuperacion[10], tokenCsrf}`. Los códigos se muestran **una sola vez**; la sesión se rota |
| `GET /autenticacion/entra/inicio` · `GET /autenticacion/entra/retorno` | Públicas, sin CSRF (son navegaciones). `inicio` responde `302` a Microsoft con `state`, `nonce` y PKCE (S256) y deja la cookie cifrada `sigaud_entra` (10 minutos, `HttpOnly`, `SameSite=Lax`, ruta `/api/v1/autenticacion/entra`). `retorno` valida el `state`, canjea el código, verifica la firma RS256 del `id_token` y su emisor, audiencia, vigencia, `nonce` e inquilino, crea la sesión y responde `302` a `/`; si algo falla, `302` a `/ingreso?error=entra_cancelado\|entra_invalido\|entra_no_disponible\|entra_sin_cuenta`. La cuenta debe existir en SIGAUD con origen `entra` y se reconoce por `oid` (o por el correo la primera vez) |
| `POST /autenticacion/salida` | `204`. Invalida la sesión en el servidor |
| `GET /autenticacion/sesion` | `{usuario, rol, nombreRol, permisos[], tokenCsrf, organizacion, dobleFactor: {activo, requerido}}`. Con sesión parcial responde `401 DOBLE_FACTOR_REQUERIDO` |
| `POST /autenticacion/reautenticar` | `{contrasena}` o `{codigo}` → `204`. Habilita durante 10 minutos las acciones que exigen reautenticación |
| `POST /autenticacion/contrasena/olvido` | `{identificador}` (usuario o correo) → `202` siempre, exista o no la cuenta; envía un enlace de un solo uso, válido 30 minutos. Solo cuentas locales. Público; sin token CSRF |
| `POST /autenticacion/contrasena/restablecer` | `{token, contrasenaNueva}` → `200`. Cierra todas las sesiones de la cuenta y la desbloquea. Público; sin token CSRF |

**Errores propios de esta sección**

| Código | HTTP | Cuándo |
|---|---|---|
| `CREDENCIALES_INVALIDAS` | 401 | Usuario inexistente, desactivado o contraseña errónea: la respuesta es idéntica en todos los casos |
| `DOBLE_FACTOR_REQUERIDO` | 401 | La sesión es parcial y se llamó a una ruta que exige sesión completa |
| `CODIGO_DOBLE_FACTOR_INVALIDO` | 401 | Código TOTP o de recuperación incorrecto, vencido o ya usado |
| `CUENTA_BLOQUEADA` | 423 | 5 intentos fallidos en 15 minutos; `detalles.bloqueadoHasta` indica hasta cuándo |
| `REAUTENTICACION_REQUERIDA` | 403 | La acción sensible exige confirmar la identidad en los últimos 10 minutos |
| `CONTRASENA_DEBIL` | 422 | `detalles.motivos`: `MUY_CORTA`, `COMUN`, `SECUENCIA`, `POCOS_CARACTERES_DISTINTOS`, `CONTIENE_DATOS_PERSONALES` |
| `TOKEN_RECUPERACION_INVALIDO` | 422 | El enlace de recuperación no existe, venció, ya se usó o fue reemplazado por uno nuevo |
| `LIMITE_EXCEDIDO` | 429 | Más de 10 intentos de ingreso por minuto (por dirección y por usuario), 5 solicitudes de recuperación cada 10 minutos o 300 peticiones por minuto por sesión; `detalles.reintentarEnSegundos`, y la respuesta lleva la cabecera `Retry-After` con ese valor (RFC 6585) |

**Token CSRF.** Toda petición que cambia datos (`POST`, `PUT`, `PATCH`, `DELETE`) con una sesión debe enviar la cabecera `X-CSRF-Token` con el valor entregado en el ingreso o en `GET /autenticacion/sesion`. Además, si el navegador envía `Origin`, debe ser uno de los orígenes permitidos (la dirección pública de SIGAUD y los configurados en `SIGAUD_ORIGENES_PERMITIDOS`). Se exceptúan del token el ingreso y la recuperación de contraseña, que se llaman sin sesión; el control de `Origin` se mantiene.

### 4.3 Bandeja y notificaciones

| Método y ruta | Descripción |
|---|---|
| `GET /bandeja` | «Por aprobar» (RF-72, 02 §6). Solo requiere sesión: la piden todos los roles, también el área auditada («Mis pendientes»). `200 {datos: [{id, tipo, referencia, descripcion, fecha, tono, enlace}], total}`. `tipo` es un código (la interfaz lo traduce a la acción y al botón), `referencia` es el código del hallazgo, informe o actividad, `fecha` (`AAAA-MM-DD` o `null`) fija la urgencia y `tono` es `vencido`, `por_vencer`, `en_plazo` o `neutro` (sin fecha). Va de lo más urgente a lo menos: por tono, luego por fecha y luego por código. Máximo 200 por tipo de consulta |
| `GET /bandeja/resumen` | solo sesión | Lo propio de quien consulta (ADR-052): `{hoy, auditor, area}`. `auditor` (auditor y Jefatura): `{total, porEstado[{estado, cantidad, masAntiguoDias}]}` de los hallazgos que levantó. `area` (área auditada): `{compromisos[{codigo, titulo, fechaCompromiso, diasRestantes, reprogramaciones, siguienteAprueba}], cumplimiento{cumplen, exigibles, porcentaje}}` de los cargos de los que es titular o suplente. Gerencia, órgano y Administrador reciben ambos en `null` |
| `GET /notificaciones?noLeidas=true&limite=30` | Campana (RF-72). Solo requiere sesión: cada persona ve las suyas. `200 {datos: [{id, tipo, titulo, cuerpo, enlace, leida, creadaEn}], noLeidas}`, de la más reciente a la más antigua (`limite` de 1 a 100, 30 por defecto); `noLeidas` cuenta todas las pendientes, no solo las de la lista. `enlace` es una ruta de la aplicación (`/hallazgos/<id>`) o `null` |
| `POST /notificaciones/:id/leer` · `POST /notificaciones/leer-todas` | → `204`. Marcan solo las propias; `leer` sobre una ajena o inexistente responde `404`. Si ya estaba leída no cambia la hora de lectura |

### 4.4 PAAR

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /planes` | plan.ver | Lista de años con su estado |
| `POST /planes` | plan.crear | `{anio, origen: 'en_blanco'\|'copia', copiarDesdeAnio?}` → `201 {datos:{anio}}`. `en_blanco` conserva la matriz y los supuestos del último plan y toma el contexto de la cooperativa; `copia` trae además objetivos, brechas, horas y trabajos (sin las solicitudes de la dirección ni los cancelados), todos en `planificada`. Ninguno arrastra `justificacion_sin_trabajo`. `422 PLAN_ANIO_EXISTE` si hay un plan vigente de ese año. El origen `importacion` llega con T-405 |
| `GET /planes/:anio` | plan.ver | Cabecera, `version`, contexto, objetivos, brechas, supuestos de capacidad, cantidades y `fechaLimiteEnvio` (`dd/mm` del año anterior). Quien no ve el plan (Gerencia y el órgano ven solo los aprobados o enviados) recibe `404` |
| `PATCH /planes/:anio` | plan.editar_matriz | `{version, contexto?, objetivos?, brechas?, capacidad?}` (solo en borrador; `409 CONFLICTO_VERSION` si otra persona se adelantó; `422 PLAN_BLOQUEADO` si está aprobado). Cada campo cambiado deja un renglón en el historial |
| `DELETE /planes/:anio` | plan.eliminar_borrador | Solo en borrador (`422 PLAN_BLOQUEADO` si no). Cuerpo opcional `{motivo}`. Es un borrado lógico: libera el año |
| `POST /planes/:anio/aprobar` | plan.aprobar | `{acta}`. Además de `PLAN_VACIO`, responde `422 COBERTURA_RIESGO_INCOMPLETA` con `detalles.unidades[{codigo, nombre, puntaje, nivel}]` si alguna unidad de los niveles obligatorios no tiene actividad ni justificación (RF-25) |
| `GET /planes/:anio/prioridad` | plan.ver | Panel de prioridad (RF-24 a RF-26): `{nivelesObligatorios[], ranking[{codigo, nombre, puntaje, nivel, mesInicio\|null, obligatoria, justificacion}], sinActividad[], sinJustificar[], advertenciasOrden[{codigoUnidad, puntaje, mesInicio, anteriores[]}]}`. Lo calculan las funciones puras de `packages/shared/src/reglas-plan.ts` |
| `POST /planes/:anio/anular-aprobacion` | plan.anular_aprobacion | `{motivo}`. Solo sobre un plan **aprobado** (uno ya enviado no se anula: `409 TRANSICION_INVALIDA`); vuelve a borrador |
| `POST /planes/:anio/envio` | plan.registrar_envio | `{enviadoEl: AAAA-MM-DD}` → `{fueraDePlazo}`. Solo sobre un plan aprobado y con una fecha que no sea futura (`400 enviadoEl: FECHA_FUTURA`). Si pasó la fecha límite configurada se registra igual y `fueraDePlazo` es `true` |
| `GET /planes/:anio/unidades` · `POST` · `PATCH /planes/:anio/unidades/:codigo` · `DELETE` | plan.editar_matriz | `PATCH` acepta `{impacto, probabilidad, ...}`. En el `GET` el puntaje y el nivel vienen calculados. Solo en borrador. El impacto y la probabilidad no pueden pasar del tamaño de la escala (`400 FUERA_DE_ESCALA`); `409 DUPLICADO` si el código ya existe en el plan; `DELETE` con actividades: `422 UNIDAD_CON_ACTIVIDADES`. Se escriben también `justificacion` (por qué se calificó así) y `justificacionSinTrabajo` (por qué no se audita este año, RF-25). Las lecturas piden `plan.ver` |
| `GET /planes/:anio/mapa-calor` | plan.ver | Matriz `escala × escala` con códigos y color |
| `GET /planes/:anio/actividades` | plan.ver | Las actividades vigentes (no eliminadas), ordenadas por código: `{id, codigo, nombre, objetivo, tipo, estado, codigoUnidad, meses[], textoPeriodo, noPlanificada, solicitadaPor, fechaSolicitud, actividadNormativaId, horas[{integranteId, codigo, nombre, horas}], totalHoras, version}`. Con las solicitudes pendientes llegarán `cambioPendiente` y `pendiente: true` (T-409) |
| `POST /planes/:anio/actividades` | plan.editar_borrador | `{nombre, tipo, objetivo?, codigoUnidad?, meses?, textoPeriodo?, solicitadaPor?, fechaSolicitud?, horas?[{integranteId, horas}]}` → `201 {datos:{id}}`. El código lo asigna el servidor: el de la unidad si está libre (`U4`) y, si no, el del tipo con el siguiente número (`N1`, `S1`, `C1`, `A1`); un código eliminado no se reutiliza. `400` con el campo señalado: `codigoUnidad: REQUERIDO` (basada en riesgo sin unidad), `codigoUnidad: NO_EXISTE`, `solicitadaPor: REQUERIDO` (solicitud de la dirección), `solicitadaPor`/`fechaSolicitud: NO_APLICA` (en otro tipo, CA-01.9), `horas: NO_EXISTE` (persona inexistente o inactiva) y `horas: REPETIDO`. Sobre un plan aprobado o enviado: `422 PLAN_BLOQUEADO`; el cambio se pide con `POST /planes/:anio/solicitudes-cambio` |
| `PATCH /planes/:anio/actividades/:id` | plan.editar_borrador | Cualquiera de los campos anteriores, más `version` (obligatoria). Si `horas` viene, **reemplaza** las horas de la actividad. Al pasar de `solicitud_direccion` a otro tipo se limpian `solicitadaPor` y `fechaSolicitud`. Un cambio que no modifica nada responde `204` sin subir la versión ni escribir historial. `409 CONFLICTO_VERSION` si otra persona se adelantó; `404` si no existe |
| `DELETE /planes/:anio/actividades/:id` | plan.editar_borrador | Solo en borrador. Borrado lógico (`eliminado_en`); cuerpo opcional `{motivo}`, que queda en el historial. El código no se reutiliza. En un plan aprobado la actividad se cancela (T-409) |
| `POST /planes/:anio/actividades/:id/meses` | plan.editar_borrador | `{mes, activo: bool, version}`: un clic en el cronograma (solo en borrador). Marcar un mes ya marcado no cambia nada. Deja una fila de historial `meses: Mar–may → Mar–jun` |
| `GET /planes/:anio/catalogo-normativo` | plan.ver | El catálogo normativo activo para elegir: `[{id, nombre, periodicidad, horasSugeridas, responsable\|null, mesesSugeridos[], periodoReconocido, yaEnPlan: codigo\|null}]`. Los meses salen de `analizarPeriodo(periodicidad)` (`packages/shared/src/periodos.ts`); si no se reconoce, `mesesSugeridos` va vacío y la persona los marca a mano |
| `POST /planes/:anio/actividades/:id/iniciar` | actividad.iniciar | `{referenciaPrograma, cargoNotificadoId, independencia}` → `200 {datos:{estado}}`. Solo en un plan aprobado o enviado y desde `planificada` o `reprogramada` (`409 TRANSICION_INVALIDA`). `independencia: false` (posible conflicto) → `422 INDEPENDENCIA_NO_DECLARADA`; con un cambio por aprobar → `422 CAMBIO_PENDIENTE`; el área debe existir (`400 cargoNotificadoId: NO_EXISTE`). Lo que inicia la Jefatura queda `en_ejecucion`; lo que inicia un Auditor, `inicio_por_aprobar`. Si se había devuelto, se reinicia con un programa nuevo |
| `POST /planes/:anio/actividades/:id/iniciar/aprobar` · `/iniciar/devolver` | actividad.aprobar_programa | `204`. Solo desde `inicio_por_aprobar`. `devolver` pide `{nota}` y deja la actividad `planificada` con la nota; quien declaró la independencia no aprueba su propio programa (`403 VIOLACION_SEGREGACION`) |
| `POST /planes/:anio/actividades/:id/cerrar` | actividad.cerrar | `{horasReales, diasTrabajoCampo?, informeId?}` → `204`; solo desde `en_ejecucion`. El informe, si se indica, debe existir (`400 informeId: NO_EXISTE`) |
| `POST /planes/:anio/actividades/:id/revertir-inicio` · `/reabrir` | actividad.iniciar | Cuerpo opcional `{motivo}`, que queda en el historial. `revertir-inicio` (desde `inicio_por_aprobar` o `en_ejecucion`) deja la actividad `planificada` y borra el inicio registrado; `reabrir` (desde `ejecutada`) la devuelve a `en_ejecucion` y borra las horas reales |
| `GET /cargos` | actividad.iniciar | `[{id, area}]`: las áreas a las que se puede notificar el inicio de un trabajo. Lectura mínima hasta que T-307 construya la administración de cargos |
| `POST /planes/:anio/actividades/desde-catalogo` | plan.editar_borrador | `{actividadesNormativasIds[]}` → `200 {agregadas[codigos], omitidas[ids]}`. Crea cada una como actividad `normativa` sin unidad, con la periodicidad como texto del periodo, los meses que se entienden de ella y las horas sugeridas para su responsable (si está activo). Las que ya están en el plan (`actividad_normativa_id`) no se repiten y se informan como `omitidas`; un identificador que no es del catálogo: `400 actividadesNormativasIds: NO_EXISTE` |
| `POST /planes/:anio/listo` | plan.editar_borrador | Aviso "listo para revisión" a la Jefatura |
| `GET /planes/:anio/solicitudes-cambio` | plan.ver | `?estado=pendiente\|aprobada\|aplicada\|rechazada`. `[{id, tipo, estado, actividadId, codigoActividad, nombreActividad, datos, motivo, solicitadoPor, solicitadoEn, resueltoPor, resueltoEn, motivoRechazo}]`, de la más reciente a la más antigua |
| `POST /planes/:anio/solicitudes-cambio` | plan.solicitar_cambio | Pide un cambio al plan **aprobado o enviado** (`409 TRANSICION_INVALIDA` en borrador, donde se edita directo). Cuerpo por `tipo`, siempre con `motivo` obligatorio (`400` si falta o va en blanco): `agregar` `{datos: {…los campos de crear actividad}}`; `modificar` `{actividadId, datos: {…solo los campos que cambian}}` (`400 datos: SIN_CAMBIOS` si no cambia nada); `reprogramar` `{actividadId, datos: {mesDestino}}` (la actividad empieza en ese mes y sus meses conservan la separación; `400 mesDestino: VALOR_MUY_ALTO` si se pasa de diciembre); `cancelar` `{actividadId}`. Los datos se validan al pedir. → `201 {datos:{id, estado}}`: `pendiente`, o `aplicada` si lo pide la Jefatura (que lo resuelve en el mismo acto). Una actividad con un cambio sin resolver rechaza otro: `422 CAMBIO_PENDIENTE`; una `ejecutada` o `cancelada`: `422 ACTIVIDAD_CERRADA`. Un alta pendiente existe como actividad `noPlanificada` enlazada a la solicitud, pero **no suma horas ni cubre riesgos** hasta que se aprueba |
| `POST /planes/:anio/solicitudes-cambio/:id/aprobar` · `/rechazar` | plan.resolver_cambio | `204`. `rechazar` pide `{motivo}`. Aprobar aplica el cambio y deja la solicitud `aplicada`; quien la pidió no la aprueba (`403 VIOLACION_SEGREGACION`); una solicitud ya resuelta: `409 TRANSICION_INVALIDA`. Rechazar un alta da de baja la actividad. El historial lleva el motivo con «(solicitado por …)». Al anular la aprobación del plan, las pendientes se rechazan solas |
| `GET /planes/:anio/cambios` | plan.ver | Historial inmutable (RF-19): `{datos:[{id, ocurridoEn, nombreActor, rolActor, accion, objeto, antes, despues, motivo, faseBorrador, solicitudCambioId}], pagina, tamanoPagina, total}`, de lo más reciente a lo más antiguo y, dentro de una misma operación, en el orden en que se escribió (`secuencia`). `?fase=borrador\|formal` separa lo hecho antes y después de la aprobación. `?formato=csv` descarga todo el historial filtrado, con BOM para Excel y las fórmulas neutralizadas; el `.xlsx` llega con T-413 |
| `GET /planes/:anio/capacidad` | plan.ver | `{supuestos, calculada: {bruta, capacitacion, administracion, reserva, disponibles, porPersona}, integrantes[{codigo, nombre, porDestino, total, capacidad, diferencia, horasSeguimiento, horasInformes}], uso[{destino, horas, fraccionDisponible}], totalAsignado, diferenciaConDisponibles}`. Reproduce el Excel (ADR-029): la capacitación es por persona y la administración y la reserva se calculan sobre la capacidad bruta y se **redondean a la decena** |
| `PUT /planes/:anio/horas-adicionales` | plan.editar_matriz | `[{integranteId, horasSeguimiento, horasInformes}]` (solo en borrador; actualiza los que se listan) |
| `GET /planes/:anio/exportar?formato=xlsx\|pdf` | plan.ver | Exporta el PAAR (RF-22). `xlsx` (por defecto) es el libro completo con las hojas del archivo de ejemplo —Portada, Matriz riesgos, Trabajos, Cronograma, Recursos, Carga por persona e Indicadores— y se puede volver a importar; `pdf` es el resumen ejecutivo para el órgano aprobador. Toda celda de texto pasa por el filtro anti-fórmulas. Queda `plan.exportado` en la bitácora |
| `GET /planes/:anio/indicadores` | plan.ver | Los indicadores activos con su valor: `[{clave, nombre, criterio, operador, meta, tipo, valor\|null, cumple\|null, detalle\|null, sinDato\|null}]`. Automáticos: `cumplimiento` = ejecutados / vigentes del año; `cobertura` = unidades del nivel más alto con un trabajo ejecutado / unidades de ese nivel; `desviacion_horas` = \|reales − planificadas\| / planificadas sobre lo ejecutado. Sin dato, con el motivo en `sinDato`: `sin_base` (nada que medir), `sin_calculo` (`normativas_a_tiempo`: aún no se registran fechas de entrega), `requiere_informes` e `requiere_hallazgos` (Hito 5), `sin_registro` (manual sin valor) |
| `PUT /planes/:anio/indicadores/:clave` | plan.editar_matriz | `{valor}` de un indicador **manual** → `204`; uno automático: `400 clave: NO_EDITABLE`; inexistente o inactivo: `404`. Deja renglón de historial y de bitácora; se puede registrar en cualquier estado del plan |
| `GET /planes/:anio/exportar?formato=xlsx\|pdf` | plan.ver | El PDF es el resumen para el órgano aprobador |

**Importación (dos pasos)**

| Método y ruta | Descripción |
|---|---|
| `POST /importaciones/plan` (multipart: `archivo` hasta 5 MB, `anio`, `modo=completo\|actividades`) | plan.editar_borrador. Analiza el archivo (`.xlsx` por su contenido, o CSV con `;`, `,` o tabulador) y devuelve `200 {datos}`: `{importacionId, modo, anio, nombreArchivo, planExiste, unidades[{codigo, nombre, impacto, probabilidad, puntaje, esNormativa, existe}], actividades[{tipo, codigoUnidad, nombre, meses[], textoPeriodo, horas[{codigo, horas}], totalHoras, repetida}], advertencias[{codigo, mensaje, hoja, fila, omitida}], filasCronograma, resumen{unidades, actividades, horasTotales, sinMeses, repetidas, omitidas, trae}}`. No guarda nada del plan: la vista previa queda en `importaciones` y vence en 24 horas. `422 ARCHIVO_NO_LEGIBLE` si no es Excel ni CSV, `422 ARCHIVO_MUY_GRANDE`, `404` si el modo `actividades` no tiene plan, `422 PLAN_BLOQUEADO` si el plan ya no es borrador |
| `POST /importaciones/:importacionId/confirmar` | `{anioDestino, estrategia: 'agregar'\|'omitir_repetidas'}` → `200 {anio, planCreado, unidadesCreadas, unidadesOmitidas, actividadesCreadas, actividadesOmitidas}`. Solo la persona que subió el archivo (los demás reciben `404`) y una sola vez (`409`). En modo `completo` sin plan de ese año crea el plan (origen `importacion:<archivo>`, con los supuestos, el contexto, los objetivos y las horas de seguimiento e informes del libro; exige `plan.crear`); con plan en borrador solo agrega las unidades que faltan y los trabajos. `omitir_repetidas` deja el trabajo que ya estaba (misma unidad, tipo y nombre). `422 IMPORTACION_VACIA`. Un solo renglón en el historial del plan («plan.importado») y en la bitácora |
| `GET /importaciones/plantillas/actividades.csv` | Plantilla con las columnas `Código;Trabajo;Objetivo;Periodo` y una columna `<código> (h)` por integrante activo del equipo |

### 4.5 Informes y papeles de trabajo

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /informes` | según rol | Filtro por estado y origen |
| `POST /informes` | informe.crear | `{codigo?, asunto, origen, actividadId?}` → `201 {id, codigo}`. Sin `codigo`, se genera con el patrón del origen; un código repetido responde `400 codigo: DUPLICADO`. Crea la carpeta en el NAS (si no hay NAS configurado queda sin carpeta). Quien lo crea es el dueño |
| `GET /informes/:id` | informe.ver | Detalle con `dueno`, `papelesTrabajo` (solo para el equipo de auditoría), `reunionCierre`, `distribuciones`, `preparacion` y `acciones` (qué puede hacer quien consulta) |
| `PATCH /informes/:id` | informe.editar_borrador | `{asunto?, actividadId?, version}` → `204`. Solo el dueño y solo en borrador o devuelto (`409 CONFLICTO_VERSION` si la versión cambió) |
| `DELETE /informes/:id` | informe.eliminar_borrador | `{motivo}` → `204`. Solo el dueño, en borrador o devuelto. Borra en cascada lógica sus hallazgos y deja el motivo en la bitácora |
| `POST /informes/:id/enviar-revision` · `/retirar` | informe.enviar_revision · informe.retirar | Solo el dueño y solo si es un Auditor; los informes de la Jefatura no pasan por revisión. Retirar devuelve el informe a borrador |
| `POST /informes/:id/devolver` | informe.devolver | `{nota}` → el informe queda `devuelto` con la observación |
| `GET /informes/:id/preparacion` | informe.ver | `{papelesRevisados, papelesTotal, reunionCierre, listo, faltantes[]}` |
| `POST /informes/:id/emitir` | informe.emitir | `204`. `422 INFORME_NO_LISTO` con `detalles.faltantes` (`papeles`, `reunion_cierre`) si falta algo. Crea las distribuciones y las encuestas |
| `POST /informes/:id/revertir-emision` | informe.revertir_emision | `{motivo}` → `204`; el informe vuelve a borrador. `422 INFORME_CON_ACTIVIDAD` si algún responsable ya actuó |
| `PUT /informes/:id/reunion-cierre` | informe.registrar_reunion_cierre | `{realizadaEl, numeroActa, asistentes, respuestaEscrita}` |
| `POST /informes/:id/acuse` | informe.dar_acuse | `204`. Acuse de Gerencia o del órgano aprobador (según el rol), solo con el informe emitido; repetirlo no cambia nada. Queda en la bitácora |
| `GET /informes/:id/papeles-trabajo` · `POST` (multipart `archivo`, uno o varios, o JSON `{nombre, url}`) | informe.ver · papel_trabajo.subir | `POST` → `201 {ids}`. Solo el dueño o la Jefatura, y mientras el informe no esté emitido. Errores: `422 TIPO_ARCHIVO_NO_PERMITIDO`, `ARCHIVO_MUY_GRANDE`, `DOMINIO_URL_NO_PERMITIDO`, `ALMACENAMIENTO_NO_DISPONIBLE`. Un nombre repetido se guarda como `nombre (2).ext` |
| `POST /papeles-trabajo/:id/revisar` | papel_trabajo.revisar | Visto bueno → `204` (repetirlo no cambia nada). `403 VIOLACION_SEGREGACION` si el revisor subió el papel, salvo en un informe de la Jefatura |
| `DELETE /papeles-trabajo/:id` | papel_trabajo.quitar | `422 PAPEL_YA_REVISADO` si tiene visto bueno |
| `GET /informes/:id/encuesta` · `POST /encuestas/:id/responder` | encuesta.responder | `GET` → `[{id, area, respondida}]` de las áreas de las que la persona es titular o suplente. `POST` `{claridad, utilidad, conducta (1 a 5), comentario?}` → `204`; una encuesta ajena responde `404` y una ya respondida, `409 TRANSICION_INVALIDA`. El resultado agregado y anónimo llega en `encuesta` del detalle del informe, solo para el equipo de auditoría |

### 4.6 Hallazgos

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /hallazgos` | según alcance | Filtros: `estado`, `alerta` (`sin_plan`, `en_plazo`, `por_vencer`, `vencido`, `cerrado`), `origen`, `informeId`, `cargoId` y `riesgo`. Cada fila trae su `alerta` y las `acciones` (`editar`, `eliminar`) de quien consulta. `?formato=csv` descarga todo lo filtrado (UTF-8 con BOM, abre en Excel); el `.xlsx` llega con T-413 |
| `POST /hallazgos` | hallazgo.crear | `{informeId, titulo, condicion, criterio?, causaRaiz?, recomendacion?, riesgo, cargoId, entregable}` → `201 {id, codigo}`. Solo el dueño del informe y solo en borrador o devuelto (`409 TRANSICION_INVALIDA` si no). El código es `<código del informe>-<n>` |
| `GET /hallazgos/:id` | según alcance | Detalle con plan, riesgo asumido, reprogramaciones, entregable, evidencias, verificación y eventos (la bitácora del hallazgo: cada uno con quién, cuándo y sus `datos` de valores simples) |
| `GET /hallazgos/:id/accesos-evidencias` | hallazgo.ver (alcance en el servicio) | `[{id, evidencia: {id, nombre, version}, usuario, ocurridoEn, ip}]`, de la apertura más reciente a la más antigua (hasta 200), incluidas las evidencias ya quitadas. Solo el equipo de auditoría; quien ve el hallazgo pero no es de auditoría recibe `[]` y quien no lo ve, `404` |
| `PATCH /hallazgos/:id` · `DELETE` | hallazgo.editar / eliminar | `PATCH {…campos, version}` → `204` (sin cambios reales no se toca nada); `DELETE {motivo}` → `204`, borrado lógico. Solo quien levantó el hallazgo. Informe en borrador o devuelto: libre. Informe emitido: solo si el hallazgo sigue en `esperando_respuesta` y se avisa por correo a los titulares y suplentes del área; si no, `422 HALLAZGO_CON_ACTIVIDAD`. Con el informe en revisión, `409 TRANSICION_INVALIDA` |
| `POST /hallazgos/:id/respuesta` | hallazgo.responder | `{postura: 'acepta', accion, ejecutor, fechaPropuesta}`, `{postura: 'discrepa', argumento}` o `{postura: 'asume_riesgo', justificacion}` → `200 {requiereJefatura, fechaLimite}`. Solo el titular o suplente vigente del área, con el informe emitido y el hallazgo en `esperando_respuesta` o `plan_devuelto` (un hallazgo ajeno responde `404`; otro estado, `409 TRANSICION_INVALIDA`; fecha de hoy o anterior, `422 FECHA_NO_FUTURA`). `requiereJefatura` es `true` si la fecha supera el plazo máximo, que se cuenta **desde el día de la respuesta**. Una respuesta nueva reemplaza al plan devuelto |
| `POST /hallazgos/:id/plan-accion/aprobar` · `/devolver` | plan_accion.aprobar | `204`; `{nota}` al devolver. El servicio decide el nivel: en `plan_por_aprobar_auditor` solo el auditor dueño (SoD-3); si el plan excede el plazo pasa a `plan_por_aprobar_jefatura` y lo aprueba la Jefatura; si el dueño es la Jefatura, aprueba una sola vez (SoD-5). Quien no corresponde al nivel recibe `403 PROHIBIDO`. Al aprobar, la fecha propuesta es la fecha compromiso |
| `POST /hallazgos/:id/discrepancia/mantener` · `/aceptar` | plan_accion.aprobar | `204`; `{nota}` en `mantener` (el hallazgo pasa a `plan_devuelto`); `aceptar` lo cierra como `desestimado` con `cerrado_el` de hoy. Solo el auditor dueño y solo en `discrepancia` |
| `POST /hallazgos/:id/riesgo-asumido/aprobar` · `/rechazar` | riesgo_asumido.aprobar | `204`. Solo la Gerencia (SoD-7). `aprobar` deja el hallazgo en `riesgo_asumido` (cerrado hoy, distinto de `completado`); `rechazar` `{motivo}` lo devuelve a `plan_devuelto` (`422 MOTIVO_REQUERIDO` sin motivo). Solo con el hallazgo en `riesgo_por_aprobar_gerencia`; si no, `409 TRANSICION_INVALIDA` |
| `POST /hallazgos/:id/riesgo-asumido/tomar-conocimiento` | riesgo_asumido.tomar_conocimiento | `{acta}` → `204`. Solo el órgano aprobador, una vez y después de la aprobación de la Gerencia; `422 ACTA_REQUERIDA` sin acta. El hallazgo sigue como `riesgo_asumido` y el riesgo pasa a `conocido` |
| `PATCH /hallazgos/:id/avance` | avance.actualizar | `{porcentajeAvance}` (entero de 0 a 100) → `204`. Solo el titular o suplente del área y con el hallazgo `en_curso` (`409 TRANSICION_INVALIDA` si no). Repetir el mismo valor no deja rastro |
| `POST /hallazgos/:id/evidencias` (multipart, varios `archivo`) o `{url, nombre}` | evidencia.subir | `201 {evidencias: [{id, version, sha256}]}`. Solo el área, con el hallazgo `en_curso` y el entregable `en_preparacion` o `devuelto`. Un nombre repetido (sin importar mayúsculas) es una versión nueva, sin borrar la anterior; la versión de una evidencia quitada no se reutiliza. En el NAS: `03_Evidencias/<código del hallazgo>/nombre.ext`, `nombre_v2.ext`… Errores: `TIPO_ARCHIVO_NO_PERMITIDO`, `ARCHIVO_MUY_GRANDE`, `DOMINIO_URL_NO_PERMITIDO`, `ALMACENAMIENTO_NO_DISPONIBLE` |
| `DELETE /evidencias/:id` | evidencia.subir | `204`, borrado lógico (el archivo se conserva). `422 EVIDENCIA_BLOQUEADA` si el entregable está aprobado; `409 TRANSICION_INVALIDA` si está en revisión |
| `GET /evidencias/:id/abrir` | autenticado (alcance en el servicio) | Abre una evidencia: descarga el archivo del NAS o redirige (`302`) al enlace de SharePoint, y **registra cada apertura** en `accesos_evidencia` (usuario, momento e IP). Quien no ve el hallazgo recibe `404` |
| `GET /archivos/:id` | autenticado (alcance en el servicio) | Descarga con `Content-Disposition: attachment`. Entrega los papeles de trabajo, solo al equipo de auditoría (registra `papel_trabajo.descargado` en la bitácora), y los archivos de evidencias a quien ve el hallazgo (registra `accesos_evidencia`). Lo demás responde `404` |
| `POST /hallazgos/:id/evidencias/enviar` · `/retirar` | evidencia.enviar | `204`. `enviar` exige al menos una evidencia (`422 EVIDENCIA_REQUERIDA`) y pasa el hallazgo a `evidencia_por_validar_auditor` y el entregable a `enviado`; `retirar` los devuelve a `en_curso` y `en_preparacion` mientras el auditor no revise |
| `POST /hallazgos/:id/evidencias/validar` · `/devolver` | evidencia.validar | `204`; `{nota}` al devolver. 1.er nivel: solo el auditor dueño y solo con el hallazgo en `evidencia_por_validar_auditor` (otro auditor o la Jefatura ajena, `403 PROHIBIDO`; otro estado, `409 TRANSICION_INVALIDA`). `validar` cierra el hallazgo como `completado` si es de riesgo medio o bajo, o si el dueño es la Jefatura (SoD-5); si es de riesgo alto lo pasa a `evidencia_por_aprobar_jefatura`. `devolver` deja el entregable `devuelto` con la observación y el hallazgo `en_curso` |
| `POST /hallazgos/:id/cierre/aprobar` · `/devolver` | evidencia.aprobar_cierre | `204`; `{nota}` al devolver. 2.º nivel (riesgo alto): solo la Jefatura y solo con el hallazgo en `evidencia_por_aprobar_jefatura`; el auditor dueño no puede (SoD-4). `aprobar` deja el hallazgo `completado` (avance 100 %, `cerrado_el` de hoy) y programa la verificación posterior a `dias_verificacion_posterior` días |
| `POST /hallazgos/:id/reprogramaciones` | reprogramacion.solicitar | `{fechaNueva, motivo}` → `200 {nivel}` (`auditor`, `jefatura` o `gerencia`: quién la aprobará). Solo el titular o suplente del área, con el hallazgo `en_curso`. `422 REPROGRAMACION_PENDIENTE` si ya hay una sin resolver, `422 FECHA_NO_FUTURA` si la fecha es de hoy o anterior y `400 fechaNueva: FECHA_NO_POSTERIOR` si no supera la fecha compromiso vigente |
| `POST /reprogramaciones/:id/aprobar` · `/rechazar` | reprogramacion.aprobar | `204`; `{nota?}`, obligatoria al rechazar (`422 MOTIVO_REQUERIDO`). Solo quien corresponde al nivel de la solicitud (`403 PROHIBIDO` para cualquier otro rol): 0 reprogramaciones previas, el auditor dueño; 1, la Jefatura; 2 o más, la Gerencia. Al aprobar, la fecha compromiso pasa a la fecha nueva, suma una reprogramación y la **fecha original se conserva** |
| `POST /hallazgos/:id/verificacion` | verificacion.registrar | `{resultado: 'confirmada'\|'reincidente', nota?}` → `200 {hallazgoNuevo: {id, codigo} \| null}`. Solo el auditor dueño, con el hallazgo `completado` y una verificación programada sin resultado (`409 TRANSICION_INVALIDA` si no); se puede registrar antes del vencimiento. `reincidente` exige `nota` con lo encontrado (`422 MOTIVO_REQUERIDO`) y crea el hallazgo `<código>-R` (`-R2`, `-R3`… si ya existía): mismo informe y área, riesgo alto, `esperando_respuesta`, vinculado al original (`reincidenciaDe`), y avisa por correo al responsable. El detalle del hallazgo trae `verificacionPosterior` con `vencida`, `resultado`, `nota` y `hallazgoNuevo` |
| `POST /hallazgos/:id/reabrir` | hallazgo.reabrir | `{motivo}` → `204`. Solo el auditor dueño, con el hallazgo `completado` y sin verificación posterior ya registrada (`409 TRANSICION_INVALIDA`). Vuelve a `en_curso`, el entregable queda `devuelto` con el motivo y se descarta la verificación programada |

### 4.7 Cargos, titulares y suplencias

Todas las rutas cuelgan de `/administracion` y exigen `sistema.administrar`, y no tiene rutas públicas: el cambio de responsable no pide aceptación (ADR-090). **Las áreas solo relacionan** (ADR-071): el titular, el titular nuevo y el suplente se envían **solo como `usuarioId`** (obligatorio) y deben ser una **cuenta activa con el rol de Auditado y con correo** (`422 PERSONA_NO_ES_AUDITADO`); el jefe se envía como `jefeUsuarioId` (cuenta activa con correo, de cualquier rol; `422 JEFE_NO_VALIDO`). El nombre y el correo se toman siempre de la cuenta y se escriben solo al crear o editar a la persona: así los avisos no pueden ir a un correo distinto del de la cuenta (el alcance del Auditado se calcula por `usuario_id`), y al cambiar el nombre o el correo de una persona se actualizan su área, sus suplencias en curso y los cargos que jefatura. Un cuerpo con `nombre` y `correo` sin `usuarioId` responde `400`.

| Método y ruta | Descripción |
|---|---|
| `GET /administracion/cargos` | `[{id, area, denominacion, aliasCorreo, nombreJefe, correoJefe, origen (`directorio` o `local`, ADR-088), version, titular{id, nombre, correo, desde}, suplencias[{id, nombre, correo, desde, hasta, estado}], hallazgosAbiertos, hallazgosTotales}]`. `suplencias` trae las vigentes y las próximas |
| `GET /administracion/cargos/areas-sugeridas` | `[{id, nombre, denominacion, descripcion, existe}]` ordenado. Catálogo de áreas habituales (ADR-069); `existe` es `true` si algún cargo vigente tiene, como **área o como puesto**, el nombre de la sugerencia o el de su puesto (sin mayúsculas ni tildes y con «jefa» igual a «jefe»): «Jefatura de TI», con puesto «Jefe de Tecnología», cubre «Tecnología de la Información» |
| `POST /administracion/cargos` | `{area, denominacion?, aliasCorreo?, jefeUsuarioId?, titular?{usuarioId, desde}}` → `201 {id}`. `409 DUPLICADO` si el área ya existe, aunque cambien mayúsculas, tildes o espacios («Tesorería» = «TESORERIA»); si existía eliminada, se reactiva |
| `PATCH /administracion/cargos/:id` | `usaParaHallazgos?` (ADR-086) activa o apaga el área para hallazgos. Campos del alta (sin `titular`; `jefeUsuarioId: null` quita al jefe y, si no se envía, el jefe no cambia) más `version` → `204`. `409 CONFLICTO_VERSION` |
| `DELETE /administracion/cargos/:id` | `{motivo}` → `204`. Solo áreas locales. Se puede eliminar aunque tenga responsable o suplencias: el responsable actual termina hoy, las suplencias terminan y el historial se conserva. `422 CARGO_DEL_DIRECTORIO`; `422 CARGO_CON_HALLAZGOS` si el área tuvo alguna vez hallazgos (vigentes, cerrados o eliminados lógicamente), porque nunca se elimina un área con hallazgos (ADR-090) |
| `POST /administracion/cargos/:id/cambio-titular/previsualizar` | `{usuarioId, desde}` → asunto, destinatarios, copia y hallazgos abiertos que se traspasan. No cambia nada |
| `POST /administracion/cargos/:id/cambio-titular` | Mismo cuerpo → `204`. El titular anterior queda hasta el día previo; los hallazgos abiertos pasan a la persona nueva (`hallazgos.titular_id`) y cada uno recibe el evento `titular_cambiado`; los cerrados conservan al anterior; se encola un aviso sin enlace ni aceptación (Jefatura, auditores y jefe del cargo van en copia) y se registra `cargo.titular_cambiado` |
| `POST /administracion/cargos/:id/suplencias` | `{usuarioId, desde, hasta}` → `201 {id}`. `422 PERIODO_INVALIDO` si `hasta < desde`; `422 SUPLENCIA_SOLAPADA` si comparte algún día con otra vigente |
| `DELETE /administracion/suplencias/:id` | → `204`. Termina la suplencia sin borrarla (queda el historial); `404` si ya terminó |

### 4.10 Bitácora del sistema

| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /bitacora?accion=&actor=&entidad=&desde=&hasta=&pagina=&tamanoPagina=&formato=json\|csv` | bitacora_sistema.ver (solo Administrador, ADR-075) | Registros del más reciente al más antiguo, con filtros (la acción y la persona por coincidencia parcial; `desde` y `hasta` son días de negocio inclusivos). `csv` descarga todo lo filtrado (hasta 50 000 filas, separador `;`, BOM UTF-8; ADR-075) y registra `bitacora.exportada`. Fecha inválida → `400` |
| `GET /bitacora/acciones` | bitacora_sistema.ver | Las acciones distintas que existen, para el filtro |
| `GET /bitacora/verificar` | bitacora_sistema.ver | Recorre la cadena de hashes: `{valida, revisadas, idRoto}` |

### 4.8 Tablero y reportes

| Método y ruta | Descripción |
|---|---|
| `GET /tablero?origen=INF\|INT` | tablero.ver | Dashboard gerencial (RF-80). `200 {datos}` con: `indicadores` (seis, en este orden: `abiertos`, `vencidos`, `cumplimiento_fechas`, `paar_a_la_fecha`, `decisiones_estancadas`, `riesgos_por_conocer`; cada uno con `valor`, `unidad` (`cantidad` o `porcentaje`), `meta` y `operador` (de `definiciones_indicador`, RF-94; `null` si no tiene), `semaforo` (`verde`, `amarillo`, `rojo`, `sin_meta`, `sin_dato`), `anterior`, `anteriorEl` y `variacion`: frente a hace 30 días en los hallazgos abiertos (se reconstruyen con las fechas guardadas) y frente a la última fotografía mensual (`instantaneas_indicador`, ADR-049) en los demás; `null` si no hay con qué comparar, `atencion` y `base {parte, total}`), `serieAbiertos` (al cierre de cada uno de los últimos 6 meses: `abiertos` y `vencidos`, ADR-103), `decisiones` (los que esperan una decisión interna: `total`, `estancados`, `umbralDias`, `masAntiguoDias` y el detalle por estado), `porCargo` (las 12 áreas con más vencidos), `antiguedad` (vencidos en tramos `1_30`, `31_60`, `61_90`, `mas_90`), `paar` (avance del plan del año frente a lo que ya debía estar terminado, con los trabajos atrasados; `null` sin un plan aprobado o enviado), `riesgosAsumidos` `accion` (`criticos` y `proximos`: hasta 8 filas y su `total`; ADR-055), `porInforme` (cerrados, vencidos y en curso por informe con algo pendiente), `cobertura` (unidades por nivel de riesgo del PAAR: ejecutadas, programadas y sin trabajo; `null` sin plan), `distribucion` (cartera en `enPlazo`, `porVencer`, `vencidos`, `sinPlan` y `cerrados`), `acuses` (`total`, `pendientes` y `masAntiguoDias` de las distribuciones de informes emitidos), `informesEnProceso` (borradores, en revisión y devueltos con la edad del más antiguo por etapa; `null` salvo para Auditoría y Jefatura) y `satisfaccion` (promedios de 1 a 5; `null` con menos de 3 respuestas). Cuenta los hallazgos de los informes **emitidos**; las alertas salen de la misma regla que `GET /hallazgos`. `origen` inválido → `400` |
| `GET /reportes/informes` | informe.ver | Los informes **emitidos** que la persona puede reportar, el más reciente primero: `200 {datos: [{id, codigo, asunto, origen, emitidoEn, hallazgos}]}` |
| `GET /reportes/informes/:id?formato=json\|xlsx\|pdf` | informe.ver | Reporte de seguimiento de un informe emitido (RF-81). `json` (por defecto) → `200 {datos}` con `organizacion`, `objetivo`, `informe`, `periodo {desde, hasta, dias}`, `indicadores` (total, abiertos, cerrados, vencidos, por vencer, sin plan, avance promedio, reprogramados 2 o más veces, decisiones estancadas y el cumplimiento de fechas con su meta, operador y semáforo), `umbralDias`, `porRiesgo`, `porArea`, `hallazgos` (los vencidos primero), `resumen`, `conclusiones` y `recomendaciones` (cada frase la produce una regla explícita sobre las cifras; ver ADR-047). `xlsx` y `pdf` descargan el archivo (`Content-Disposition: attachment`, `Cache-Control: private, no-store`) y registran `reporte.exportado` en la bitácora. Un informe en borrador, inexistente o fuera del alcance → `404`; `formato` inválido → `400`. Nunca incluye la encuesta de satisfacción (Q-05) |
| `GET /reportes/vencidos?formato=json\|xlsx\|pdf` | tablero.ver | Vencidos y escalamiento (R4). `200 {datos}` con `indicadores`, `umbrales` (`escalamientoDias` de la regla `escalamiento_vencido`, `organoDias` 90 y `decisionDias`), `tramos`, `porArea`, `vencidos` (cada uno con `diasVencido`, `nivel` `area\|escalar\|organo`, `responsable` y `accion`), `verificaciones` vencidas, `enEspera` (decisiones internas estancadas), `resumen`, `conclusiones` y `recomendaciones` por reglas. Solo hallazgos de informes emitidos y dentro del alcance. `xlsx` y `pdf` (A4 horizontal) descargan el archivo y registran `reporte.exportado` |
| `GET /reportes/paar/:anio?mes=1..12&formato=json\|xlsx\|pdf` | plan.ver | Resumen mensual del PAAR (R3). Sin `mes`, el actual (o 12 / 1 si el año es pasado / futuro). `200 {datos}` con `avance` (a la fecha, contra la meta del indicador `cumplimiento`), `atrasadas`, `delMes`, `proximas` (empiezan en los 2 meses siguientes), `solicitudes` pendientes con su antigüedad, `obligatoriasSinTrabajo`, `porEstado` y las frases por reglas. Plan inexistente o fuera de alcance → `404`; `mes` fuera de rango → `400` |
| `GET /tablero/mi-area` | tablero.ver_mi_area (Auditado) | Panel de su propia área (ADR-067). `200 {datos}` con `areas` (sus cargos), `conteos` (`abiertos`, `vencidos`, `porVencer`, `sinPlan`, `completados`, `riesgosAsumidos`; la misma regla de alertas que `GET /hallazgos`), `porEstado` y `porRiesgo` (solo abiertos), `proximos` (hasta 8, por fecha compromiso, con `diasRestantes` negativo si ya vencieron), `porResponder` (hasta 8, del más antiguo, con `diasEsperando` desde la emisión del informe), `cumplimiento` (`completados`, `aTiempo`, `porcentaje`; `null` sin completados) y `reprogramaciones`. Solo hallazgos de informes emitidos de los cargos de los que la persona es titular o suplente; no trae cifras de otras áreas. Los demás roles reciben `403` |
| `GET /tablero/hallazgos?origen=INF\|INT` | tablero.ver | Vista de hallazgos del dashboard (ADR-051). `200 {datos}` con `distribucion` (ADR-103: `porEstado` y `porRiesgo`, con el total de hallazgos de informes emitidos en cada uno), `parametros` (días para responder, plazos de cierre por riesgo y meta de cumplimiento, de la configuración), `respuesta` (mediana de días por área), `cierre` (por riesgo, frente al plazo máximo), `cumplimiento` (por área y riesgo), `reprogramaciones`, `reincidencia`, `concentracion` (abiertos por área y riesgo) y `conclusiones` por reglas. Cada cifra trae `casos` y `suficiente` (3 casos o más); solo hallazgos de informes emitidos. `origen` inválido → `400` |
| `GET /resumen-informes?formato=json\|xlsx\|pdf` | Estado por informe |
| `GET /trimestral` · `GET /trimestral/:periodo` | tablero.ver. `periodo` es `AAAA-Qn`. La Jefatura ve también el borrador; los demás roles solo lo enviado o conocido (el borrador responde `404`). El detalle trae la `instantanea` (cifras congeladas): plan, indicadores, vencidos, reprogramaciones de 3.er nivel, riesgos asumidos, descargos aceptados, conclusiones y recomendaciones |
| `POST /trimestral` | trimestral.enviar. `{periodo}` → `201`. Genera el borrador de un trimestre ya cerrado (`422 TRIMESTRAL_NO_DISPONIBLE` si no terminó, `409 DUPLICADO`). Cada día a las 6:00 el trabajo `trimestral.generar` crea solo el del trimestre que cerró, desde su primer día hábil |
| `POST /trimestral/:periodo/recalcular` | trimestral.enviar → `204`. Solo un borrador (`409 TRANSICION_INVALIDA`) |
| `POST /trimestral/:periodo/enviar` | trimestral.enviar → `204`. Borrador → enviado, con aviso por correo al órgano aprobador y copia a la Gerencia |
| `POST /trimestral/:periodo/tomar-conocimiento` | trimestral.tomar_conocimiento, `{acta}` → `204`. Enviado → conocido |
| `GET /trimestral/:periodo/pdf` | tablero.ver. El informe en PDF, con las cifras congeladas |

### 4.9 Configuración de auditoría (`configuracion_auditoria.administrar`)

Solo la Jefatura de Auditoría lee y modifica (`configuracion_auditoria.administrar`). Todas las lecturas salen de `GET /configuracion/auditoria`; no hay `GET` por recurso. Los `PATCH` envían solo los campos que cambian (al menos uno) y los textos vacíos se guardan como `null`. Los recursos con columna `version` (integrantes, actividades normativas, indicadores y la fila de aprobación) exigen `version` en el cuerpo del `PATCH`; si otra persona se adelantó responde `409 CONFLICTO_VERSION` con `detalles.versionActual`. Los `PATCH` y `DELETE` responden `204`; los `POST` de alta, `201 {datos:{id}}`.

| Método y ruta | Cuerpo y respuesta |
|---|---|
| `GET /configuracion/auditoria` | Organización, roles (con cuántas personas los usan), equipo (con `conHoras`), escala, niveles, catálogo normativo, indicadores y aprobación y plazos |
| `PATCH /configuracion/organizacion` | Nombre, nombre corto, RUC (13 dígitos), ciudad, segmento, ente de control y cifras de referencia. No usa `version` |
| `POST` · `DELETE /configuracion/organizacion/logo` | `{nombreArchivo, tipoMime, contenidoBase64}` con PNG, JPG o SVG de hasta 400 KB (el contenido va en base64 dentro del JSON, no en *multipart*). Se valida la firma del archivo y se rechaza el SVG con scripts: `422 TIPO_ARCHIVO_NO_PERMITIDO` / `ARCHIVO_MUY_GRANDE`. Se guarda en `archivos` (`almacenamiento = 'bd'`) y el logo anterior se borra |
| `GET /configuracion/organizacion/logo` | Cualquier persona con sesión. Entrega la imagen con `ETag` y la política `default-src 'none'; sandbox`; `404` si no hay logo |
| `POST /configuracion/integrantes` · `PATCH`/`DELETE …/:id` | Alta `{nombre, puesto?, especialidad?, usuarioId?}`. El código lo asigna el servidor en la misma transacción: `A1`, `A2`… siguiendo la numeración libre; la Jefatura de Auditoría recibe `AI` si está libre. Con `usuarioId` la persona es una cuenta del directorio y nombre y cargo llegan del AD; sin él, es externo. El código no cambia después. `DELETE` con horas asignadas: `422 INTEGRANTE_CON_HORAS`; sin horas, también deja sin responsable a sus actividades normativas |
| `PUT /configuracion/escala-riesgo` | `{tamano: 3\|4\|5, impacto[{valor,nombre,criterio}], probabilidad[...], niveles?[...]}` → `{unidadesAjustadas}`. Exige los puntos 1…n de cada eje. Los `niveles` (opcionales) se validan con el tamaño nuevo y reemplazan a los actuales; sin ellos, los vigentes deben seguir siendo válidos. Si la escala baja, el impacto y la probabilidad de las unidades de los PAAR en **borrador** se acotan al nuevo máximo; los aprobados y enviados no se tocan |
| `PUT /configuracion/niveles-riesgo` | `[{nombre, desdePuntaje, color, frecuenciaAuditoria}]` → `422 NIVELES_RIESGO_INVALIDOS` con `detalles.problemas[]` (`UMBRAL_REPETIDO`, `UMBRAL_FUERA_DE_RANGO` si no está entre 1 y n², `FALTA_UMBRAL_INICIAL` si ninguno empieza en 1, `NOMBRE_REPETIDO`, `SIN_NIVELES`) |
| `POST` · `PATCH`/`DELETE /configuracion/actividades-normativas[/:id]` | `{nombre, periodicidad?, horasSugeridas?, integranteResponsableId?}`; `PATCH` también `activa` |
| `POST` · `PATCH`/`DELETE /configuracion/indicadores[/:id]` | El alta crea un indicador manual con clave `personalizado_<n>`. En los automáticos solo se cambian nombre, criterio, meta y `activo` (su `operador` es fijo: `400 operador: NO_EDITABLE`); `DELETE` solo en los manuales (`409` en los automáticos) |
| `PATCH /configuracion/aprobacion` | Órgano, firmas, fecha límite (`dd/mm` real; `''` la deja vacía), plazos por riesgo, días por vencer y de verificación, patrones de código de informe (`{aaaa}` y `{n}` obligatorio; los dos tipos no pueden repetir patrón: `PATRON_REPETIDO`) y años de retención |
| `PATCH /configuracion/roles/:clave` · `POST /configuracion/roles` · `DELETE /configuracion/roles/:clave` | `POST {nombre, descripcion?, claveRolBase}` → `201 {clave}` (la clave es `personalizado_<n>`; no se puede basar en `administrador`). `PATCH {nombre?, descripcion?, version}` → `204` (solo cambia el texto, nunca los permisos). `DELETE` → `204`; `422 ROL_BASE_NO_ELIMINABLE` en los seis roles base y `422 ROL_EN_USO` si tiene personas o es copia de una regla de alerta. `409 DUPLICADO` si el nombre ya existe |

Cada cambio corre en una transacción y registra `configuracion.actualizada` en `bitacora` (entidad y `entidad_id`) con **solo los campos que cambiaron**, su valor anterior y el nuevo.

### 4.10 Administración del sistema (`sistema.administrar`)

Las rutas marcadas con **(R)** exigen reautenticación reciente (`403 REAUTENTICACION_REQUERIDA`; se confirma con `POST /autenticacion/reautenticar`, que vale 10 minutos).

| Método y ruta | Notas |
|---|---|
| `GET /administracion/usuarios` · `GET /administracion/roles` | Lista de personas `{id, nombreUsuario, nombreCompleto, correo, origenAutenticacion ('local'\|'ldap'), rol{clave,nombre,claveBase}, activo, bloqueado, dobleFactorInscrito, requiereDobleFactor, sinContrasena, ultimoIngresoEn, areas, atributosDirectorio, sincronizadoEn, editable, version}` y roles disponibles. `areas` son los nombres de las áreas de las que la persona es titular hoy. `atributosDirectorio` (`{cargo, departamento, telefono, oficina}`) y `sincronizadoEn` solo tienen valor en las cuentas `ldap`. `editable` es `true` solo para las cuentas `local` |
| `POST /administracion/usuarios/sincronizar-directorio` | Sincroniza ahora las personas del directorio activo (botón «Sincronizar desde AD»). Sin cuerpo → `200 {creadas, actualizadas, desactivadas, reactivadas, conflictos[], avisosCambioResponsable, sincronizadoEn}`. Las cuentas `ldap` siguen al directorio: se crean las nuevas (rol Auditado, sin área), se actualizan sus datos y atributos, y se inactivan las que el directorio deshabilita o ya no trae (se cierran sus sesiones). Una cuenta local con el mismo nombre no se toca y va en `conflictos`. Si la persona inactivada tenía hallazgos abiertos en su área o actividades normativas, se avisa a la Jefatura y a quien levantó cada hallazgo para cambiar el responsable. `422 DIRECTORIO_NO_HABILITADO`, `422 SINCRONIZACION_EN_CURSO`. Si el directorio no responde, no da de baja a nadie y responde con error. La misma sincronización corre cada `minutosSincronizacion` (cada 5 minutos se revisa si ya toca) |
| `POST /administracion/usuarios` | Permiso `usuarios.crear_local` (Administrador y Jefatura de Auditoría). `{nombreUsuario, nombreCompleto, correo, rol (por defecto `usuario`; `auditado` se rechaza: lo da el área que responde, ADR-099), `areaPertenenciaId` (obligatorio), cargo, telefono, oficina, requiereDobleFactor?, cargoId?, areaSugeridaId?}` → `201 {id}`. `cargo`, `telefono` y `oficina` son obligatorios en una cuenta local, con los mismos datos que trae el directorio activo; se guardan en `atributos_directorio` (ADR-098). Sin ellos responde `400 ERROR_VALIDACION` con `campos`. La Jefatura no puede crear cuentas de Administrador: `403 VIOLACION_SEGREGACION`. Queda registrada quién la creó (`usuarios.creado_por` y `bitacora.actor_id`). La cuenta siempre es `local`: las del directorio activo no se crean a mano, llegan con la sincronización. Un Auditado debe tener área (ADR-075). `cargoId` (solo con el rol de Auditado y un área sin titular vigente) o `areaSugeridaId` (un área del catálogo que aún no es cargo: se crea en la misma transacción, ADR-072) deja a la persona como titular desde hoy, en la misma transacción, sin traspaso (no hay titular anterior ni hallazgos que pasar): `422 PERSONA_NO_ES_AUDITADO`, `422 CARGO_CON_TITULAR` si el área ya tiene titular (se cambia con «Cambiar titular») o `404` si no existe; en cualquier caso no se crea la cuenta. Registra `cargo.titular_asignado`. La persona recibe un correo con un enlace de 72 horas para definir su contraseña (el Administrador nunca la conoce). `422 METODO_NO_HABILITADO` si las cuentas locales no están habilitadas. `422 UN_ROL_POR_PERSONA` si el mismo nombre (sin tildes ni mayúsculas) ya tiene otro rol (SoD-1); `409 DUPLICADO` por usuario, correo o persona repetidos; `422 ROL_NO_EXISTE` |
| `PATCH /administracion/usuarios/:id` | `{nombreCompleto?, correo?, rol?, areaPertenenciaId?, cargo?, telefono?, oficina?, requiereDobleFactor?, auditorAdicional?, cargoId?, areaSugeridaId?, version}` → `204`. `cargo`, `telefono` y `oficina` cambian solo los datos de la cuenta local (no pueden quedar vacíos). Solo cuentas `local`: en una cuenta del directorio responde `422 CUENTA_DEL_DIRECTORIO`. Cambiar el rol cierra las sesiones de la persona. `cargoId` suma un área sin titular a las que ya representa (mismos errores que en el alta: `PERSONA_NO_ES_AUDITADO`, `CARGO_CON_TITULAR`). `auditorAdicional` (ADR-085) da o quita a la Jefatura el rol de auditora: `422 DOBLE_ROL_REQUIERE_JEFATURA` si la persona no es Jefatura, `422 DOBLE_ROL_NO_PERMITIDO` si la cooperativa no lo permite, `422 DOBLE_ROL_YA_ASIGNADO` si otra persona ya lo tiene. Solo lo asigna el Administrador (`sistema.administrar`). Si la persona deja la Jefatura, el rol adicional se quita. Registra `usuario.doble_rol_asignado` o `usuario.doble_rol_quitado` |
| `GET /administracion/usuarios/:id/responsabilidades` | `{areas[{cargoId, area, hallazgosAbiertos, obligatorio}], suplencias}`: las áreas de las que la persona es titular hoy (`obligatorio` si tienen hallazgos abiertos) y sus suplencias vigentes o próximas. Es lo que hay que resolver antes de la baja |
| `POST …/:id/deshabilitar` · `POST …/:id/habilitar` | `{motivo}` / sin cuerpo → `204`. Deshabilitar cierra las sesiones en la misma transacción. Una persona con áreas o suplencias vigentes o próximas no se desactiva: `422 TIENE_RESPONSABILIDADES` (con `detalles.areas` y `detalles.suplencias`), sin cambiar nada (ADR-097). `422 ACCION_SOBRE_SI_MISMO` y `422 ULTIMO_ADMINISTRADOR` impiden quedarse sin acceso |
| `POST …/:id/cerrar-sesiones` | → `200 {cerradas}` |
| `POST …/:id/restablecer-doble-factor` **(R)** | → `204`; la persona vuelve a registrar la aplicación al ingresar |
| `POST …/:id/enviar-enlace-contrasena` | → `204`; `422 CUENTA_NO_LOCAL` si la cuenta es de un directorio externo |
| `DELETE …/:id` **(R)** | `{motivo}` → `204`. Solo cuentas que nunca ingresaron ni dejaron registros; si no, `422 USUARIO_CON_HISTORIAL` |
| `GET/PUT /administracion/configuracion/smtp` | `PUT` **(R)** `{servidor, puerto, tls, usuario?\|null, contrasena?, remitente}`; sin `contrasena` se conserva la guardada, `usuario: null` quita la autenticación. La contraseña se guarda cifrada y no se devuelve nunca (`tieneContrasena`). El cambio rige de inmediato |
| `POST /administracion/configuracion/smtp/probar` | Mismo cuerpo más `correoPrueba?` → `{ok, mensaje}`; no guarda nada |
| `GET/PUT /administracion/configuracion/almacenamiento` | `PUT` **(R)** `{raiz, tamanoMaximoMb?, extensiones?, dominiosSharePoint?}`; la raíz debe ser una ruta completa |
| `POST /administracion/configuracion/almacenamiento/probar` | `{raiz}` → `{ok, mensaje}`: escribe, lee y borra un archivo de prueba |
| `GET/PUT /administracion/configuracion/autenticacion` | `GET` devuelve la configuración y `ldapTieneContrasena`, nunca los secretos. `PUT` **(R)** `{cuentasLocales, ldap{habilitado, url, starttls, baseBusqueda, filtroUsuario, filtroPersonas, minutosSincronizacion (5 a 10 080), cuentaServicioDn, verificarCertificado}, politicaDobleFactor, inactividadMinutos, ldapContrasenaServicio?}`: un secreto ausente se conserva y uno vacío se borra; habilitar un método incompleto → `400`; `422 AUTENTICACION_SIN_METODO` si no queda ningún método |
| `POST /administracion/configuracion/autenticacion/ldap/probar` | `{ldap, contrasenaServicio?, usuarioPrueba?}` → `{ok, mensaje}`: conecta, entra con la cuenta de servicio y, si se indica, busca a esa persona sin probar su contraseña. No guarda nada |
| `GET /administracion/reglas-alerta` · `PUT …/:clave` | `{habilitada, dias\|null, rolesCopia[], asuntoPlantilla, cuerpoPlantilla, version}` → `204`; `422 ROL_COPIA_INVALIDO` |
| `GET /administracion/sistema` | Versión, zona horaria, migraciones, bandeja de salida (pendientes, fallidos, enviados en 24 h, último error), almacenamiento (acceso y espacio) y sesiones abiertas |
| `GET/PUT /administracion/configuracion/respaldos` | `PUT` **(R)** `{activo, hora 'HH:MM', conservarDiarios 1-365, conservarMensuales 0-120, carpeta\|null, cifrar, frase?}` → `204`. `GET` devuelve la configuración, `carpetaEfectiva`, `tieneFrase`, `herramientasDisponibles` y la versión de `pg_dump`; nunca la frase. `422 RESPALDO_SIN_FRASE` si se pide cifrar sin frase; `400` si la carpeta no es una ruta completa o no se puede escribir en ella |
| `GET /administracion/respaldos` · `POST /administracion/respaldos` | `GET` lista los últimos 100 `{id, iniciadoEn, terminadoEn, origen, estado, archivo, tamanoBytes, sha256, cifrado, incluyeConfiguracion, error, eliminado, solicitadoPor}`. `POST` hace un respaldo ahora y responde `201` con el registro al terminar. `422 RESPALDO_EN_CURSO`, `RESPALDO_HERRAMIENTA_NO_ENCONTRADA`, `RESPALDO_FALLIDO` (el motivo queda en `error`) |
| `POST /administracion/respaldos/:id/verificar` | → `200 {huellaCorrecta, contenidoLegible, detalle}`: recalcula el SHA-256 y comprueba con `pg_restore --list` (descifra a un archivo temporal si hace falta). `422 RESPALDO_NO_DISPONIBLE` si la retención ya lo borró |
| `POST /administracion/sistema/correo/reintentar` | Devuelve a la cola los correos fallidos → `{reencolados}` |
| `GET /revisiones-acceso/pendiente` | revision_acceso.certificar (Jefatura, SoD-6). `{periodo, certificada, usuarios[{id, nombreUsuario, nombreCompleto, rol, nombreRol, origen, dobleFactor, ultimoIngresoEn, inactivo}]}`: las cuentas activas del trimestre en curso; `inactivo` si no ingresan hace más de 90 días |
| `GET /revisiones-acceso` · `POST /revisiones-acceso` | `GET` lista las revisiones certificadas con quién y a quiénes se revocó. `POST {detalles:[{usuarioId, decision: 'mantener'\|'revocar'}]}` → `201 {id}`: una decisión por cada cuenta activa (`422 REVISION_INCOMPLETA`), una sola certificación por trimestre (`422 REVISION_YA_CERTIFICADA`), sin revocarse a sí misma (`ACCION_SOBRE_SI_MISMO`) ni al último Administrador (`ULTIMO_ADMINISTRADOR`). Los revocados se desactivan y se cierran sus sesiones |

La bitácora tiene su propia sección (§4.11 / T-308).

## 5. Ejemplo: responder un hallazgo

```http
POST /api/v1/hallazgos/7b1c…/respuesta
X-CSRF-Token: …
If-Match: 4
Content-Type: application/json

{ "postura": "acepta", "accion": "Revisar accesos trimestralmente", "ejecutor": "Carolina Ríos", "fechaPropuesta": "2027-06-30" }
```

```json
201 Created
{ "datos": { "estadoHallazgo": "plan_por_aprobar_auditor", "planAccionId": "e2…", "excedePlazo": true,
             "fechaMaxima": "2027-02-06", "requiereJefatura": true, "version": 5 } }
```
