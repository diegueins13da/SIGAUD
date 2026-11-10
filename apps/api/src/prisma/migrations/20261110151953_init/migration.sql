-- CreateTable
CREATE TABLE "organization" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "short_name" TEXT,
    "tax_id" VARCHAR(13),
    "city" TEXT,
    "segment" TEXT,
    "regulator_acronym" TEXT NOT NULL,
    "regulator_name" TEXT,
    "logo_file_id" UUID,
    "ref_assets" TEXT,
    "ref_portfolio" TEXT,
    "ref_delinquency" TEXT,
    "ref_members" TEXT,
    "ref_branches" TEXT,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "scale_size" SMALLINT NOT NULL DEFAULT 5,
    "approval_body" TEXT NOT NULL,
    "signer_prepared" TEXT,
    "signer_approved" TEXT,
    "submission_deadline" CHAR(5),
    "term_days_high" SMALLINT NOT NULL DEFAULT 90,
    "term_days_medium" SMALLINT NOT NULL DEFAULT 180,
    "term_days_low" SMALLINT NOT NULL DEFAULT 365,
    "due_soon_days" SMALLINT NOT NULL DEFAULT 15,
    "follow_up_days" SMALLINT NOT NULL DEFAULT 180,
    "report_code_inf" TEXT NOT NULL DEFAULT 'INF{aaaa}-{n}',
    "report_code_int" TEXT NOT NULL DEFAULT 'INT{aaaa}-{n}',
    "retention_years" SMALLINT NOT NULL DEFAULT 10,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "audit_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_scale_points" (
    "axis" TEXT NOT NULL,
    "value" SMALLINT NOT NULL,
    "name" TEXT NOT NULL,
    "criterion" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "risk_scale_points_pkey" PRIMARY KEY ("axis","value")
);

-- CreateTable
CREATE TABLE "risk_levels" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "from_score" SMALLINT NOT NULL,
    "color" TEXT NOT NULL,
    "audit_frequency" TEXT NOT NULL DEFAULT '',
    "sort" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "risk_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_team_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(10) NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "specialty" TEXT NOT NULL DEFAULT '',
    "user_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "audit_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "normative_activities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "periodicity" TEXT NOT NULL DEFAULT '',
    "suggested_hours" INTEGER NOT NULL DEFAULT 0,
    "responsible_member_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "normative_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicator_definitions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "criteria" TEXT NOT NULL DEFAULT '',
    "operator" TEXT NOT NULL,
    "target" SMALLINT NOT NULL,
    "kind" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "indicator_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert_rules" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "days" SMALLINT,
    "cc_roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "template_subject" TEXT NOT NULL DEFAULT '',
    "template_body" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "alert_rules_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "encrypted" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "username" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "auth_source" TEXT NOT NULL DEFAULT 'local',
    "external_id" TEXT,
    "password_hash" TEXT,
    "mfa_required" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failed_attempts" SMALLINT NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "base_role_key" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "mfa_secrets" (
    "user_id" UUID NOT NULL,
    "secret_enc" BYTEA NOT NULL,
    "recovery_codes_hash" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confirmed_at" TIMESTAMPTZ(6),

    CONSTRAINT "mfa_secrets_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "ip" INET,
    "user_agent" TEXT,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "csrf_token" TEXT,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "period" TEXT,
    "certified_by" UUID NOT NULL,
    "certified_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kept" INTEGER NOT NULL,
    "revoked" INTEGER NOT NULL,

    CONSTRAINT "access_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_review_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "review_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "decision" TEXT NOT NULL,

    CONSTRAINT "access_review_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "area" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "email_alias" TEXT,
    "manager_name" TEXT,
    "manager_email" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "position_holders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "position_id" UUID NOT NULL,
    "holder_name" TEXT NOT NULL,
    "holder_email" TEXT NOT NULL,
    "user_id" UUID,
    "from_date" DATE NOT NULL,
    "to_date" DATE,
    "handover_ack_at" TIMESTAMPTZ(6),
    "handover_token_hash" TEXT,

    CONSTRAINT "position_holders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "substitutions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "position_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "user_id" UUID,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "ended_at" TIMESTAMPTZ(6),

    CONSTRAINT "substitutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "year" SMALLINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "approval_minutes" TEXT,
    "approved_at" TIMESTAMPTZ(6),
    "approved_by" UUID,
    "submitted_at" DATE,
    "origin" TEXT NOT NULL DEFAULT 'blank',
    "context" JSONB NOT NULL DEFAULT '[]',
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "gaps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "audit_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_capacity" (
    "plan_id" UUID NOT NULL,
    "people" SMALLINT NOT NULL,
    "work_days" SMALLINT NOT NULL,
    "hours_per_day" SMALLINT NOT NULL,
    "training_hours" SMALLINT NOT NULL,
    "admin_pct" SMALLINT NOT NULL,
    "reserve_pct" SMALLINT NOT NULL,

    CONSTRAINT "plan_capacity_pkey" PRIMARY KEY ("plan_id")
);

