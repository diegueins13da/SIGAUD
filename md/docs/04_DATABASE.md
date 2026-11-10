# 04 · Base de datos

## 1. Convenciones

- Motor: **PostgreSQL 15+**. Esquema único `public`. Las migraciones se gestionan con Prisma (`apps/api/src/prisma/migrations`).
- Tablas y columnas en inglés, `snake_case`, en plural.
- Columnas comunes:
  - `id`: `uuid`, por defecto `gen_random_uuid()`.
  - `created_at`, `updated_at`: `timestamptz`.
  - `created_by`, `updated_by` y las demás columnas de actor (`approved_by`, `uploaded_by`, `requested_by`, `decided_by`…): `uuid` del usuario. **No llevan clave foránea**: los usuarios con historial nunca se borran y las tablas de historial son de solo inserción; el servicio valida el valor.
  - `deleted_at`: `timestamptz`, solo en entidades de negocio con borrado lógico.
  - `version`: `int`, para control de concurrencia optimista en las entidades editables.
- Los enums se guardan como `text` con `CHECK`, para facilitar las migraciones. Sus valores se definen en `packages/shared/src/enums.ts`.
- Los `CHECK`, índices parciales, triggers y la cadena de hashes están en la migración `…_constraints_and_triggers` (SQL manual); Prisma no los expresa, pero `prisma migrate diff` no los reporta como diferencia.
- Los textos comparables sin distinguir mayúsculas (`users.username`) usan `text` con un índice único sobre `lower(...)` en lugar de `citext`, porque Prisma no tipa `citext`. La aplicación guarda el usuario en minúsculas.
- Fechas de negocio sin hora (fecha compromiso, acta) como `date`. Los eventos como `timestamptz` (UTC); la zona horaria de presentación se configura.
- Los importes y horas son `integer` (horas enteras). Los porcentajes son `smallint` de 0 a 100.
- **Tablas de solo inserción** (`audit_logs`, `plan_changes`, `finding_events`, `evidence_access_logs`): un trigger rechaza `UPDATE` y `DELETE` (ver §6).

## 2. Diagrama de relaciones (resumen)

```
organization (1 fila)        audit_settings (1 fila) ── risk_levels, risk_scale_points
users ─┬─ user_roles ─ roles (base_role)        audit_team_members ─ users?
       └─ mfa_secrets, sessions

positions ─ position_holders (historial) ─ substitutions

audit_plans ─┬─ plan_units
             ├─ plan_activities ─┬─ plan_activity_hours ─ audit_team_members
             │                   └─ activity_starts
             ├─ plan_capacity (1:1)  ├─ plan_extra_hours ─ audit_team_members
             ├─ plan_change_requests
             ├─ plan_changes (solo inserción)
             └─ plan_indicator_values

audit_reports ─┬─ workpapers
 (plan_activity_id?)├─ closing_meetings (1:1)
               ├─ report_distributions
               └─ surveys
                 │
findings ─┬─ finding_deliverables ─ evidences ─ evidence_access_logs
 (position_id)├─ action_plans
          ├─ risk_acceptances
          ├─ reschedules
          ├─ follow_up_checks
          ├─ finding_events (solo inserción)
          └─ recurrence_of_id → findings

normative_activities · indicator_definitions · alert_rules
quarterly_reports · access_reviews ─ access_review_items
notifications · outbox_messages · audit_logs · system_settings · imports
```

## 3. Tablas

### 3.1 Configuración

**`organization`** (una sola fila, `id = 1`)

| Columna | Tipo | Notas |
|---|---|---|
| name | text NOT NULL | Nombre legal |
| short_name | text | |
| tax_id | varchar(13) | RUC |
| city | text | |
| segment | text | "1"…"5" o el valor que use el ente de control |
| regulator_acronym | text NOT NULL | Ej.: SEPS |
| regulator_name | text | |
| logo_file_id | uuid → files | |
| ref_assets, ref_portfolio, ref_delinquency, ref_members, ref_branches | text | Cifras de referencia (texto libre) |

**`audit_settings`** (una sola fila)

| Columna | Tipo | Notas |
|---|---|---|
| scale_size | smallint CHECK (3..5) | Tamaño de la escala de riesgo |
| approval_body | text NOT NULL | Ej.: Consejo de Vigilancia |
| signer_prepared, signer_approved | text | Cargos que firman |
| submission_deadline | char(5) | `dd/mm` del año anterior al plan |
| term_days_high / _medium / _low | smallint | Plazos máximos (90 / 180 / 365) |
| due_soon_days | smallint | Días para "Por vencer" (15) |
| follow_up_days | smallint | Días para la verificación posterior (180) |
| report_code_inf, report_code_int | text | Patrones con `{n}` y `{aaaa}` |
| retention_years | smallint | 10 |

