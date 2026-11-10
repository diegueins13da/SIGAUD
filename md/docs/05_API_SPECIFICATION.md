# 05 · Especificación de la API

## 1. Generalidades

- **Base:** `/api/v1`. JSON en UTF-8. Las fechas de negocio van en `YYYY-MM-DD` y las marcas de tiempo en ISO 8601 UTC.
- **Autenticación:**
  - cookie de sesión `sigaud_sid` con `HttpOnly`, `Secure` y `SameSite=Lax`;
  - en métodos que cambian datos, la cabecera `X-CSRF-Token`, que se obtiene en `GET /auth/session`.
- **Autorización:** cada endpoint declara su permiso (ver `02_USER_FLOWS.md` §2). Las reglas de alcance (por ejemplo, el auditado solo ve sus cargos) se aplican en el servicio.
- **Validación:** esquemas Zod de `packages/shared/src/schemas/*`, los mismos que usa la interfaz.
- **Concurrencia:** las entidades editables devuelven `version`. Los `PATCH` y las transiciones aceptan `If-Match: <version>`; si no coincide, la API responde `409 VERSION_CONFLICT`.
- **Paginación:** `?page=1&pageSize=25` (máximo 100) y respuesta `{ "data": [...], "page": 1, "pageSize": 25, "total": 240 }`.
- **Filtros y orden:** `?status=in_progress,overdue&positionId=…&sort=-dueDate`.
- **Idempotencia:** las acciones de transición aceptan `Idempotency-Key`, que se guarda 24 h.
- **Documentación viva:** OpenAPI 3.1 generado desde los esquemas en `/api/docs`, solo en desarrollo o para el Administrador.

## 2. Formato de respuesta

```jsonc
// Éxito
{ "data": { ... } }

// Error
{
  "error": {
    "code": "PLAN_TERM_EXCEEDED",           // código estable; la interfaz lo traduce
    "message": "Proposed date exceeds max term", // solo para registros y depuración
    "details": { "maxDate": "2027-02-06" },
    "fields": { "proposedDate": "OUT_OF_TERM" }   // errores de validación por campo
  }
}
```

| HTTP | Uso |
|---|---|
| 200 / 201 / 204 | Correcto |
| 400 `VALIDATION_ERROR` | Esquema inválido (incluye `fields`) |
| 401 `UNAUTHENTICATED` | Sin sesión o sesión vencida |
| 403 `FORBIDDEN` / `SOD_VIOLATION` / `CSRF_INVALID` | Sin permiso, violación de segregación o token CSRF ausente o inválido |
| 404 `NOT_FOUND` | No existe o no está en el alcance del usuario (no se revela que existe) |
| 409 `INVALID_TRANSITION` / `VERSION_CONFLICT` / `DUPLICATE` | Conflicto de estado o de datos |
| 422 *código de negocio* | Regla de negocio incumplida (ver §3) |
| 429 `RATE_LIMITED` | Demasiadas peticiones |
| 500 `INTERNAL_ERROR` | Error inesperado (sin detalles internos en la respuesta) |
| 503 `NOT_INSTALLED` / `UPGRADE_REQUIRED` | Modo instalación o actualización pendiente |

## 3. Códigos de error de negocio (422)

