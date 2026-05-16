BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE SCHEMA IF NOT EXISTS users;
CREATE SCHEMA IF NOT EXISTS affiliates;
CREATE SCHEMA IF NOT EXISTS schools;
CREATE SCHEMA IF NOT EXISTS municipality;
CREATE SCHEMA IF NOT EXISTS audit;

-- ============================================================================
-- users
-- ============================================================================

CREATE TYPE users.user_status AS ENUM (
  'ACTIVE',
  'INVITED',
  'SUSPENDED',
  'DELETED'
);

CREATE TYPE users.role_code AS ENUM (
  'ROLE_ADMIN_MUNICIPALITY',
  'ROLE_FINANCE_MUNICIPALITY',
  'ROLE_AFFILIATE_MANAGER',
  'ROLE_AFFILIATE_COACH',
  'ROLE_PARENT',
  'ROLE_SCHOOL_VALIDATOR'
);

CREATE TYPE users.role_scope_type AS ENUM (
  'GLOBAL',
  'MUNICIPALITY',
  'AFFILIATE',
  'SCHOOL',
  'STUDENT'
);

CREATE TYPE users.parent_relationship_type AS ENUM (
  'MOTHER',
  'FATHER',
  'GUARDIAN',
  'OTHER'
);

CREATE TYPE users.student_status AS ENUM (
  'ACTIVE',
  'INACTIVE',
  'GRADUATED',
  'TRANSFERRED'
);

CREATE TABLE users.user_account (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email CITEXT NOT NULL UNIQUE,
  phone_e164 VARCHAR(20) UNIQUE,
  password_hash TEXT NOT NULL,
  status users.user_status NOT NULL DEFAULT 'ACTIVE',
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_users_user_account_status ON users.user_account(status);

CREATE TABLE users.user_role_assignment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users.user_account(id),
  role users.role_code NOT NULL,
  scope_type users.role_scope_type NOT NULL DEFAULT 'GLOBAL',
  scope_ref_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  active_until DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (active_until IS NULL OR active_until >= active_from)
);

CREATE UNIQUE INDEX ux_users_role_assignment_active
  ON users.user_role_assignment (
    user_id,
    role,
    scope_type,
    (COALESCE(scope_ref_id, '00000000-0000-0000-0000-000000000000'::UUID))
  )
  WHERE is_active = TRUE;

CREATE INDEX idx_users_role_assignment_role ON users.user_role_assignment(role);

CREATE TABLE users.parent_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users.user_account(id),
  national_id_hash VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

CREATE TABLE users.student_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_student_code VARCHAR(100),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  birth_date DATE,
  status users.student_status NOT NULL DEFAULT 'ACTIVE',
  home_school_id_ref UUID,
  home_school_class_id_ref UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

CREATE INDEX idx_users_student_profile_school_ref ON users.student_profile(home_school_id_ref);

CREATE TABLE users.parent_student_link (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_profile_id UUID NOT NULL REFERENCES users.parent_profile(id),
  student_id UUID NOT NULL REFERENCES users.student_profile(id),
  relationship_type users.parent_relationship_type NOT NULL,
  is_primary_guardian BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  UNIQUE(parent_profile_id, student_id)
);

CREATE INDEX idx_users_parent_student_link_student ON users.parent_student_link(student_id);

CREATE TABLE users.user_session (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users.user_account(id),
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (expires_at > created_at)
);

CREATE INDEX idx_users_user_session_user_id ON users.user_session(user_id);

COMMENT ON COLUMN users.student_profile.home_school_id_ref IS
  'Logical reference to schools.school.id';
COMMENT ON COLUMN users.student_profile.home_school_class_id_ref IS
  'Logical reference to schools.school_class.id';

-- ============================================================================
-- schools
-- ============================================================================

CREATE TYPE schools.school_type AS ENUM (
  'PUBLIC',
  'PRIVATE'
);

CREATE TYPE schools.enrollment_validation_status AS ENUM (
  'PENDING',
  'VALIDATED',
  'REJECTED',
  'REVOKED'
);