**`risk_scale_points`**: `(axis: impact|probability, value smallint, name text, criterion text)`. Clave única `(axis, value)`. El valor está entre 1 y `scale_size`.

**`risk_levels`**: `name text`, `from_score smallint`, `color text CHECK IN (green, yellow, orange, red, purple, blue)`, `audit_frequency text`, `sort smallint`. Clave única `from_score`. Debe haber al menos 2 niveles y el primero empieza en 1. Se valida en el servicio.

**`audit_team_members`**: `code varchar(10) UNIQUE` (encabezado de la columna de horas), `name`, `title`, `specialty`, `user_id uuid NULL → users`, `active bool`. No se elimina si tiene horas asignadas (`ON DELETE RESTRICT` desde `plan_activity_hours`).

**`normative_activities`**: `name`, `periodicity text` (texto que entiende el analizador de meses), `suggested_hours int`, `responsible_member_id → audit_team_members`, `active`.

**`indicator_definitions`**: `key text UNIQUE` (`compliance`, `coverage`, `normative_on_time`, `reports_30d`, `recs_on_time`, `hours_deviation` o `custom_<n>`), `name`, `criteria` (texto del criterio), `operator CHECK IN ('>=','<=')`, `target smallint`, `kind CHECK IN (auto, manual)`, `active`.

**`alert_rules`**: `key text UNIQUE` (`report_issued`, `no_plan_after`, `due_soon`, `overdue`, `overdue_escalation`, `holder_change`, `approval_request`, `weekly_digest`), `enabled`, `days smallint NULL`, `cc_roles text[]`, `template_subject`, `template_body`.

**`system_settings`**: `key text PK`, `value jsonb`, `encrypted bool`. Claves:
- `smtp`: host, puerto, TLS, usuario, contraseña cifrada, remitente;
- `storage`: raíz del NAS, cuenta, contraseña cifrada, dominios de SharePoint, tamaño máximo, extensiones;
- `auth`: cuentas locales, LDAP, Entra ID, política de doble factor, inactividad;
- `backup`: hora, carpeta, retención;
- `timezone`.

### 3.2 Usuarios y acceso

**`users`**

| Columna | Tipo | Notas |
|---|---|---|
| username | text UNIQUE | Además, índice único sobre `lower(username)` |
| full_name | text NOT NULL | Único entre los usuarios activos, sin distinguir mayúsculas (SoD-1): índice parcial `lower(full_name) WHERE active` |
| email | text | |
| auth_source | text CHECK IN (local, ldap, entra) | |
| external_id | text | DN de LDAP u OID de Entra |
| password_hash | text NULL | argon2id, solo cuentas locales |
| mfa_required | bool | |
| active | bool | Con historial no se borra; se desactiva |
| failed_attempts, locked_until, last_login_at | | |

**`roles`**:
- `key text UNIQUE`: las seis claves base o `custom_<n>`;
- `name text`, `description text`: configurables;
- `base_role_key text NULL`: obligatorio en los roles personalizados; referencia a una clave base.

Los permisos se derivan del rol base y están en código (`packages/shared/src/permissions.ts`), versionados con la matriz de `02_USER_FLOWS.md`.

**`user_roles`**: `user_id UNIQUE → users`, `role_id → roles`. La unicidad de `user_id` implementa un rol por usuario.

**`mfa_secrets`**: `user_id PK`, `secret_enc bytea`, `recovery_codes_hash text[]`, `confirmed_at`.

**`sessions`**: `id text PK` (aleatorio), `user_id`, `expires_at`, `ip`, `user_agent`, `last_seen_at`, `csrf_token` (token CSRF sincronizado de la sesión).

**`access_reviews`**: `period` (ej. `2026-Q4`), `certified_by` (usuario), `certified_at`, `kept int`, `revoked int`. **`access_review_items`**: `review_id`, `user_id`, `decision CHECK IN (keep, revoke)`.

### 3.3 Cargos

**`positions`**: `area text UNIQUE`, `title text`, `email_alias text NULL`, `manager_name text`, `manager_email`. `deleted_at`. No se borra si tiene hallazgos (`RESTRICT`).

**`position_holders`** (historial): `position_id`, `holder_name`, `holder_email`, `user_id NULL`, `from_date date`, `to_date date NULL`, `handover_ack_at timestamptz NULL`, `handover_token_hash`. Restricción: un único holder con `to_date IS NULL` por cargo (índice único parcial).

