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
| 401 `NO_AUTENTICADO` | Sin sesión o sesión vencida |
| 403 `PROHIBIDO` / `VIOLACION_SEGREGACION` / `CSRF_INVALIDO` | Sin permiso, violación de segregación o token CSRF ausente o inválido |
| 404 `NO_ENCONTRADO` | No existe o no está en el alcance del usuario (no se revela que existe) |
| 409 `TRANSICION_INVALIDA` / `CONFLICTO_VERSION` / `DUPLICADO` | Conflicto de estado o de datos |
| 422 *código de negocio* | Regla de negocio incumplida (ver §3) |
| 429 `LIMITE_EXCEDIDO` | Demasiadas peticiones |
| 500 `ERROR_INTERNO` | Error inesperado (sin detalles internos en la respuesta) |
| 503 `NO_INSTALADO` / `ACTUALIZACION_REQUERIDA` | Modo instalación o actualización pendiente |

## 3. Códigos de error de negocio (422)

| Código | Cuándo |
|---|---|
| `PLAN_VACIO` | Aprobar un plan sin actividades |
| `PLAN_BLOQUEADO` | Editar directamente un plan aprobado (use solicitudes) |
| `PLAN_ANIO_EXISTE` | Crear un plan para un año existente |
| `ACTA_REQUERIDA` | Aprobación o conocimiento sin número de acta |
| `MOTIVO_REQUERIDO` | Cambio a un plan aprobado, rechazo o devolución sin motivo |
| `INDEPENDENCIA_NO_DECLARADA` | Iniciar una actividad sin la declaración |
| `INFORME_NO_LISTO` | Emitir con papeles sin visto bueno o sin reunión de cierre (`detalles.faltantes[]`) |
| `INFORME_CON_ACTIVIDAD` | Revertir la emisión cuando un responsable ya actuó |
| `PAPEL_YA_REVISADO` | Quitar un papel con visto bueno |
| `PLAZO_EXCEDIDO` | Información: requiere 2.º nivel (no bloquea; la respuesta trae `requiereJefatura: true`) |
| `FECHA_NO_FUTURA` | Fecha propuesta igual o anterior a hoy |
| `EVIDENCIA_REQUERIDA` | Enviar a revisión sin evidencias |
| `EVIDENCIA_BLOQUEADA` | Quitar una evidencia aprobada |
| `REPROGRAMACION_PENDIENTE` | Ya existe una solicitud pendiente |
| `INTEGRANTE_CON_HORAS` | Quitar a un integrante con horas asignadas |
| `CARGO_CON_HALLAZGOS` | Eliminar un cargo con hallazgos |
| `NIVELES_RIESGO_INVALIDOS` | Umbrales repetidos, fuera de rango o con menos de 2 niveles |
| `UN_ROL_POR_PERSONA` | SoD-1 |
| `TIPO_ARCHIVO_NO_PERMITIDO` / `ARCHIVO_MUY_GRANDE` / `DOMINIO_URL_NO_PERMITIDO` | Subidas y enlaces |

## 4. Endpoints

En las tablas, *Permiso* indica la clave de `02_FLUJOS_DE_USUARIO.md`.

### 4.1 Instalación (solo en modo instalación; fuera de `/api/v1`)

| Método y ruta | Descripción |
|---|---|
| `GET /instalacion/requisitos` | Verifica la versión, el espacio, la escritura en la carpeta de datos y los puertos |
| `POST /instalacion/base-datos/probar` | `{servidor, puerto, baseDatos, usuario, contrasena, ssl}` → prueba la conexión y los privilegios |
| `POST /instalacion/base-datos/aplicar` | Crea los roles, el esquema y las migraciones. Respuesta: progreso por SSE en `GET /instalacion/progreso` |
| `POST /instalacion/organizacion` | Datos de la cooperativa (esquema `EntradaOrganizacion`) |
| `POST /instalacion/administrador` | `{nombreUsuario, nombreCompleto, correo, contrasena}`. Contraseña de 12 o más caracteres |
| `POST /instalacion/opcional` | SMTP y NAS, con prueba. Se pueden omitir |
| `POST /instalacion/finalizar` | Escribe `sigaud.configuracion.json` e `instalacion.bloqueo`, y reinicia en modo normal |
| `GET /instalacion/actualizacion` · `POST /instalacion/actualizacion/aplicar` | Actualización: respaldo previo y migraciones pendientes |