CREATE TABLE schools.school (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  school_type schools.school_type NOT NULL DEFAULT 'PUBLIC',
  address_line VARCHAR(255),
  city VARCHAR(100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

CREATE TABLE schools.school_class (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools.school(id),
  academic_year VARCHAR(9) NOT NULL,
  grade_level SMALLINT NOT NULL,
  class_label VARCHAR(20) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (grade_level BETWEEN 0 AND 12),
  CHECK (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
  UNIQUE(school_id, academic_year, grade_level, class_label)
);

CREATE TABLE schools.school_validator (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools.school(id),
  user_id_ref UUID NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  UNIQUE(school_id, user_id_ref)
);

CREATE TABLE schools.student_enrollment_validation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id_ref UUID NOT NULL,
  school_id UUID NOT NULL REFERENCES schools.school(id),
  school_class_id UUID REFERENCES schools.school_class(id),
  academic_year VARCHAR(9) NOT NULL,
  validation_status schools.enrollment_validation_status NOT NULL DEFAULT 'PENDING',
  validated_by_user_id_ref UUID,
  validated_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (academic_year ~ '^[0-9]{4}-[0-9]{4}$')
);

CREATE UNIQUE INDEX ux_schools_student_validation_year
  ON schools.student_enrollment_validation(student_id_ref, academic_year);

CREATE INDEX idx_schools_validation_status
  ON schools.student_enrollment_validation(validation_status);

COMMENT ON COLUMN schools.school_validator.user_id_ref IS
  'Logical reference to users.user_account.id';
COMMENT ON COLUMN schools.student_enrollment_validation.student_id_ref IS
  'Logical reference to users.student_profile.id';
COMMENT ON COLUMN schools.student_enrollment_validation.validated_by_user_id_ref IS
  'Logical reference to users.user_account.id';

-- ============================================================================
-- affiliates
-- ============================================================================

CREATE TYPE affiliates.affiliate_status AS ENUM (
  'PENDING_APPROVAL',
  'ACTIVE',
  'SUSPENDED',
  'TERMINATED'
);

CREATE TYPE affiliates.affiliate_member_role AS ENUM (
  'MANAGER',
  'COACH',
  'STAFF'
);

CREATE TYPE affiliates.monthly_enrollment_status AS ENUM (
  'PENDING',
  'ACTIVE',
  'CANCELLED',
  'TRANSFERRED',
  'CLOSED'
);

CREATE TYPE affiliates.planned_session_status AS ENUM (
  'PLANNED',
  'COMPLETED',
  'CANCELLED',
  'RESCHEDULED'
);

CREATE TYPE affiliates.attendance_status AS ENUM (
  'ABSENT_NEUTRAL',
  'PRESENT',
  'MEDICAL_PENDING_DOCUMENT',
  'MEDICAL_VALID',
  'MEDICAL_REJECTED'
);

CREATE TYPE affiliates.attendance_source AS ENUM (
  'MANUAL_CLICK',
  'BULK_MARK_PRESENT',
  'SYSTEM_UPDATE'
);

CREATE TYPE affiliates.attendance_change_reason AS ENUM (
  'MANUAL_UPDATE',
  'BULK_UPDATE',
  'DOCUMENT_VALIDATED',
  'DOCUMENT_REJECTED',
  'MONTH_REOPEN',
  'SYSTEM_RECALCULATION'
);

CREATE TYPE affiliates.monthly_closure_status AS ENUM (
  'OPEN',
  'CLOSED',
  'REOPEN_REQUESTED',
  'REOPENED'
);

CREATE TABLE affiliates.affiliate (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name VARCHAR(255) NOT NULL,
  trade_name VARCHAR(255),
  tax_id VARCHAR(50) NOT NULL UNIQUE,
  registration_no VARCHAR(100),
  iban VARCHAR(34) NOT NULL,
  contact_email CITEXT,
  contact_phone VARCHAR(20),
  status affiliates.affiliate_status NOT NULL DEFAULT 'PENDING_APPROVAL',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

CREATE INDEX idx_affiliates_affiliate_status ON affiliates.affiliate(status);

CREATE TABLE affiliates.affiliate_sport (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  sport_code VARCHAR(50) NOT NULL,
  sport_name VARCHAR(100) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  UNIQUE(affiliate_id, sport_code)
);

CREATE TABLE affiliates.affiliate_member (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  user_id_ref UUID NOT NULL,
  member_role affiliates.affiliate_member_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  active_until DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (active_until IS NULL OR active_until >= active_from),
  UNIQUE(affiliate_id, user_id_ref, member_role)
);

CREATE TABLE affiliates.training_group (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  affiliate_sport_id UUID REFERENCES affiliates.affiliate_sport(id),
  group_code VARCHAR(50) NOT NULL,
  group_name VARCHAR(100) NOT NULL,
  age_min SMALLINT,
  age_max SMALLINT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (age_min IS NULL OR age_min >= 3),
  CHECK (age_max IS NULL OR age_max <= 25),
  CHECK (age_min IS NULL OR age_max IS NULL OR age_min <= age_max),
  UNIQUE(affiliate_id, group_code)
);

CREATE TABLE affiliates.monthly_enrollment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_cycle_id_ref UUID NOT NULL,
  token_id_ref UUID NOT NULL,
  student_id_ref UUID NOT NULL,
  parent_user_id_ref UUID,
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  training_group_id UUID REFERENCES affiliates.training_group(id),
  enrollment_status affiliates.monthly_enrollment_status NOT NULL DEFAULT 'PENDING',
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  associated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disassociated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (disassociated_at IS NULL OR disassociated_at >= associated_at)
);

CREATE UNIQUE INDEX ux_affiliates_monthly_enrollment_current
  ON affiliates.monthly_enrollment(student_id_ref, program_cycle_id_ref)
  WHERE is_current = TRUE;

CREATE INDEX idx_affiliates_monthly_enrollment_affiliate
  ON affiliates.monthly_enrollment(affiliate_id, program_cycle_id_ref, enrollment_status);

CREATE TABLE affiliates.planned_session (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  training_group_id UUID REFERENCES affiliates.training_group(id),
  program_cycle_id_ref UUID NOT NULL,
  session_date DATE NOT NULL,
  starts_at TIME NOT NULL,
  ends_at TIME NOT NULL,
  session_status affiliates.planned_session_status NOT NULL DEFAULT 'PLANNED',
  rescheduled_from_session_id UUID REFERENCES affiliates.planned_session(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (ends_at > starts_at),
  UNIQUE(training_group_id, session_date, starts_at)
);

CREATE INDEX idx_affiliates_planned_session_cycle
  ON affiliates.planned_session(program_cycle_id_ref, session_status);

CREATE TABLE affiliates.attendance_record (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  planned_session_id UUID NOT NULL REFERENCES affiliates.planned_session(id),
  enrollment_id UUID NOT NULL REFERENCES affiliates.monthly_enrollment(id),
  student_id_ref UUID NOT NULL,
  attendance_status affiliates.attendance_status NOT NULL DEFAULT 'ABSENT_NEUTRAL',
  status_source affiliates.attendance_source NOT NULL DEFAULT 'MANUAL_CLICK',
  medical_document_id_ref UUID,
  medical_reason_note TEXT,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  marked_by_user_id_ref UUID,
  last_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_changed_by_user_id_ref UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  UNIQUE(planned_session_id, enrollment_id)
);

CREATE INDEX idx_affiliates_attendance_status
  ON affiliates.attendance_record(attendance_status);

CREATE TABLE affiliates.attendance_change_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_record_id UUID NOT NULL REFERENCES affiliates.attendance_record(id),
  old_status affiliates.attendance_status NOT NULL,
  new_status affiliates.attendance_status NOT NULL,
  change_reason affiliates.attendance_change_reason NOT NULL,
  note TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by_user_id_ref UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID
);

CREATE INDEX idx_affiliates_attendance_change_log_record
  ON affiliates.attendance_change_log(attendance_record_id, changed_at);

CREATE TABLE affiliates.monthly_closure (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  program_cycle_id_ref UUID NOT NULL,
  closure_status affiliates.monthly_closure_status NOT NULL DEFAULT 'OPEN',
  closed_at TIMESTAMPTZ,
  closed_by_user_id_ref UUID,
  reopened_at TIMESTAMPTZ,
  reopened_by_user_id_ref UUID,
  reopen_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  UNIQUE(affiliate_id, program_cycle_id_ref)
);

COMMENT ON COLUMN affiliates.affiliate_member.user_id_ref IS
  'Logical reference to users.user_account.id';
COMMENT ON COLUMN affiliates.monthly_enrollment.program_cycle_id_ref IS
  'Logical reference to municipality.program_cycle.id';
COMMENT ON COLUMN affiliates.monthly_enrollment.token_id_ref IS
  'Logical reference to municipality.monthly_token.id';
COMMENT ON COLUMN affiliates.monthly_enrollment.student_id_ref IS
  'Logical reference to users.student_profile.id';
COMMENT ON COLUMN affiliates.monthly_enrollment.parent_user_id_ref IS
  'Logical reference to users.user_account.id';
COMMENT ON COLUMN affiliates.attendance_record.medical_document_id_ref IS
  'Logical reference to audit.document.id';

-- ============================================================================
-- municipality
-- ============================================================================

CREATE TYPE municipality.program_cycle_status AS ENUM (
  'DRAFT',
  'ACTIVE',
  'CLOSING',
  'CLOSED',
  'ARCHIVED'
);

CREATE TYPE municipality.budget_status AS ENUM (
  'PLANNED',
  'APPROVED',
  'LOCKED',
  'CLOSED'
);

CREATE TYPE municipality.token_status AS ENUM (
  'GENERATED',
  'ASSIGNED_TO_AFFILIATE',
  'ELIGIBLE_FOR_SETTLEMENT',
  'INELIGIBLE',
  'SETTLED',
  'EXPIRED',
  'CANCELLED'
);

CREATE TYPE municipality.reimbursement_proposal_status AS ENUM (
  'DRAFT',
  'PENDING_AFFILIATE_CONFIRMATION',
  'CONFIRMED_BY_AFFILIATE',
  'SUBMITTED_TO_MUNICIPALITY',
  'APPROVED',
  'REJECTED',
  'PAID',
  'CANCELLED'
);

CREATE TYPE municipality.reimbursement_line_status AS ENUM (
  'INCLUDED',
  'EXCLUDED',
  'ADJUSTED'
);

CREATE TYPE municipality.payment_batch_status AS ENUM (
  'DRAFT',
  'EXPORTED',
  'SENT_TO_TREASURY',
  'SETTLED',
  'PARTIALLY_SETTLED',
  'FAILED',
  'CANCELLED'
);

CREATE TYPE municipality.payment_export_type AS ENUM (
  'XML_TREASURY'
);

CREATE TYPE municipality.payment_export_status AS ENUM (
  'GENERATED',
  'DOWNLOADED',
  'INVALIDATED'
);

CREATE TYPE municipality.payment_item_status AS ENUM (
  'PENDING',
  'SENT',
  'CONFIRMED',
  'FAILED'
);

CREATE TABLE municipality.program_cycle (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_code VARCHAR(20) NOT NULL UNIQUE,
  cycle_year SMALLINT NOT NULL,
  cycle_month SMALLINT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  points_per_student INTEGER NOT NULL DEFAULT 250,
  attendance_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 50.00,
  status municipality.program_cycle_status NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (cycle_month BETWEEN 1 AND 12),
  CHECK (period_end >= period_start),
  CHECK (points_per_student > 0),
  CHECK (attendance_threshold_pct >= 0 AND attendance_threshold_pct <= 100),
  UNIQUE(cycle_year, cycle_month)
);

CREATE TABLE municipality.budget_allocation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_cycle_id UUID NOT NULL REFERENCES municipality.program_cycle(id),
  total_budget_cents BIGINT NOT NULL,
  reserved_budget_cents BIGINT NOT NULL DEFAULT 0,
  consumed_budget_cents BIGINT NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'RON',
  status municipality.budget_status NOT NULL DEFAULT 'PLANNED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (total_budget_cents >= 0),
  CHECK (reserved_budget_cents >= 0),
  CHECK (consumed_budget_cents >= 0),
  CHECK (reserved_budget_cents <= total_budget_cents),
  CHECK (consumed_budget_cents <= total_budget_cents),
  UNIQUE(program_cycle_id)
);

CREATE TABLE municipality.monthly_token (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_cycle_id UUID NOT NULL REFERENCES municipality.program_cycle(id),
  student_id_ref UUID NOT NULL,
  parent_user_id_ref UUID,
  token_code VARCHAR(128) NOT NULL UNIQUE,
  points_allocated INTEGER NOT NULL DEFAULT 250,
  token_status municipality.token_status NOT NULL DEFAULT 'GENERATED',
  assigned_affiliate_id_ref UUID,
  assigned_at TIMESTAMPTZ,
  invalidated_reason TEXT,
  eligible_at TIMESTAMPTZ,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (points_allocated > 0),
  UNIQUE(program_cycle_id, student_id_ref)
);

CREATE INDEX idx_municipality_monthly_token_status
  ON municipality.monthly_token(program_cycle_id, token_status);

CREATE TABLE municipality.eligibility_result (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_cycle_id UUID NOT NULL REFERENCES municipality.program_cycle(id),
  token_id UUID NOT NULL REFERENCES municipality.monthly_token(id),
  affiliate_id_ref UUID NOT NULL,
  student_id_ref UUID NOT NULL,
  total_sessions INTEGER NOT NULL DEFAULT 0,
  attended_sessions INTEGER NOT NULL DEFAULT 0,
  medical_valid_sessions INTEGER NOT NULL DEFAULT 0,
  qualifying_sessions INTEGER NOT NULL DEFAULT 0,
  threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 50.00,
  achieved_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  is_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  calculation_version INTEGER NOT NULL DEFAULT 1,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  calculated_by_user_id_ref UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (total_sessions >= 0),
  CHECK (attended_sessions >= 0),
  CHECK (medical_valid_sessions >= 0),
  CHECK (qualifying_sessions >= 0),
  CHECK (threshold_pct >= 0 AND threshold_pct <= 100),
  CHECK (achieved_pct >= 0 AND achieved_pct <= 100),
  CHECK (calculation_version > 0)
);

CREATE UNIQUE INDEX ux_municipality_eligibility_result_current
  ON municipality.eligibility_result(token_id)
  WHERE is_current = TRUE;

CREATE TABLE municipality.reimbursement_proposal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_cycle_id UUID NOT NULL REFERENCES municipality.program_cycle(id),
  affiliate_id_ref UUID NOT NULL,
  proposal_status municipality.reimbursement_proposal_status NOT NULL DEFAULT 'DRAFT',
  proposed_points INTEGER NOT NULL DEFAULT 0,
  proposed_amount_cents BIGINT NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'RON',
  confirmed_at TIMESTAMPTZ,
  confirmed_by_user_id_ref UUID,
  approved_at TIMESTAMPTZ,
  approved_by_user_id_ref UUID,
  rejected_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (proposed_points >= 0),
  CHECK (proposed_amount_cents >= 0),
  UNIQUE(program_cycle_id, affiliate_id_ref)
);