**`substitutions`**: `position_id`, `name`, `email`, `user_id NULL`, `from_date`, `to_date`, `ended_at NULL`. `CHECK (to_date >= from_date)`.

### 3.4 PAAR

**`audit_plans`**

| Columna | Tipo | Notas |
|---|---|---|
| year | smallint UNIQUE | |
| status | text CHECK IN (draft, approved, submitted) | |
| approval_minutes | text | Número de acta |
| approved_at, approved_by | | |
| submitted_at | date | Envío al ente de control |
| origin | text | `blank`, `import:<archivo>` o `copy:<año>` |
| context | jsonb | Pares {etiqueta, valor}; se inicializa desde `organization` |
| objectives | text[] | |
| gaps | text[] | Brechas y riesgo aceptado |
| deleted_at | | Solo en borrador |

**`plan_capacity`** (1:1 con el plan): `people smallint`, `work_days smallint`, `hours_per_day smallint`, `training_hours smallint`, `admin_pct smallint`, `reserve_pct smallint`.

**`plan_extra_hours`**: `plan_id`, `member_id`, `follow_up_hours int`, `reporting_hours int`. Clave única `(plan_id, member_id)`.

**`plan_units`**: `plan_id`, `code varchar(10)`, `name`, `owner`, `regulation`, `impact smallint`, `probability smallint`, `last_audit text`, `normative bool`, `justification text`. Clave única `(plan_id, code)`. `CHECK impact BETWEEN 1 AND 5`; el máximo efectivo lo valida el servicio con `scale_size`. El puntaje y el nivel **se calculan** y no se guardan.

**`plan_activities`**

| Columna | Tipo | Notas |
|---|---|---|
| plan_id | uuid | |
| unit_code | varchar(10) NULL | NULL en actividades normativas sin unidad (código `N<n>`) |
| code | varchar(10) | |
| name, objective | text | |
| kind | text CHECK IN (risk_based, normative, continuous) | |
| status | text CHECK IN (planned, start_pending, in_progress, rescheduled, done, cancelled) | |
| months | smallint[] | Valores de 1 a 12, ordenados |
| period_text | text NULL | Ej.: "Según calendario SEPS" |
| unplanned | bool | Agregado después de la aprobación |
| actual_hours | int NULL | |
| fieldwork_days | int NULL | |
| report_id | uuid NULL → audit_reports | |
| pending_change_id | uuid NULL → plan_change_requests | |
| deleted_at | | Solo en borrador |

**`plan_activity_hours`**: `activity_id`, `member_id → audit_team_members (RESTRICT)`, `hours int CHECK > 0`. Clave única `(activity_id, member_id)`.

**`activity_starts`**: `activity_id UNIQUE`, `program_ref text`, `notified_position_id`, `independence_declared_by → users`, `declared_at`, `approved_by NULL`, `approved_at NULL`, `return_note NULL`.

**`plan_change_requests`**: `plan_id`, `type CHECK IN (add, modify, reschedule, cancel)`, `activity_id NULL`, `payload jsonb` (los datos propuestos), `reason text NOT NULL`, `status CHECK IN (pending, approved, rejected, applied)`, `requested_by`, `requested_at`, `resolved_by`, `resolved_at`, `rejection_reason`.

**`plan_changes`** (solo inserción): `plan_id`, `at timestamptz`, `actor_id`, `actor_name`, `actor_role`, `action text`, `object text`, `before text`, `after text`, `reason text`, `draft_phase bool`, `change_request_id NULL`.

**`plan_indicator_values`**: `plan_id`, `indicator_key`, `value smallint`, `recorded_by`, `recorded_at`. Solo para los indicadores manuales.

### 3.5 Informes

**`audit_reports`**

| Columna | Tipo | Notas |
|---|---|---|
| code | text UNIQUE | Según el patrón configurado |
| subject | text | |
| origin | text CHECK IN (INF, INT) | |
| status | text CHECK IN (draft, in_review, returned, issued) | |
| activity_id | uuid NULL | |
| issued_at, issued_by | | |
| return_note | text | |
| nas_folder | text | Ruta relativa |
| deleted_at | | Solo en borrador o devuelto |

**`workpapers`**: `report_id`, `name`, `kind CHECK IN (nas, sharepoint)`, `file_id NULL → files`, `url NULL`, `uploaded_by`, `reviewed_by NULL`, `reviewed_at NULL`, `deleted_at` (solo si `reviewed_at IS NULL`). `CHECK ((kind='nas' AND file_id IS NOT NULL) OR (kind='sharepoint' AND url IS NOT NULL))`.

**`closing_meetings`**: `report_id UNIQUE`, `held_on date`, `minutes_number`, `attendees text`, `written_response bool`.