### 4.2 Autenticación

| Método y ruta | Cuerpo / respuesta |
|---|---|
| `GET /autenticacion/proveedores` | Métodos habilitados `{local, ldap, entra}` |
| `POST /autenticacion/ingreso` | `{nombreUsuario, contrasena}` → `200 {requiereDobleFactor: bool}` o sesión |
| `POST /autenticacion/doble-factor/verificar` | `{codigo}` (TOTP o código de recuperación) |
| `POST /autenticacion/doble-factor/inscribir` · `POST /autenticacion/doble-factor/confirmar` | QR (URI otpauth) y confirmación |
| `GET /autenticacion/entra/inicio` · `GET /autenticacion/entra/retorno` | OIDC *authorization code* + PKCE |
| `POST /autenticacion/salida` | |
| `GET /autenticacion/sesion` | `{usuario, rol, nombreRol, permisos[], tokenCsrf, organizacion}` |
| `POST /autenticacion/contrasena/olvido` · `POST /autenticacion/contrasena/restablecer` | Solo cuentas locales; respuesta idéntica exista o no el usuario |

### 4.3 Bandeja y notificaciones

| Método y ruta | Descripción |
|---|---|
| `GET /bandeja` | Pendientes del usuario: `[{tipo, titulo, subtitulo, tono, enlace, acciones[]}]` |
| `GET /notificaciones?noLeidas=true` · `POST /notificaciones/:id/leer` · `POST /notificaciones/leer-todas` | Campana |