-- CreateTable
CREATE TABLE "plan_extra_hours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "follow_up_hours" INTEGER NOT NULL DEFAULT 0,
    "reporting_hours" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "plan_extra_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_units" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "code" VARCHAR(10) NOT NULL,
    "name" TEXT NOT NULL,
    "owner" TEXT NOT NULL DEFAULT '',
    "regulation" TEXT NOT NULL DEFAULT '',
    "impact" SMALLINT NOT NULL,
    "probability" SMALLINT NOT NULL,
    "last_audit" TEXT,
    "normative" BOOLEAN NOT NULL DEFAULT false,
    "justification" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "plan_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_activities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "unit_code" VARCHAR(10),
    "code" VARCHAR(10) NOT NULL,
    "name" TEXT NOT NULL,
    "objective" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "months" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
    "period_text" TEXT,
    "unplanned" BOOLEAN NOT NULL DEFAULT false,
    "actual_hours" INTEGER,
    "fieldwork_days" INTEGER,
    "report_id" UUID,
    "pending_change_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "plan_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_activity_hours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "activity_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "hours" INTEGER NOT NULL,

    CONSTRAINT "plan_activity_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_starts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "activity_id" UUID NOT NULL,
    "program_ref" TEXT NOT NULL,
    "notified_position_id" UUID,
    "independence_declared_by" UUID NOT NULL,
    "declared_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "return_note" TEXT,

    CONSTRAINT "activity_starts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_change_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "activity_id" UUID,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "requested_by" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_by" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,

    CONSTRAINT "plan_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_name" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "object" TEXT NOT NULL,
    "before" TEXT,
    "after" TEXT,
    "reason" TEXT,
    "draft_phase" BOOLEAN NOT NULL DEFAULT false,
    "change_request_id" UUID,

    CONSTRAINT "plan_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_indicator_values" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "indicator_key" TEXT NOT NULL,
    "value" SMALLINT NOT NULL,
    "recorded_by" UUID,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_indicator_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "activity_id" UUID,
    "issued_at" TIMESTAMPTZ(6),
    "issued_by" UUID,
    "return_note" TEXT,
    "nas_folder" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "audit_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workpapers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "file_id" UUID,
    "url" TEXT,
    "uploaded_by" UUID NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "workpapers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "closing_meetings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "held_on" DATE NOT NULL,
    "minutes_number" TEXT NOT NULL,
    "attendees" TEXT NOT NULL DEFAULT '',
    "written_response" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "closing_meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_distributions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "recipient" TEXT NOT NULL,
    "acknowledged_by" UUID,
    "acknowledged_at" TIMESTAMPTZ(6),

    CONSTRAINT "report_distributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "surveys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "position_id" UUID NOT NULL,
    "q_clarity" SMALLINT,
    "q_usefulness" SMALLINT,
    "q_conduct" SMALLINT,
    "comment" TEXT,
    "answered_by" UUID,
    "answered_at" TIMESTAMPTZ(6),

    CONSTRAINT "surveys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quarterly_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "period" CHAR(7) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "sent_at" TIMESTAMPTZ(6),
    "sent_by" UUID,
    "board_minutes" TEXT,
    "acknowledged_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quarterly_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "findings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "report_id" UUID NOT NULL,
    "origin" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "condition" TEXT NOT NULL DEFAULT '',
    "criterion" TEXT NOT NULL DEFAULT '',
    "root_cause" TEXT NOT NULL DEFAULT '',
    "recommendation" TEXT NOT NULL DEFAULT '',
    "risk" TEXT NOT NULL,
    "position_id" UUID NOT NULL,
    "raised_by" UUID,
    "raised_by_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'awaiting_response',
    "progress_pct" SMALLINT NOT NULL DEFAULT 0,
    "due_date" DATE,
    "original_due_date" DATE,
    "reschedule_count" SMALLINT NOT NULL DEFAULT 0,
    "closed_at" DATE,
    "recurrence_of_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finding_deliverables" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "finding_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'preparing',
    "return_note" TEXT,
    "validated_by" UUID,
    "validated_at" TIMESTAMPTZ(6),
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(6),

    CONSTRAINT "finding_deliverables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "deliverable_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "file_id" UUID,
    "url" TEXT,
    "display_name" TEXT NOT NULL,
    "base_name" TEXT NOT NULL,
    "version" SMALLINT NOT NULL DEFAULT 1,
    "sha256" CHAR(64),
    "size_bytes" BIGINT NOT NULL DEFAULT 0,
    "uploaded_by" UUID NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_access_logs" (
    "id" BIGSERIAL NOT NULL,
    "evidence_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" INET,

    CONSTRAINT "evidence_access_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "finding_id" UUID NOT NULL,
    "position_kind" TEXT NOT NULL,
    "action" TEXT,
    "executor" TEXT,
    "proposed_date" DATE,
    "exceeds_term" BOOLEAN NOT NULL DEFAULT false,
    "argument" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending_auditor',
    "review_note" TEXT,
    "submitted_by" UUID NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "chief_reviewed_by" UUID,
    "chief_reviewed_at" TIMESTAMPTZ(6),

    CONSTRAINT "action_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_acceptances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "finding_id" UUID NOT NULL,
    "justification" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_management',
    "requested_by" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "board_minutes" TEXT,
    "acknowledged_at" TIMESTAMPTZ(6),

    CONSTRAINT "risk_acceptances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reschedules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "finding_id" UUID NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "requested_by" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,

    CONSTRAINT "reschedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_up_checks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "finding_id" UUID NOT NULL,
    "due_on" DATE NOT NULL,
    "result" TEXT,
    "note" TEXT,
    "checked_by" UUID,
    "checked_at" TIMESTAMPTZ(6),
    "new_finding_id" UUID,

    CONSTRAINT "follow_up_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finding_events" (
    "id" BIGSERIAL NOT NULL,
    "finding_id" UUID NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "finding_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "storage" TEXT NOT NULL,
    "relative_path" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "scanned" BOOLEAN NOT NULL DEFAULT false,
    "content" BYTEA,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "link" TEXT,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "to" TEXT[],
    "cc" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "subject" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" SMALLINT NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "dedupe_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "summary" JSONB NOT NULL DEFAULT '{}',
    "warnings" JSONB NOT NULL DEFAULT '[]',
    "payload" JSONB,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_name" TEXT,
    "actor_role" TEXT,
    "ip" INET,
    "action" TEXT NOT NULL,
    "entity" TEXT,
    "entity_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "prev_hash" CHAR(64) NOT NULL DEFAULT '',
    "hash" CHAR(64) NOT NULL DEFAULT '',

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "risk_levels_from_score_key" ON "risk_levels"("from_score");

-- CreateIndex
CREATE UNIQUE INDEX "audit_team_members_code_key" ON "audit_team_members"("code");

-- CreateIndex
CREATE UNIQUE INDEX "indicator_definitions_key_key" ON "indicator_definitions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "access_review_items_review_id_user_id_key" ON "access_review_items"("review_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "positions_area_key" ON "positions"("area");

-- CreateIndex
CREATE INDEX "position_holders_position_id_idx" ON "position_holders"("position_id");

-- CreateIndex
CREATE INDEX "substitutions_position_id_idx" ON "substitutions"("position_id");

-- CreateIndex
CREATE UNIQUE INDEX "audit_plans_year_key" ON "audit_plans"("year");

-- CreateIndex
CREATE UNIQUE INDEX "plan_extra_hours_plan_id_member_id_key" ON "plan_extra_hours"("plan_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "plan_units_plan_id_code_key" ON "plan_units"("plan_id", "code");

-- CreateIndex
CREATE INDEX "plan_activities_report_id_idx" ON "plan_activities"("report_id");

-- CreateIndex
CREATE UNIQUE INDEX "plan_activities_plan_id_code_key" ON "plan_activities"("plan_id", "code");

-- CreateIndex
CREATE INDEX "plan_activity_hours_member_id_idx" ON "plan_activity_hours"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "plan_activity_hours_activity_id_member_id_key" ON "plan_activity_hours"("activity_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "activity_starts_activity_id_key" ON "activity_starts"("activity_id");

-- CreateIndex
CREATE INDEX "plan_change_requests_plan_id_status_idx" ON "plan_change_requests"("plan_id", "status");

-- CreateIndex
CREATE INDEX "plan_changes_plan_id_at_idx" ON "plan_changes"("plan_id", "at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "plan_indicator_values_plan_id_indicator_key_key" ON "plan_indicator_values"("plan_id", "indicator_key");

-- CreateIndex
CREATE UNIQUE INDEX "audit_reports_code_key" ON "audit_reports"("code");

-- CreateIndex
CREATE INDEX "audit_reports_status_idx" ON "audit_reports"("status");

-- CreateIndex
CREATE INDEX "workpapers_report_id_idx" ON "workpapers"("report_id");

-- CreateIndex
CREATE UNIQUE INDEX "closing_meetings_report_id_key" ON "closing_meetings"("report_id");

-- CreateIndex
CREATE UNIQUE INDEX "report_distributions_report_id_recipient_key" ON "report_distributions"("report_id", "recipient");

-- CreateIndex
CREATE UNIQUE INDEX "surveys_report_id_position_id_key" ON "surveys"("report_id", "position_id");

-- CreateIndex
CREATE UNIQUE INDEX "quarterly_reports_period_key" ON "quarterly_reports"("period");

-- CreateIndex
CREATE UNIQUE INDEX "findings_code_key" ON "findings"("code");

-- CreateIndex
CREATE INDEX "findings_position_id_status_idx" ON "findings"("position_id", "status");

-- CreateIndex
CREATE INDEX "findings_report_id_idx" ON "findings"("report_id");

-- CreateIndex
CREATE INDEX "findings_status_due_date_idx" ON "findings"("status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "finding_deliverables_finding_id_key" ON "finding_deliverables"("finding_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidences_deliverable_id_base_name_version_key" ON "evidences"("deliverable_id", "base_name", "version");

-- CreateIndex
CREATE INDEX "evidence_access_logs_evidence_id_idx" ON "evidence_access_logs"("evidence_id");

-- CreateIndex
CREATE INDEX "action_plans_finding_id_idx" ON "action_plans"("finding_id");

-- CreateIndex
CREATE INDEX "risk_acceptances_finding_id_idx" ON "risk_acceptances"("finding_id");

-- CreateIndex
CREATE INDEX "reschedules_finding_id_idx" ON "reschedules"("finding_id");

-- CreateIndex
CREATE UNIQUE INDEX "follow_up_checks_finding_id_key" ON "follow_up_checks"("finding_id");

-- CreateIndex
CREATE INDEX "follow_up_checks_due_on_idx" ON "follow_up_checks"("due_on");

-- CreateIndex
CREATE INDEX "finding_events_finding_id_at_idx" ON "finding_events"("finding_id", "at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_messages_dedupe_key_key" ON "outbox_messages"("dedupe_key");

-- CreateIndex
CREATE INDEX "outbox_messages_status_created_at_idx" ON "outbox_messages"("status", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_entity_id_idx" ON "audit_logs"("entity", "entity_id");

-- AddForeignKey
ALTER TABLE "organization" ADD CONSTRAINT "organization_logo_file_id_fkey" FOREIGN KEY ("logo_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_team_members" ADD CONSTRAINT "audit_team_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "normative_activities" ADD CONSTRAINT "normative_activities_responsible_member_id_fkey" FOREIGN KEY ("responsible_member_id") REFERENCES "audit_team_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_secrets" ADD CONSTRAINT "mfa_secrets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_review_items" ADD CONSTRAINT "access_review_items_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "access_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_review_items" ADD CONSTRAINT "access_review_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_holders" ADD CONSTRAINT "position_holders_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_capacity" ADD CONSTRAINT "plan_capacity_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_extra_hours" ADD CONSTRAINT "plan_extra_hours_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_extra_hours" ADD CONSTRAINT "plan_extra_hours_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "audit_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_units" ADD CONSTRAINT "plan_units_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_plan_id_unit_code_fkey" FOREIGN KEY ("plan_id", "unit_code") REFERENCES "plan_units"("plan_id", "code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "audit_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_pending_change_id_fkey" FOREIGN KEY ("pending_change_id") REFERENCES "plan_change_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activity_hours" ADD CONSTRAINT "plan_activity_hours_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "plan_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activity_hours" ADD CONSTRAINT "plan_activity_hours_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "audit_team_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_starts" ADD CONSTRAINT "activity_starts_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "plan_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_starts" ADD CONSTRAINT "activity_starts_notified_position_id_fkey" FOREIGN KEY ("notified_position_id") REFERENCES "positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_change_requests" ADD CONSTRAINT "plan_change_requests_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_change_requests" ADD CONSTRAINT "plan_change_requests_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "plan_activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_changes" ADD CONSTRAINT "plan_changes_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_indicator_values" ADD CONSTRAINT "plan_indicator_values_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "audit_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_reports" ADD CONSTRAINT "audit_reports_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "plan_activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workpapers" ADD CONSTRAINT "workpapers_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "audit_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workpapers" ADD CONSTRAINT "workpapers_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closing_meetings" ADD CONSTRAINT "closing_meetings_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "audit_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_distributions" ADD CONSTRAINT "report_distributions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "audit_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "audit_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "audit_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "findings" ADD CONSTRAINT "findings_recurrence_of_id_fkey" FOREIGN KEY ("recurrence_of_id") REFERENCES "findings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding_deliverables" ADD CONSTRAINT "finding_deliverables_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "findings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_deliverable_id_fkey" FOREIGN KEY ("deliverable_id") REFERENCES "finding_deliverables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_plans" ADD CONSTRAINT "action_plans_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "findings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_acceptances" ADD CONSTRAINT "risk_acceptances_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "findings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reschedules" ADD CONSTRAINT "reschedules_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "findings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_checks" ADD CONSTRAINT "follow_up_checks_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "findings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up_checks" ADD CONSTRAINT "follow_up_checks_new_finding_id_fkey" FOREIGN KEY ("new_finding_id") REFERENCES "findings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding_events" ADD CONSTRAINT "finding_events_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "findings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