**`report_distributions`**: `report_id`, `recipient CHECK IN (management, board)`, `acknowledged_by NULL`, `acknowledged_at NULL`. Clave única `(report_id, recipient)`.

**`surveys`**: `report_id`, `position_id`, `q_clarity smallint`, `q_usefulness smallint`, `q_conduct smallint` (cada una con `CHECK 1..5`), `comment`, `answered_at`. Anónima para el auditor: la vista de auditoría no expone `answered_by`.

**`quarterly_reports`**: `period char(7)` (ej. `2026-Q3`) UNIQUE, `status CHECK IN (draft, sent, acknowledged)`, `snapshot jsonb` (datos congelados al generar), `sent_at`, `sent_by`, `board_minutes`, `acknowledged_at`.

### 3.6 Hallazgos

**`findings`**

| Columna | Tipo | Notas |
|---|---|---|
| code | text UNIQUE | Ej.: INF2026-12; reincidencia: `<código>-R` |
| report_id | uuid NOT NULL | |
| origin | text CHECK IN (INF, INT) | Igual al del informe |
| title, condition, criterion, root_cause, recommendation | text | |
| risk | text CHECK IN (high, medium, low) | Riesgo del hallazgo, distinto de los niveles de la matriz |
| position_id | uuid NOT NULL → positions | |
| raised_by | uuid NULL | Usuario que levantó el hallazgo |
| raised_by_name | text NOT NULL | Nombre mostrado (conserva el dato si no hay usuario o cambia el nombre) |
| status | text | Ver `02_USER_FLOWS.md` §4.4 |
| progress_pct | smallint CHECK 0..100 | |
| due_date | date NULL | Fecha compromiso vigente |
| original_due_date | date NULL | |
| reschedule_count | smallint | |
| closed_at | date NULL | |
| recurrence_of_id | uuid NULL → findings | |
| deleted_at | | |

Índices: `(position_id, status)`, `(report_id)`, `(status, due_date)`.

**`finding_deliverables`**:
- `finding_id UNIQUE` (un único entregable esperado por hallazgo, RF-45), `description` (entregable esperado);
- `status CHECK IN (preparing, submitted, returned, pending_chief, approved)`;
- `return_note`;
- `validated_by`, `validated_at` (1.er nivel);
- `approved_by`, `approved_at` (2.º nivel).

**`evidences`**: `deliverable_id`, `kind CHECK IN (nas, sharepoint)`, `file_id NULL`, `url NULL`, `display_name`, `base_name`, `version smallint`, `sha256 char(64) NULL`, `size_bytes bigint`, `uploaded_by`, `uploaded_at`, clave única `(deliverable_id, base_name, version)`, `deleted_at` (solo si el entregable no está aprobado; se valida en el servicio y con un trigger).

**`evidence_access_logs`** (solo inserción): `evidence_id`, `user_id`, `at`, `ip`.

**`action_plans`**: `finding_id`, `position_kind CHECK IN (accept, dispute, accept_risk)`, `action text`, `executor text`, `proposed_date date`, `exceeds_term bool`, `argument text`, `status CHECK IN (pending_auditor, pending_chief, approved, returned, dispute_open, dispute_accepted, superseded)`, `review_note`, `submitted_by`, `submitted_at`, `reviewed_by`, `reviewed_at`, `chief_reviewed_by`, `chief_reviewed_at`. Solo un plan "vivo" por hallazgo: índice único parcial donde `status NOT IN ('superseded','returned')`.

**`risk_acceptances`**: `finding_id UNIQUE` (vigente), `justification`, `status CHECK IN (pending_management, approved, rejected, acknowledged)`, `requested_by`, `requested_at`, `decided_by`, `decided_at`, `rejection_reason`, `board_minutes`, `acknowledged_at`.

**`reschedules`**: `finding_id`, `from_date`, `to_date`, `reason`, `level CHECK IN (auditor, chief, management)`, `status CHECK IN (pending, approved, rejected)`, `requested_by`, `requested_at`, `decided_by`, `decided_at`, `decision_note`. Un solo `pending` por hallazgo (índice único parcial).

**`follow_up_checks`**: `finding_id UNIQUE`, `due_on date`, `result CHECK IN (confirmed, recurrent) NULL`, `note`, `checked_by`, `checked_at`, `new_finding_id NULL`.

**`finding_events`** (solo inserción): `finding_id`, `at`, `actor_id`, `actor_name`, `type text` (ej. `created`, `notified`, `plan_submitted`, `plan_approved`, `holder_changed`, `evidence_uploaded`, `rescheduled`, `closed`, `reopened`, `deleted`), `data jsonb`.

