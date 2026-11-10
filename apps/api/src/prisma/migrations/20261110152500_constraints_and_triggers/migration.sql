-- SIGAUD — restricciones, índices parciales y triggers que Prisma no expresa (04 §1, §4, §6; 07 §6).
-- Los valores de los enums coinciden con packages/shared/src/enums.ts.

-- ───────────────────────────── CHECK de enums y rangos ─────────────────────────────

ALTER TABLE "organization" ADD CONSTRAINT "organization_single_row" CHECK ("id" = 1);

ALTER TABLE "audit_settings"
  ADD CONSTRAINT "audit_settings_single_row" CHECK ("id" = 1),
  ADD CONSTRAINT "audit_settings_scale_size" CHECK ("scale_size" BETWEEN 3 AND 5),
  ADD CONSTRAINT "audit_settings_terms" CHECK (
    "term_days_high" > 0 AND "term_days_medium" > 0 AND "term_days_low" > 0
    AND "due_soon_days" >= 0 AND "follow_up_days" > 0 AND "retention_years" > 0
  );

ALTER TABLE "risk_scale_points"
  ADD CONSTRAINT "risk_scale_points_axis" CHECK ("axis" IN ('impact', 'probability')),
  ADD CONSTRAINT "risk_scale_points_value" CHECK ("value" BETWEEN 1 AND 5);

ALTER TABLE "risk_levels"
  ADD CONSTRAINT "risk_levels_color" CHECK ("color" IN ('green', 'yellow', 'orange', 'red', 'purple', 'blue')),
  ADD CONSTRAINT "risk_levels_from_score" CHECK ("from_score" >= 1);

ALTER TABLE "indicator_definitions"
  ADD CONSTRAINT "indicator_definitions_operator" CHECK ("operator" IN ('>=', '<=')),
  ADD CONSTRAINT "indicator_definitions_kind" CHECK ("kind" IN ('auto', 'manual'));

ALTER TABLE "alert_rules"
  ADD CONSTRAINT "alert_rules_key" CHECK ("key" IN (
    'report_issued', 'no_plan_after', 'due_soon', 'overdue', 'overdue_escalation',
    'holder_change', 'approval_request', 'weekly_digest'
  ));

ALTER TABLE "users"
  ADD CONSTRAINT "users_auth_source" CHECK ("auth_source" IN ('local', 'ldap', 'entra'));

ALTER TABLE "roles"
  ADD CONSTRAINT "roles_key_format" CHECK (
    "key" IN ('auditor', 'chief_auditor', 'auditee', 'management', 'board', 'admin')
    OR "key" ~ '^custom_[a-z0-9_]+$'
  ),
  ADD CONSTRAINT "roles_base_role" CHECK (
    ("key" LIKE 'custom\_%' AND "base_role_key" IS NOT NULL
      AND "base_role_key" IN ('auditor', 'chief_auditor', 'auditee', 'management', 'board', 'admin'))
    OR ("key" NOT LIKE 'custom\_%' AND "base_role_key" IS NULL)
  );

ALTER TABLE "access_review_items"
  ADD CONSTRAINT "access_review_items_decision" CHECK ("decision" IN ('keep', 'revoke'));

ALTER TABLE "position_holders"
  ADD CONSTRAINT "position_holders_dates" CHECK ("to_date" IS NULL OR "to_date" >= "from_date");

ALTER TABLE "substitutions"
  ADD CONSTRAINT "substitutions_dates" CHECK ("to_date" >= "from_date");

ALTER TABLE "audit_plans"
  ADD CONSTRAINT "audit_plans_status" CHECK ("status" IN ('draft', 'approved', 'submitted'));

ALTER TABLE "plan_capacity"
  ADD CONSTRAINT "plan_capacity_values" CHECK (
    "people" >= 0 AND "work_days" BETWEEN 0 AND 366 AND "hours_per_day" BETWEEN 0 AND 24
    AND "training_hours" >= 0 AND "admin_pct" BETWEEN 0 AND 100 AND "reserve_pct" BETWEEN 0 AND 100
  );