| Código | Cuándo |
|---|---|
| `PLAN_EMPTY` | Aprobar un plan sin actividades |
| `PLAN_LOCKED` | Editar directamente un plan aprobado (use solicitudes) |
| `PLAN_YEAR_EXISTS` | Crear un plan para un año existente |
| `MINUTES_REQUIRED` | Aprobación o conocimiento sin número de acta |
| `REASON_REQUIRED` | Cambio a un plan aprobado, rechazo o devolución sin motivo |
| `INDEPENDENCE_NOT_DECLARED` | Iniciar una actividad sin la declaración |
| `REPORT_NOT_READY` | Emitir con papeles sin visto bueno o sin reunión de cierre (`details.missing[]`) |
| `REPORT_HAS_ACTIVITY` | Revertir la emisión cuando un responsable ya actuó |
| `WORKPAPER_REVIEWED` | Quitar un papel con visto bueno |
| `PLAN_TERM_EXCEEDED` | Información: requiere 2.º nivel (no bloquea; la respuesta trae `requiresChief: true`) |
| `DATE_NOT_FUTURE` | Fecha propuesta igual o anterior a hoy |
| `EVIDENCE_REQUIRED` | Enviar a revisión sin evidencias |
| `EVIDENCE_LOCKED` | Quitar una evidencia aprobada |
| `RESCHEDULE_PENDING` | Ya existe una solicitud pendiente |
| `MEMBER_HAS_HOURS` | Quitar a un integrante con horas asignadas |
| `POSITION_HAS_FINDINGS` | Eliminar un cargo con hallazgos |
| `RISK_LEVELS_INVALID` | Umbrales repetidos, fuera de rango o con menos de 2 niveles |
| `ONE_ROLE_PER_PERSON` | SoD-1 |
| `FILE_TYPE_NOT_ALLOWED` / `FILE_TOO_LARGE` / `URL_DOMAIN_NOT_ALLOWED` | Subidas y enlaces |

## 4. Endpoints

En las tablas, *Permiso* indica la clave de `02_USER_FLOWS.md`.

### 4.1 Instalación (solo en modo instalación)

| Método y ruta | Descripción |
|---|---|
| `GET /install/requirements` | Verifica la versión, el espacio, la escritura en la carpeta de datos y los puertos |
| `POST /install/database/test` | `{host, port, database, user, password, ssl}` → prueba la conexión y los privilegios |
| `POST /install/database/apply` | Crea los roles, el esquema y las migraciones. Respuesta: progreso por SSE en `GET /install/progress` |
| `POST /install/organization` | Datos de la cooperativa (esquema `OrganizationInput`) |
| `POST /install/admin` | `{username, fullName, email, password}`. Contraseña de 12 o más caracteres |
| `POST /install/optional` | SMTP y NAS, con prueba. Se pueden omitir |
| `POST /install/finish` | Escribe `sigaud.config.json` y `install.lock`, y reinicia en modo normal |
| `GET /install/upgrade` · `POST /install/upgrade/apply` | Actualización: respaldo previo y migraciones pendientes |

### 4.2 Autenticación

| Método y ruta | Cuerpo / respuesta |
|---|---|
| `GET /auth/providers` | Métodos habilitados `{local, ldap, entra}` |
| `POST /auth/login` | `{username, password}` → `200 {mfaRequired: bool}` o sesión |
| `POST /auth/mfa/verify` | `{code}` (TOTP o código de recuperación) |
| `POST /auth/mfa/enroll` · `POST /auth/mfa/confirm` | QR (otpauth URI) y confirmación |
| `GET /auth/entra/start` · `GET /auth/entra/callback` | OIDC *authorization code* + PKCE |
| `POST /auth/logout` | |
| `GET /auth/session` | `{user, role, roleName, permissions[], csrfToken, organization}` |
| `POST /auth/password/forgot` · `POST /auth/password/reset` | Solo cuentas locales; respuesta idéntica exista o no el usuario |

### 4.3 Bandeja y notificaciones

| Método y ruta | Descripción |
|---|---|
| `GET /inbox` | Pendientes del usuario: `[{type, title, subtitle, tone, link, actions[]}]` |
| `GET /notifications?unread=true` · `POST /notifications/:id/read` · `POST /notifications/read-all` | Campana |