### 3.7 Archivos, notificaciones y bitácora

**`files`**: `storage CHECK IN (nas, db)` (`db` solo para el logo; en ese caso `content bytea` guarda el archivo), `relative_path text`, `original_name`, `mime`, `size_bytes`, `sha256`, `scanned bool` (resultado del antivirus opcional, 08 §5), `created_by`, `created_at`. La ruta absoluta se arma con la raíz configurada.

**`notifications`** (campana): `user_id`, `kind`, `title`, `body`, `link`, `read_at`.

**`outbox_messages`**: `to text[]`, `cc text[]`, `subject`, `html`, `status CHECK IN (pending, sent, failed)`, `attempts smallint`, `last_error`, `sent_at`, `dedupe_key text UNIQUE NULL` (evita repetir la alerta del mismo día).

**`imports`**: `kind CHECK IN (plan_full, plan_activities)`, `file_name`, `summary jsonb`, `warnings jsonb`, `payload jsonb` (datos analizados que espera la confirmación, 05 §4.4), `created_by`. Sirve de trazabilidad de cada importación.

**`audit_logs`** (solo inserción, bitácora del sistema):

| Columna | Tipo | Notas |
|---|---|---|
| id | bigserial | |
| at | timestamptz | |
| actor_id, actor_name, actor_role | | |
| ip | inet | |
| action | text | Ej.: `config.updated`, `user.disabled`, `report.issued` |
| entity, entity_id | text | |
| before, after | jsonb | Sin secretos |
| prev_hash, hash | char(64) | Cadena de integridad: `hash = sha256(prev_hash ‖ fila)`. **Los calcula el trigger `audit_logs_chain`**: la aplicación no los envía y el primero encadena con 64 ceros |

## 4. Restricciones de negocio en la base

- `findings.origin = audit_reports.origin`: se valida en el servicio y con un trigger.
- No se puede pasar un plan a `approved` sin actividades: se valida en el servicio.
- Un plan solo se elimina en borrador, y un informe solo en borrador o devuelto.
- No se borra (ni lógicamente):
  - un `audit_reports` emitido;
  - un `positions` con hallazgos;
  - un `audit_team_members` con horas;
  - un `workpapers` revisado;
  - un `evidences` aprobado.

  Se refuerza con triggers `BEFORE UPDATE OF deleted_at`.
- Edición de actividades de un plan `approved` o `submitted`: solo por la ruta de solicitudes. El servicio lo valida y la columna `pending_change_id` lo marca en la interfaz.

## 5. Índices y rendimiento

- Índices en todas las claves foráneas.
- Índices parciales para los estados activos, por ejemplo `findings WHERE deleted_at IS NULL AND status NOT IN ('completed','risk_accepted','dismissed')`.
- `plan_changes (plan_id, at DESC)`, `audit_logs (at DESC)`, `audit_logs (entity, entity_id)`.
- Vistas materializadas para el dashboard, refrescadas por evento o cada 5 minutos, si los volúmenes lo requieren. No son necesarias para la versión 1.0.

## 6. Inmutabilidad

```sql
CREATE FUNCTION forbid_change() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'append-only table: %', TG_TABLE_NAME; END $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_logs_ro BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
-- ídem: plan_changes, finding_events, evidence_access_logs
```

- El usuario de base de datos de la aplicación **no** es dueño de las tablas en producción. El asistente crea un rol propietario y un rol de aplicación sin permiso de `TRUNCATE`, `ALTER` ni `DROP`.
- La cadena de hashes de `audit_logs` se calcula en la base de datos (`audit_logs_chain` serializa las inserciones con un bloqueo y asigna el `id` dentro del bloqueo) y se verifica con la función `audit_logs_verify()` (`valid`, `checked`, `broken_id`), que usa "Sistema → Integridad de la bitácora".
- Además de `UPDATE` y `DELETE`, un trigger de sentencia rechaza `TRUNCATE` en las cuatro tablas de solo inserción.

## 7. Datos de demostración

`npm run db:seed:demo` carga la cooperativa ficticia **COAC Horizonte Andino Ltda.** con los datos del prototipo:

- 6 cargos y sus titulares;
- 9 informes y unos 20 hallazgos, en todos los estados;
- PAAR 2026 aprobado y en ejecución, y PAAR 2027 en borrador, importado del Excel de ejemplo con 12 unidades y 15 actividades;
- la configuración por defecto: escala 5×5, niveles Bajo 1 / Medio 5 / Alto 10 / Crítico 16, y las 4 actividades normativas y los 6 indicadores.

Nunca se ejecuta en producción: el asistente no lo ofrece.