ALTER TABLE "plan_extra_hours"
  ADD CONSTRAINT "plan_extra_hours_values" CHECK ("follow_up_hours" >= 0 AND "reporting_hours" >= 0);

-- El máximo efectivo (scale_size) lo valida el servicio.
ALTER TABLE "plan_units"
  ADD CONSTRAINT "plan_units_impact" CHECK ("impact" BETWEEN 1 AND 5),
  ADD CONSTRAINT "plan_units_probability" CHECK ("probability" BETWEEN 1 AND 5);

ALTER TABLE "plan_activities"
  ADD CONSTRAINT "plan_activities_kind" CHECK ("kind" IN ('risk_based', 'normative', 'continuous')),
  ADD CONSTRAINT "plan_activities_status" CHECK (
    "status" IN ('planned', 'start_pending', 'in_progress', 'rescheduled', 'done', 'cancelled')
  ),
  ADD CONSTRAINT "plan_activities_months" CHECK (
    "months" <@ ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[]
  ),
  ADD CONSTRAINT "plan_activities_hours" CHECK (
    ("actual_hours" IS NULL OR "actual_hours" >= 0) AND ("fieldwork_days" IS NULL OR "fieldwork_days" >= 0)
  );

ALTER TABLE "plan_activity_hours"
  ADD CONSTRAINT "plan_activity_hours_positive" CHECK ("hours" > 0);

ALTER TABLE "plan_change_requests"
  ADD CONSTRAINT "plan_change_requests_type" CHECK ("type" IN ('add', 'modify', 'reschedule', 'cancel')),
  ADD CONSTRAINT "plan_change_requests_status" CHECK ("status" IN ('pending', 'approved', 'rejected', 'applied')),
  ADD CONSTRAINT "plan_change_requests_reason" CHECK (length(btrim("reason")) > 0);

ALTER TABLE "audit_reports"
  ADD CONSTRAINT "audit_reports_origin" CHECK ("origin" IN ('INF', 'INT')),
  ADD CONSTRAINT "audit_reports_status" CHECK ("status" IN ('draft', 'in_review', 'returned', 'issued'));

ALTER TABLE "workpapers"
  ADD CONSTRAINT "workpapers_kind" CHECK ("kind" IN ('nas', 'sharepoint')),
  ADD CONSTRAINT "workpapers_source" CHECK (
    ("kind" = 'nas' AND "file_id" IS NOT NULL) OR ("kind" = 'sharepoint' AND "url" IS NOT NULL)
  );

ALTER TABLE "report_distributions"
  ADD CONSTRAINT "report_distributions_recipient" CHECK ("recipient" IN ('management', 'board'));

ALTER TABLE "surveys"
  ADD CONSTRAINT "surveys_scores" CHECK (
    ("q_clarity" IS NULL OR "q_clarity" BETWEEN 1 AND 5)
    AND ("q_usefulness" IS NULL OR "q_usefulness" BETWEEN 1 AND 5)
    AND ("q_conduct" IS NULL OR "q_conduct" BETWEEN 1 AND 5)
  );

ALTER TABLE "quarterly_reports"
  ADD CONSTRAINT "quarterly_reports_status" CHECK ("status" IN ('draft', 'sent', 'acknowledged')),
  ADD CONSTRAINT "quarterly_reports_period" CHECK ("period" ~ '^[0-9]{4}-Q[1-4]$');

ALTER TABLE "findings"
  ADD CONSTRAINT "findings_origin" CHECK ("origin" IN ('INF', 'INT')),
  ADD CONSTRAINT "findings_risk" CHECK ("risk" IN ('high', 'medium', 'low')),
  ADD CONSTRAINT "findings_status" CHECK ("status" IN (
    'awaiting_response', 'plan_pending_auditor', 'plan_pending_chief', 'plan_returned', 'disputed',
    'risk_pending_management', 'in_progress', 'evidence_pending_auditor', 'evidence_pending_chief',
    'completed', 'risk_accepted', 'dismissed'
  )),
  ADD CONSTRAINT "findings_progress" CHECK ("progress_pct" BETWEEN 0 AND 100),
  ADD CONSTRAINT "findings_reschedule_count" CHECK ("reschedule_count" >= 0);