### 4.4 PAAR

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /plans` | plan.view | Lista de años con su estado |
| `POST /plans` | plan.create | `{year, origin: 'blank'|'copy'|'import', copyFromYear?, importId?}` |
| `GET /plans/:year` | plan.view | Cabecera, contexto, capacidad y estado |
| `PATCH /plans/:year` | plan.edit_matrix | Contexto, objetivos, brechas y capacidad (solo en borrador) |
| `DELETE /plans/:year` | plan.delete_draft | Solo en borrador |
| `POST /plans/:year/approve` | plan.approve | `{minutes}` |
| `POST /plans/:year/unapprove` | plan.approve | `{reason}` |
| `POST /plans/:year/submission` | plan.register_submission | `{submittedOn}` |
| `GET /plans/:year/units` · `POST` · `PATCH /plans/:year/units/:code` · `DELETE` | plan.edit_matrix | `PATCH` acepta `{impact, probability, ...}`. En el `GET` el puntaje y el nivel vienen calculados |
| `GET /plans/:year/heatmap` | plan.view | Matriz `scale × scale` con códigos y color |
| `GET /plans/:year/activities` | plan.view | Incluye `pendingChange` y las solicitudes de alta pendientes (`pending: true`) |
| `POST /plans/:year/activities` | plan.edit_draft | En plan aprobado responde `202` y crea una solicitud |
| `PATCH /plans/:year/activities/:id` | plan.edit_draft | Ídem. En plan aprobado exige `reason` |
| `DELETE /plans/:year/activities/:id` | plan.edit_draft | Solo en borrador; en aprobado, use `cancel` |
| `POST /plans/:year/activities/:id/months` | plan.edit_draft | `{month, on: bool}`: clic en el cronograma (solo en borrador) |
| `POST /plans/:year/activities/:id/start` | activity.start | `{programRef, notifyPositionId, independence: true}` |
| `POST /plans/:year/activities/:id/start/approve` · `/start/return` | activity.approve_program | `{note}` al devolver |
| `POST /plans/:year/activities/:id/close` | activity.close | `{actualHours, reportId?, fieldworkDays?}` |
| `POST /plans/:year/activities/:id/revert-start` · `/reopen` | activity.start | |
| `POST /plans/:year/activities/:id/reschedule` · `/cancel` | plan.request_change | `{toMonth, reason}` / `{reason}`; crean una solicitud o la aplican si es la Jefatura |
| `POST /plans/:year/activities/from-catalog` | plan.edit_draft | `{normativeIds[]}` |
| `POST /plans/:year/ready` | plan.edit_draft | Aviso "listo para revisión" a la Jefatura |
| `GET /plans/:year/change-requests` | plan.view | |
| `POST /plans/:year/change-requests/:id/approve` · `/reject` | plan.resolve_change | `{reason}` al rechazar |
| `GET /plans/:year/changes` | plan.view | Historial; `?format=xlsx` para exportar |
| `GET /plans/:year/capacity` | plan.view | Capacidad, uso por destino y carga por persona (calculados) |
| `PUT /plans/:year/extra-hours` | plan.edit_matrix | Horas de seguimiento e informes por integrante |
| `GET /plans/:year/indicators` · `PUT /plans/:year/indicators/:key` | plan.view / chief_auditor | `PUT` solo para los manuales: `{value}` |
| `GET /plans/:year/export?format=xlsx|pdf` | plan.view | El PDF es el resumen para el órgano aprobador |

**Importación (dos pasos)**

| Método y ruta | Descripción |
|---|---|
| `POST /imports/plan` (multipart: `file`, `mode=full|activities`, `year`) | Analiza el archivo y devuelve `{importId, units[], activities[], warnings[], cronogramaRows}` sin guardar nada |
| `POST /imports/:importId/commit` | `{targetYear, strategy: 'append'|'replace'}`. Guarda los datos y registra el historial |
| `GET /imports/templates/activities.csv` | Plantilla generada con las columnas del equipo configurado |

### 4.5 Informes y papeles de trabajo

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /reports` | según rol | Filtro por estado y origen |
| `POST /reports` | report.create | `{code?, subject, activityId?}`. Sin `code`, se genera con el patrón. Crea la carpeta en el NAS |
| `GET /reports/:id` · `PATCH` · `DELETE` | report.* | `PATCH` y `DELETE` solo en borrador o devuelto. `DELETE` borra en cascada lógica sus hallazgos |
| `POST /reports/:id/submit` · `/retract` | report.submit_review | |
| `POST /reports/:id/return` | report.return | `{note}` |
| `GET /reports/:id/readiness` | report.view | `{workpapersReviewed, workpapersTotal, closingMeeting, ready, missing[]}` |
| `POST /reports/:id/issue` | report.issue | `422 REPORT_NOT_READY` si falta algo |
| `POST /reports/:id/revert-issue` | report.revert_issue | `{reason}` |
| `PUT /reports/:id/closing-meeting` | report.register_closing_meeting | `{heldOn, minutesNumber, attendees, writtenResponse}` |
| `POST /reports/:id/acknowledge` | report.acknowledge | Acuse de Gerencia o del órgano aprobador (según el rol) |
| `GET /reports/:id/workpapers` · `POST` (multipart o `{url}`) | workpaper.upload | |
| `POST /workpapers/:id/review` | workpaper.review | Visto bueno |
| `DELETE /workpapers/:id` | workpaper.remove | `422 WORKPAPER_REVIEWED` si tiene visto bueno |
| `GET /reports/:id/survey` · `POST /surveys/:id/answer` | survey.answer | `{clarity, usefulness, conduct, comment?}` |