### 4.4 PAAR

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /planes` | plan.ver | Lista de años con su estado |
| `POST /planes` | plan.crear | `{anio, origen: 'en_blanco'\|'copia'\|'importacion', copiarDesdeAnio?, importacionId?}` |
| `GET /planes/:anio` | plan.ver | Cabecera, contexto, capacidad y estado |
| `PATCH /planes/:anio` | plan.editar_matriz | Contexto, objetivos, brechas y capacidad (solo en borrador) |
| `DELETE /planes/:anio` | plan.eliminar_borrador | Solo en borrador |
| `POST /planes/:anio/aprobar` | plan.aprobar | `{acta}` |
| `POST /planes/:anio/anular-aprobacion` | plan.anular_aprobacion | `{motivo}` |
| `POST /planes/:anio/envio` | plan.registrar_envio | `{enviadoEl}` |
| `GET /planes/:anio/unidades` · `POST` · `PATCH /planes/:anio/unidades/:codigo` · `DELETE` | plan.editar_matriz | `PATCH` acepta `{impacto, probabilidad, ...}`. En el `GET` el puntaje y el nivel vienen calculados |
| `GET /planes/:anio/mapa-calor` | plan.ver | Matriz `escala × escala` con códigos y color |
| `GET /planes/:anio/actividades` | plan.ver | Incluye `cambioPendiente` y las solicitudes de alta pendientes (`pendiente: true`) |
| `POST /planes/:anio/actividades` | plan.editar_borrador | En plan aprobado responde `202` y crea una solicitud |
| `PATCH /planes/:anio/actividades/:id` | plan.editar_borrador | Ídem. En plan aprobado exige `motivo` |
| `DELETE /planes/:anio/actividades/:id` | plan.editar_borrador | Solo en borrador; en aprobado, use `cancelar` |
| `POST /planes/:anio/actividades/:id/meses` | plan.editar_borrador | `{mes, activo: bool}`: clic en el cronograma (solo en borrador) |
| `POST /planes/:anio/actividades/:id/iniciar` | actividad.iniciar | `{referenciaPrograma, cargoNotificadoId, independencia: true}` |
| `POST /planes/:anio/actividades/:id/iniciar/aprobar` · `/iniciar/devolver` | actividad.aprobar_programa | `{nota}` al devolver |
| `POST /planes/:anio/actividades/:id/cerrar` | actividad.cerrar | `{horasReales, informeId?, diasTrabajoCampo?}` |
| `POST /planes/:anio/actividades/:id/revertir-inicio` · `/reabrir` | actividad.iniciar | |
| `POST /planes/:anio/actividades/:id/reprogramar` · `/cancelar` | plan.solicitar_cambio | `{mesDestino, motivo}` / `{motivo}`; crean una solicitud o la aplican si es la Jefatura |
| `POST /planes/:anio/actividades/desde-catalogo` | plan.editar_borrador | `{actividadesNormativasIds[]}` |
| `POST /planes/:anio/listo` | plan.editar_borrador | Aviso "listo para revisión" a la Jefatura |
| `GET /planes/:anio/solicitudes-cambio` | plan.ver | |
| `POST /planes/:anio/solicitudes-cambio/:id/aprobar` · `/rechazar` | plan.resolver_cambio | `{motivo}` al rechazar |
| `GET /planes/:anio/cambios` | plan.ver | Historial; `?formato=xlsx` para exportar |
| `GET /planes/:anio/capacidad` | plan.ver | Capacidad, uso por destino y carga por persona (calculados) |
| `PUT /planes/:anio/horas-adicionales` | plan.editar_matriz | Horas de seguimiento e informes por integrante |
| `GET /planes/:anio/indicadores` · `PUT /planes/:anio/indicadores/:clave` | plan.ver / jefatura_auditoria | `PUT` solo para los manuales: `{valor}` |
| `GET /planes/:anio/exportar?formato=xlsx\|pdf` | plan.ver | El PDF es el resumen para el órgano aprobador |

**Importación (dos pasos)**

| Método y ruta | Descripción |
|---|---|
| `POST /importaciones/plan` (multipart: `archivo`, `modo=completo\|actividades`, `anio`) | Analiza el archivo y devuelve `{importacionId, unidades[], actividades[], advertencias[], filasCronograma}` sin guardar nada |
| `POST /importaciones/:importacionId/confirmar` | `{anioDestino, estrategia: 'agregar'\|'reemplazar'}`. Guarda los datos y registra el historial |
| `GET /importaciones/plantillas/actividades.csv` | Plantilla generada con las columnas del equipo configurado |

### 4.5 Informes y papeles de trabajo

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /informes` | según rol | Filtro por estado y origen |
| `POST /informes` | informe.crear | `{codigo?, asunto, origen, actividadId?}`. Sin `codigo`, se genera con el patrón del origen. Crea la carpeta en el NAS. Quien lo crea es el dueño |
| `GET /informes/:id` · `PATCH` · `DELETE` | informe.* | `PATCH` y `DELETE` solo en borrador o devuelto. `DELETE` borra en cascada lógica sus hallazgos |
| `POST /informes/:id/enviar-revision` · `/retirar` | informe.enviar_revision | Solo si el dueño es un Auditor; los informes de la Jefatura no pasan por revisión |
| `POST /informes/:id/devolver` | informe.devolver | `{nota}` |
| `GET /informes/:id/preparacion` | informe.ver | `{papelesRevisados, papelesTotal, reunionCierre, listo, faltantes[]}` |
| `POST /informes/:id/emitir` | informe.emitir | `422 INFORME_NO_LISTO` si falta algo |
| `POST /informes/:id/revertir-emision` | informe.revertir_emision | `{motivo}` |
| `PUT /informes/:id/reunion-cierre` | informe.registrar_reunion_cierre | `{realizadaEl, numeroActa, asistentes, respuestaEscrita}` |
| `POST /informes/:id/acuse` | informe.dar_acuse | Acuse de Gerencia o del órgano aprobador (según el rol) |
| `GET /informes/:id/papeles-trabajo` · `POST` (multipart o `{url}`) | papel_trabajo.subir | |
| `POST /papeles-trabajo/:id/revisar` | papel_trabajo.revisar | Visto bueno |
| `DELETE /papeles-trabajo/:id` | papel_trabajo.quitar | `422 PAPEL_YA_REVISADO` si tiene visto bueno |
| `GET /informes/:id/encuesta` · `POST /encuestas/:id/responder` | encuesta.responder | `{claridad, utilidad, conducta, comentario?}` |