ALTER TABLE "finding_deliverables"
  ADD CONSTRAINT "finding_deliverables_status" CHECK (
    "status" IN ('preparing', 'submitted', 'returned', 'pending_chief', 'approved')
  );

ALTER TABLE "evidences"
  ADD CONSTRAINT "evidences_kind" CHECK ("kind" IN ('nas', 'sharepoint')),
  ADD CONSTRAINT "evidences_source" CHECK (
    ("kind" = 'nas' AND "file_id" IS NOT NULL AND "sha256" IS NOT NULL)
    OR ("kind" = 'sharepoint' AND "url" IS NOT NULL)
  ),
  ADD CONSTRAINT "evidences_version" CHECK ("version" >= 1);

ALTER TABLE "action_plans"
  ADD CONSTRAINT "action_plans_kind" CHECK ("position_kind" IN ('accept', 'dispute', 'accept_risk')),
  ADD CONSTRAINT "action_plans_status" CHECK ("status" IN (
    'pending_auditor', 'pending_chief', 'approved', 'returned', 'dispute_open', 'dispute_accepted', 'superseded'
  ));

ALTER TABLE "risk_acceptances"
  ADD CONSTRAINT "risk_acceptances_status" CHECK (
    "status" IN ('pending_management', 'approved', 'rejected', 'acknowledged')
  );

ALTER TABLE "reschedules"
  ADD CONSTRAINT "reschedules_level" CHECK ("level" IN ('auditor', 'chief', 'management')),
  ADD CONSTRAINT "reschedules_status" CHECK ("status" IN ('pending', 'approved', 'rejected')),
  ADD CONSTRAINT "reschedules_dates" CHECK ("to_date" > "from_date");

ALTER TABLE "follow_up_checks"
  ADD CONSTRAINT "follow_up_checks_result" CHECK ("result" IS NULL OR "result" IN ('confirmed', 'recurrent'));

ALTER TABLE "files"
  ADD CONSTRAINT "files_storage" CHECK ("storage" IN ('nas', 'db'));

ALTER TABLE "outbox_messages"
  ADD CONSTRAINT "outbox_messages_status" CHECK ("status" IN ('pending', 'sent', 'failed'));

ALTER TABLE "imports"
  ADD CONSTRAINT "imports_kind" CHECK ("kind" IN ('plan_full', 'plan_activities'));

-- ───────────────────────────── Índices únicos y parciales ─────────────────────────────

-- El usuario se compara sin distinguir mayúsculas (la aplicación guarda el nombre en minúsculas).
CREATE UNIQUE INDEX "users_username_lower_key" ON "users" (lower("username"));
-- SoD-1: no puede haber dos usuarios activos con el mismo nombre completo.
CREATE UNIQUE INDEX "users_full_name_active_key" ON "users" (lower("full_name")) WHERE "active";

-- Un único titular vigente por cargo.
CREATE UNIQUE INDEX "position_holders_open_key" ON "position_holders" ("position_id") WHERE "to_date" IS NULL;

-- Un solo plan "vivo" por hallazgo.
CREATE UNIQUE INDEX "action_plans_live_key" ON "action_plans" ("finding_id")
  WHERE "status" NOT IN ('superseded', 'returned');

-- Una sola solicitud de riesgo asumido vigente por hallazgo.
CREATE UNIQUE INDEX "risk_acceptances_live_key" ON "risk_acceptances" ("finding_id") WHERE "status" <> 'rejected';

-- Una sola reprogramación pendiente por hallazgo.
CREATE UNIQUE INDEX "reschedules_pending_key" ON "reschedules" ("finding_id") WHERE "status" = 'pending';