CREATE INDEX idx_municipality_reimbursement_proposal_status
  ON municipality.reimbursement_proposal(program_cycle_id, proposal_status);

CREATE TABLE municipality.reimbursement_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES municipality.reimbursement_proposal(id),
  token_id UUID NOT NULL REFERENCES municipality.monthly_token(id),
  student_id_ref UUID NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  amount_cents BIGINT NOT NULL DEFAULT 0,
  line_status municipality.reimbursement_line_status NOT NULL DEFAULT 'INCLUDED',
  line_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (points >= 0),
  CHECK (amount_cents >= 0),
  UNIQUE(proposal_id, token_id)
);

CREATE TABLE municipality.payment_batch (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_cycle_id UUID NOT NULL REFERENCES municipality.program_cycle(id),
  batch_reference VARCHAR(64) NOT NULL UNIQUE,
  batch_status municipality.payment_batch_status NOT NULL DEFAULT 'DRAFT',
  total_amount_cents BIGINT NOT NULL DEFAULT 0,
  total_affiliates INTEGER NOT NULL DEFAULT 0,
  created_by_user_id_ref UUID,
  exported_at TIMESTAMPTZ,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (total_amount_cents >= 0),
  CHECK (total_affiliates >= 0)
);

CREATE TABLE municipality.payment_batch_item (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_batch_id UUID NOT NULL REFERENCES municipality.payment_batch(id),
  proposal_id UUID NOT NULL REFERENCES municipality.reimbursement_proposal(id),
  affiliate_id_ref UUID NOT NULL,
  affiliate_iban VARCHAR(34) NOT NULL,
  amount_cents BIGINT NOT NULL,
  item_status municipality.payment_item_status NOT NULL DEFAULT 'PENDING',
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (amount_cents >= 0),
  UNIQUE(payment_batch_id, proposal_id)
);