### 4.6 Hallazgos

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /hallazgos` | según alcance | Filtros: `estado`, `alerta` (`sin_plan`, `en_plazo`, `por_vencer`, `vencido`, `cerrado`), `origen`, `informeId`, `cargoId` y `riesgo`; `?formato=xlsx` |
| `POST /hallazgos` | hallazgo.crear | Esquema `EntradaHallazgo` |
| `GET /hallazgos/:id` | según alcance | Detalle con plan, riesgo asumido, reprogramaciones, entregable, evidencias, verificación y eventos |
| `PATCH /hallazgos/:id` · `DELETE` | hallazgo.editar / eliminar | Reglas de RF-51 |
| `POST /hallazgos/:id/respuesta` | hallazgo.responder | `{postura: 'acepta', accion, ejecutor, fechaPropuesta}`, `{postura: 'discrepa', argumento}` o `{postura: 'asume_riesgo', justificacion}`. La respuesta incluye `requiereJefatura` |
| `POST /hallazgos/:id/plan-accion/aprobar` · `/devolver` | plan_accion.aprobar(_fuera_de_plazo) | `{nota}` al devolver. El servicio decide el nivel |
| `POST /hallazgos/:id/discrepancia/mantener` · `/aceptar` | plan_accion.aprobar | `{nota}` en `mantener` |
| `POST /hallazgos/:id/riesgo-asumido/aprobar` · `/rechazar` | riesgo_asumido.aprobar | `{motivo}` al rechazar |
| `POST /hallazgos/:id/riesgo-asumido/tomar-conocimiento` | riesgo_asumido.tomar_conocimiento | `{acta}` |
| `PATCH /hallazgos/:id/avance` | avance.actualizar | `{porcentajeAvance}` |
| `POST /hallazgos/:id/evidencias` (multipart, varios `archivo`) o `{url, nombre}` | evidencia.subir | Devuelve `sha256` y `version` por archivo |
| `DELETE /evidencias/:id` | evidencia.subir | `422 EVIDENCIA_BLOQUEADA` si el entregable está aprobado |
| `GET /archivos/:id` | según alcance | Descarga; registra el acceso en `accesos_evidencia` |
| `POST /hallazgos/:id/evidencias/enviar` · `/retirar` | evidencia.enviar | |
| `POST /hallazgos/:id/evidencias/validar` · `/devolver` | evidencia.validar | `{nota}` al devolver |
| `POST /hallazgos/:id/cierre/aprobar` · `/devolver` | evidencia.aprobar_cierre | 2.º nivel |
| `POST /hallazgos/:id/reprogramaciones` | reprogramacion.solicitar | `{fechaNueva, motivo}`. La respuesta trae `nivel` |
| `POST /reprogramaciones/:id/aprobar` · `/rechazar` | reprogramacion.aprobar | Valida que el aprobador corresponda al nivel |
| `POST /hallazgos/:id/verificacion` | verificacion.registrar | `{resultado: 'confirmada'\|'reincidente', nota}`. Con `reincidente` devuelve `hallazgoNuevoId` |
| `POST /hallazgos/:id/reabrir` | hallazgo.reabrir | `{motivo}` |

### 4.7 Cargos

| Método y ruta | Permiso |
|---|---|
| `GET /cargos` · `POST` · `PATCH /cargos/:id` · `DELETE` | sistema.administrar |
| `POST /cargos/:id/cambio-titular/previsualizar` | sistema.administrar (devuelve el correo de traspaso) |
| `POST /cargos/:id/cambio-titular` | `{nombre, correo, desde, usuarioId?}` |
| `GET /traspaso/:token` · `POST /traspaso/:token/confirmar` | Enlace público firmado, de un solo uso, con vencimiento de 15 días |
| `POST /cargos/:id/suplencias` · `DELETE /suplencias/:id` | `{nombre, correo, desde, hasta}` |

### 4.8 Tablero y reportes

| Método y ruta | Descripción |
|---|---|
| `GET /tablero?origen=` | Indicadores y series para los gráficos (según el alcance del rol) |
| `GET /resumen-informes?formato=json\|xlsx\|pdf` | Estado por informe |
| `GET /trimestral` · `GET /trimestral/:periodo` | |
| `POST /trimestral/:periodo/enviar` | trimestral.enviar |
| `POST /trimestral/:periodo/tomar-conocimiento` | trimestral.tomar_conocimiento, `{acta}` |
| `GET /trimestral/:periodo/pdf` | |

### 4.9 Configuración de auditoría (`configuracion_auditoria.administrar`)

| Método y ruta | Cuerpo |
|---|---|
| `GET /configuracion/auditoria` | Todo: organización, equipo, escala, niveles, catálogo normativo, indicadores, aprobación, plazos y roles |
| `PATCH /configuracion/organizacion` | Campos parciales; `POST /configuracion/organizacion/logo` (multipart, PNG/JPG/SVG ≤ 400 KB) |
| `GET/POST/PATCH/DELETE /configuracion/integrantes[/:id]` | `422 INTEGRANTE_CON_HORAS` |
| `PUT /configuracion/escala-riesgo` | `{tamano, impacto[{valor,nombre,criterio}], probabilidad[...]}`. Al cambiar el tamaño devuelve `{unidadesAjustadas}` |
| `PUT /configuracion/niveles-riesgo` | `[{nombre, desdePuntaje, color, frecuenciaAuditoria}]` → `422 NIVELES_RIESGO_INVALIDOS` |
| `GET/POST/PATCH/DELETE /configuracion/actividades-normativas[/:id]` | |
| `GET/POST/PATCH/DELETE /configuracion/indicadores[/:clave]` | `DELETE` solo en `personalizado_*` |
| `PATCH /configuracion/aprobacion` | Órgano, firmas, fecha límite, plazos, verificación y patrones de código |
| `PATCH /configuracion/roles/:clave` · `POST /configuracion/roles` · `DELETE /configuracion/roles/:clave` | Renombrar y crear roles a partir de `claveRolBase` |

Cada `PATCH`, `PUT` o `DELETE` registra `configuracion.actualizada` en `bitacora` con el antes y el después.

### 4.10 Administración del sistema (`sistema.administrar`)

| Método y ruta | Notas |
|---|---|
| `GET/POST/PATCH /administracion/usuarios[/:id]` · `POST /administracion/usuarios/:id/deshabilitar` · `/habilitar` · `/restablecer-doble-factor` · `DELETE` (solo sin historial) | SoD-1 |
| `GET/PUT /administracion/configuracion/smtp` · `POST /administracion/configuracion/smtp/probar` | La contraseña no se devuelve nunca (`tieneContrasena: true`) |
| `GET/PUT /administracion/configuracion/almacenamiento` · `POST /administracion/configuracion/almacenamiento/probar` | Escribe y borra un archivo de prueba |
| `GET/PUT /administracion/configuracion/autenticacion` · `POST /administracion/configuracion/autenticacion/ldap/probar` | |
| `GET/PUT /administracion/reglas-alerta[/:clave]` | |
| `GET /administracion/bitacora?desde&hasta&actor&accion&entidad` · `?formato=xlsx` | También `bitacora_sistema.ver` |
| `GET /administracion/bitacora/verificar` | Verifica la cadena de hashes |
| `GET /administracion/sistema` | Versión, migraciones, trabajos, bandeja de salida y disco |
| `GET /revisiones-acceso` · `POST /revisiones-acceso` | revision_acceso.certificar (Jefatura): `{detalles:[{usuarioId, decision}]}` |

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