-- Un solo cambio pendiente por actividad.
CREATE UNIQUE INDEX "plan_change_requests_pending_key" ON "plan_change_requests" ("activity_id")
  WHERE "status" = 'pending' AND "activity_id" IS NOT NULL;

-- Hallazgos abiertos (los más consultados).
CREATE INDEX "findings_open_idx" ON "findings" ("status", "due_date")
  WHERE "deleted_at" IS NULL AND "status" NOT IN ('completed', 'risk_accepted', 'dismissed');

-- ───────────────────────────── Tablas de solo inserción (04 §6) ─────────────────────────────

CREATE FUNCTION forbid_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'append-only table: %', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_logs_ro" BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER "audit_logs_no_truncate" BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE TRIGGER "plan_changes_ro" BEFORE UPDATE OR DELETE ON "plan_changes"
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER "plan_changes_no_truncate" BEFORE TRUNCATE ON "plan_changes"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE TRIGGER "finding_events_ro" BEFORE UPDATE OR DELETE ON "finding_events"
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER "finding_events_no_truncate" BEFORE TRUNCATE ON "finding_events"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE TRIGGER "evidence_access_logs_ro" BEFORE UPDATE OR DELETE ON "evidence_access_logs"
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER "evidence_access_logs_no_truncate" BEFORE TRUNCATE ON "evidence_access_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- ───────────────────────────── Cadena de hashes de la bitácora (08 §7) ─────────────────────────────
-- hash = sha256(prev_hash ‖ fila). La calcula el servidor de base de datos, no la aplicación.

CREATE FUNCTION audit_logs_compute_hash(prev text, r "audit_logs") RETURNS text AS $$
  SELECT encode(
    sha256(convert_to(
      prev || '|' || jsonb_build_array(
        r."id", to_char(r."at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        r."actor_id", r."actor_name", r."actor_role", host(r."ip"),
        r."action", r."entity", r."entity_id", r."before", r."after"
      )::text,
      'UTF8'
    )),
    'hex'
  )
$$ LANGUAGE sql IMMUTABLE;

CREATE FUNCTION audit_logs_chain() RETURNS trigger AS $$
DECLARE
  previous text;
BEGIN
  -- Serializa las inserciones para que la cadena tenga un único orden.
  PERFORM pg_advisory_xact_lock(7270001);
  -- El id se toma después del bloqueo, para que el orden por id sea el orden de la cadena.
  NEW."id" := nextval(pg_get_serial_sequence('audit_logs', 'id'));
  SELECT "hash" INTO previous FROM "audit_logs" ORDER BY "id" DESC LIMIT 1;
  NEW."prev_hash" := COALESCE(previous, repeat('0', 64));
  NEW."hash" := audit_logs_compute_hash(NEW."prev_hash", NEW);
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_logs_chain" BEFORE INSERT ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_chain();

-- Recorre la cadena. Devuelve una fila: cuántas filas se revisaron y la primera rota (si hay).
CREATE FUNCTION audit_logs_verify() RETURNS TABLE ("valid" boolean, "checked" bigint, "broken_id" bigint) AS $$
DECLARE
  r "audit_logs";
  expected_prev text := repeat('0', 64);
  count_rows bigint := 0;
BEGIN
  FOR r IN SELECT * FROM "audit_logs" ORDER BY "id" LOOP
    IF r."prev_hash" <> expected_prev OR r."hash" <> audit_logs_compute_hash(r."prev_hash", r) THEN
      RETURN QUERY SELECT false, count_rows, r."id";
      RETURN;
    END IF;
    expected_prev := r."hash";
    count_rows := count_rows + 1;
  END LOOP;
  RETURN QUERY SELECT true, count_rows, NULL::bigint;
END
$$ LANGUAGE plpgsql STABLE;

-- ───────────────────────────── Reglas de negocio en la base (04 §4) ─────────────────────────────

-- findings.origin = audit_reports.origin
CREATE FUNCTION findings_check_origin() RETURNS trigger AS $$
DECLARE
  report_origin text;
BEGIN
  SELECT "origin" INTO report_origin FROM "audit_reports" WHERE "id" = NEW."report_id";
  IF report_origin IS DISTINCT FROM NEW."origin" THEN
    RAISE EXCEPTION 'finding origin (%) must match report origin (%)', NEW."origin", report_origin
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "findings_origin_check" BEFORE INSERT OR UPDATE OF "origin", "report_id" ON "findings"
  FOR EACH ROW EXECUTE FUNCTION findings_check_origin();

-- Un informe solo se elimina en borrador o devuelto.
CREATE FUNCTION audit_reports_guard_delete() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (NEW."deleted_at" IS NOT NULL AND OLD."deleted_at" IS NULL) THEN
    IF OLD."status" NOT IN ('draft', 'returned') THEN
      RAISE EXCEPTION 'report % cannot be deleted in status %', OLD."code", OLD."status"
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_reports_guard_update" BEFORE UPDATE OF "deleted_at" ON "audit_reports"
  FOR EACH ROW EXECUTE FUNCTION audit_reports_guard_delete();
CREATE TRIGGER "audit_reports_guard_delete" BEFORE DELETE ON "audit_reports"
  FOR EACH ROW EXECUTE FUNCTION audit_reports_guard_delete();

-- Un cargo con hallazgos no se elimina.
CREATE FUNCTION positions_guard_delete() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."deleted_at" IS NOT NULL AND OLD."deleted_at" IS NULL))
     AND EXISTS (SELECT 1 FROM "findings" WHERE "position_id" = OLD."id") THEN
    RAISE EXCEPTION 'position % has findings and cannot be deleted', OLD."area"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "positions_guard_update" BEFORE UPDATE OF "deleted_at" ON "positions"
  FOR EACH ROW EXECUTE FUNCTION positions_guard_delete();