CREATE TABLE municipality.payment_export (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_batch_id UUID NOT NULL REFERENCES municipality.payment_batch(id),
  export_type municipality.payment_export_type NOT NULL DEFAULT 'XML_TREASURY',
  export_status municipality.payment_export_status NOT NULL DEFAULT 'GENERATED',
  file_name VARCHAR(255) NOT NULL,
  file_uri TEXT NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL,
  exported_by_user_id_ref UUID,
  exported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

COMMENT ON COLUMN municipality.monthly_token.student_id_ref IS
  'Logical reference to users.student_profile.id';
COMMENT ON COLUMN municipality.monthly_token.parent_user_id_ref IS
  'Logical reference to users.user_account.id';
COMMENT ON COLUMN municipality.monthly_token.assigned_affiliate_id_ref IS
  'Logical reference to affiliates.affiliate.id';
COMMENT ON COLUMN municipality.eligibility_result.affiliate_id_ref IS
  'Logical reference to affiliates.affiliate.id';
COMMENT ON COLUMN municipality.eligibility_result.student_id_ref IS
  'Logical reference to users.student_profile.id';
COMMENT ON COLUMN municipality.reimbursement_proposal.affiliate_id_ref IS
  'Logical reference to affiliates.affiliate.id';
COMMENT ON COLUMN municipality.reimbursement_line.student_id_ref IS
  'Logical reference to users.student_profile.id';

-- ============================================================================
-- audit
-- ============================================================================

CREATE TYPE audit.storage_provider AS ENUM (
  'S3',
  'MINIO',
  'AZURE_BLOB',
  'LOCAL'
);

CREATE TYPE audit.document_type AS ENUM (
  'MEDICAL_EXEMPTION',
  'ENROLLMENT_PROOF',
  'OTHER'
);

CREATE TYPE audit.file_scan_status AS ENUM (
  'PENDING',
  'CLEAN',
  'INFECTED',
  'FAILED'
);

CREATE TYPE audit.document_validation_status AS ENUM (
  'PENDING',
  'VALID',
  'REJECTED',
  'EXPIRED'
);

CREATE TYPE audit.domain_name AS ENUM (
  'USERS',
  'AFFILIATES',
  'SCHOOLS',
  'MUNICIPALITY'
);

CREATE TYPE audit.document_link_purpose AS ENUM (
  'MEDICAL_SUPPORT',
  'IDENTITY_PROOF',
  'ENROLLMENT_PROOF',
  'OTHER'
);

CREATE TABLE audit.document (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_provider audit.storage_provider NOT NULL,
  bucket_name VARCHAR(255) NOT NULL,
  object_key VARCHAR(1024) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL,
  document_type audit.document_type NOT NULL DEFAULT 'OTHER',
  scan_status audit.file_scan_status NOT NULL DEFAULT 'PENDING',
  uploaded_by_user_id_ref UUID,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (file_size_bytes > 0),
  UNIQUE(bucket_name, object_key)
);

CREATE TABLE audit.document_link (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES audit.document(id),
  domain_name audit.domain_name NOT NULL,
  entity_name VARCHAR(100) NOT NULL,
  entity_id_ref UUID NOT NULL,
  link_purpose audit.document_link_purpose NOT NULL DEFAULT 'OTHER',
  linked_by_user_id_ref UUID,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  UNIQUE(document_id, domain_name, entity_name, entity_id_ref, link_purpose)
);

CREATE INDEX idx_audit_document_link_entity
  ON audit.document_link(domain_name, entity_name, entity_id_ref);

CREATE TABLE audit.document_validation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES audit.document(id),
  validation_status audit.document_validation_status NOT NULL DEFAULT 'PENDING',
  validated_by_user_id_ref UUID,
  validated_at TIMESTAMPTZ,
  rejection_reason TEXT,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID
);

CREATE INDEX idx_audit_document_validation_document
  ON audit.document_validation(document_id, created_at);

CREATE TABLE audit.audit_event (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  correlation_id UUID,
  domain_name audit.domain_name NOT NULL,
  entity_name VARCHAR(100) NOT NULL,
  entity_id_ref UUID,
  action_name VARCHAR(120) NOT NULL,
  actor_user_id_ref UUID,
  actor_role VARCHAR(80),
  ip_address INET,
  user_agent TEXT,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_event_domain_entity
  ON audit.audit_event(domain_name, entity_name, entity_id_ref, event_time);

COMMIT;