### 4.6 Hallazgos

| Método y ruta | Permiso | Notas |
|---|---|---|
| `GET /findings` | según alcance | Filtros: `status`, `alert` (`no_plan`, `on_time`, `due_soon`, `overdue`, `closed`), `origin`, `reportId`, `positionId` y `risk`; `?format=xlsx` |
| `POST /findings` | finding.create | Esquema `FindingInput` |
| `GET /findings/:id` | según alcance | Detalle con plan, riesgo asumido, reprogramaciones, entregable, evidencias, verificación y eventos |
| `PATCH /findings/:id` · `DELETE` | finding.edit / delete | Reglas de RF-51 |
| `POST /findings/:id/response` | finding.respond | `{kind: 'accept', action, executor, proposedDate}`, `{kind: 'dispute', argument}` o `{kind: 'accept_risk', justification}`. La respuesta incluye `requiresChief` |
| `POST /findings/:id/action-plan/approve` · `/return` | action_plan.approve(_out_of_term) | `{note}` al devolver. El servicio decide el nivel |
| `POST /findings/:id/dispute/uphold` · `/accept` | action_plan.approve | `{note}` en `uphold` |
| `POST /findings/:id/risk-acceptance/approve` · `/reject` | risk_acceptance.approve | `{reason}` al rechazar |
| `POST /findings/:id/risk-acceptance/acknowledge` | risk_acceptance.acknowledge | `{minutes}` |
| `PATCH /findings/:id/progress` | progress.update | `{progressPct}` |
| `POST /findings/:id/evidences` (multipart, varios `file`) o `{url, name}` | evidence.upload | Devuelve `sha256` y `version` por archivo |
| `DELETE /evidences/:id` | evidence.upload | `422 EVIDENCE_LOCKED` si el entregable está aprobado |
| `GET /files/:id` | según alcance | Descarga; registra el acceso en `evidence_access_logs` |
| `POST /findings/:id/evidences/submit` · `/retract` | evidence.submit | |
| `POST /findings/:id/evidences/validate` · `/return` | evidence.validate | `{note}` al devolver |
| `POST /findings/:id/closure/approve` · `/return` | evidence.approve_closure | 2.º nivel |
| `POST /findings/:id/reschedules` | reschedule.request | `{toDate, reason}`. La respuesta trae `level` |
| `POST /reschedules/:id/approve` · `/reject` | reschedule.approve | Valida que el aprobador corresponda al nivel |
| `POST /findings/:id/follow-up` | follow_up.register | `{result: 'confirmed'|'recurrent', note}`. Con `recurrent` devuelve `newFindingId` |
| `POST /findings/:id/reopen` | finding.reopen | `{reason}` |

### 4.7 Cargos

| Método y ruta | Permiso |
|---|---|
| `GET /positions` · `POST` · `PATCH /positions/:id` · `DELETE` | system.manage |
| `POST /positions/:id/holder-change/preview` | system.manage (devuelve el correo de traspaso) |
| `POST /positions/:id/holder-change` | `{name, email, fromDate, userId?}` |
| `GET /handover/:token` · `POST /handover/:token/ack` | Enlace público firmado, de un solo uso, con vencimiento de 15 días |
| `POST /positions/:id/substitutions` · `DELETE /substitutions/:id` | `{name, email, fromDate, toDate}` |