CREATE TRIGGER "positions_guard_delete" BEFORE DELETE ON "positions"
  FOR EACH ROW EXECUTE FUNCTION positions_guard_delete();

-- Un papel de trabajo con visto bueno no se quita.
CREATE FUNCTION workpapers_guard_delete() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."deleted_at" IS NOT NULL AND OLD."deleted_at" IS NULL))
     AND OLD."reviewed_at" IS NOT NULL THEN
    RAISE EXCEPTION 'reviewed workpaper % cannot be removed', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "workpapers_guard_update" BEFORE UPDATE OF "deleted_at" ON "workpapers"
  FOR EACH ROW EXECUTE FUNCTION workpapers_guard_delete();
CREATE TRIGGER "workpapers_guard_delete" BEFORE DELETE ON "workpapers"
  FOR EACH ROW EXECUTE FUNCTION workpapers_guard_delete();

-- Una evidencia de un entregable aprobado no se quita (se versiona).
CREATE FUNCTION evidences_guard_delete() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."deleted_at" IS NOT NULL AND OLD."deleted_at" IS NULL))
     AND EXISTS (
       SELECT 1 FROM "finding_deliverables" d WHERE d."id" = OLD."deliverable_id" AND d."status" = 'approved'
     ) THEN
    RAISE EXCEPTION 'evidence % belongs to an approved deliverable', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "evidences_guard_update" BEFORE UPDATE OF "deleted_at" ON "evidences"
  FOR EACH ROW EXECUTE FUNCTION evidences_guard_delete();
CREATE TRIGGER "evidences_guard_delete" BEFORE DELETE ON "evidences"
  FOR EACH ROW EXECUTE FUNCTION evidences_guard_delete();

-- Un plan solo se elimina en borrador.
CREATE FUNCTION audit_plans_guard_delete() RETURNS trigger AS $$
BEGIN
  IF NEW."deleted_at" IS NOT NULL AND OLD."deleted_at" IS NULL AND OLD."status" <> 'draft' THEN
    RAISE EXCEPTION 'plan % can only be deleted in draft', OLD."year"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_plans_guard_update" BEFORE UPDATE OF "deleted_at" ON "audit_plans"
  FOR EACH ROW EXECUTE FUNCTION audit_plans_guard_delete();