### 4.8 Dashboard y reportes

| Método y ruta | Descripción |
|---|---|
| `GET /dashboard?origin=` | Indicadores y series para los gráficos (según el alcance del rol) |
| `GET /reports-summary?format=json|xlsx|pdf` | Estado por informe |
| `GET /quarterly` · `GET /quarterly/:period` | |
| `POST /quarterly/:period/send` | quarterly.send |
| `POST /quarterly/:period/acknowledge` | quarterly.acknowledge, `{minutes}` |
| `GET /quarterly/:period/pdf` | |

### 4.9 Configuración de auditoría (`audit_config.manage`)

| Método y ruta | Cuerpo |
|---|---|
| `GET /config/audit` | Todo: organización, equipo, escala, niveles, catálogo normativo, indicadores, aprobación, plazos y roles |
| `PATCH /config/organization` | Campos parciales; `POST /config/organization/logo` (multipart, PNG/JPG/SVG ≤ 400 KB) |
| `GET/POST/PATCH/DELETE /config/team-members[/:id]` | `422 MEMBER_HAS_HOURS` |
| `PUT /config/risk-scale` | `{size, impact[{value,name,criterion}], probability[...]}`. Al cambiar el tamaño devuelve `{clampedUnits}` |
| `PUT /config/risk-levels` | `[{name, fromScore, color, auditFrequency}]` → `422 RISK_LEVELS_INVALID` |
| `GET/POST/PATCH/DELETE /config/normative-activities[/:id]` | |
| `GET/POST/PATCH/DELETE /config/indicators[/:key]` | `DELETE` solo en `custom_*` |
| `PATCH /config/approval` | Órgano, firmas, fecha límite, plazos, verificación y patrones de código |
| `PATCH /config/roles/:key` · `POST /config/roles` · `DELETE /config/roles/:key` | Renombrar y crear roles a partir de `baseRoleKey` |

Cada `PATCH`, `PUT` o `DELETE` registra `config.updated` en `audit_logs` con el antes y el después.

### 4.10 Administración del sistema (`system.manage`)

| Método y ruta | Notas |
|---|---|
| `GET/POST/PATCH /admin/users[/:id]` · `POST /admin/users/:id/disable` · `/enable` · `/reset-mfa` · `DELETE` (solo sin historial) | SoD-1 |
| `GET/PUT /admin/settings/smtp` · `POST /admin/settings/smtp/test` | La contraseña no se devuelve nunca (`hasPassword: true`) |
| `GET/PUT /admin/settings/storage` · `POST /admin/settings/storage/test` | Escribe y borra un archivo de prueba |
| `GET/PUT /admin/settings/auth` · `POST /admin/settings/auth/ldap/test` | |
| `GET/PUT /admin/alert-rules[/:key]` | |
| `GET /admin/audit-logs?from&to&actor&action&entity` · `?format=xlsx` | También `system_log.view` |
| `GET /admin/audit-logs/verify` | Verifica la cadena de hashes |
| `GET /admin/system` | Versión, migraciones, trabajos, bandeja de salida y disco |
| `GET /access-reviews` · `POST /access-reviews` | access_review.certify (Jefatura): `{items:[{userId, decision}]}` |

## 5. Ejemplo: responder un hallazgo

```http
POST /api/v1/findings/7b1c…/response
X-CSRF-Token: …
If-Match: 4
Content-Type: application/json

{ "kind": "accept", "action": "Revisar accesos trimestralmente", "executor": "Carolina Ríos", "proposedDate": "2027-06-30" }
```

```json
201 Created
{ "data": { "findingStatus": "plan_pending_auditor", "actionPlanId": "e2…", "exceedsTerm": true,
            "maxDate": "2027-02-06", "requiresChief": true, "version": 5 } }
```
