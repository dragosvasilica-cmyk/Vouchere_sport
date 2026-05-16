BEGIN;

ALTER TABLE users.student_profile
  ADD COLUMN IF NOT EXISTS national_id_hash VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS ux_users_student_profile_national_id_hash
  ON users.student_profile(national_id_hash)
  WHERE national_id_hash IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'schools'
      AND t.typname = 'beneficiary_application_status'
  ) THEN
    CREATE TYPE schools.beneficiary_application_status AS ENUM (
      'PENDING_SCHOOL_VALIDATION',
      'APPROVED_BY_SCHOOL',
      'REJECTED_BY_SCHOOL',
      'CANCELLED'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS schools.s2_street (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  street_name VARCHAR(255) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

CREATE TABLE IF NOT EXISTS schools.beneficiary_application (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id_ref UUID NOT NULL,
  parent_profile_id_ref UUID REFERENCES users.parent_profile(id),
  parent_full_name VARCHAR(150) NOT NULL,
  parent_cnp_hash VARCHAR(255) NOT NULL,
  parent_cnp_last4 CHAR(4) NOT NULL,
  parent_phone VARCHAR(20) NOT NULL,
  parent_email CITEXT NOT NULL,
  address_street_id UUID NOT NULL REFERENCES schools.s2_street(id),
  address_number VARCHAR(30) NOT NULL,
  address_block VARCHAR(20) NOT NULL,
  address_staircase VARCHAR(20) NOT NULL,
  address_apartment VARCHAR(20) NOT NULL,
  student_id_ref UUID NOT NULL REFERENCES users.student_profile(id),
  student_full_name VARCHAR(150) NOT NULL,
  student_cnp_hash VARCHAR(255) NOT NULL,
  student_cnp_last4 CHAR(4) NOT NULL,
  student_birth_date DATE NOT NULL,
  student_age_years SMALLINT NOT NULL,
  school_id UUID NOT NULL REFERENCES schools.school(id),
  class_id UUID NOT NULL REFERENCES schools.school_class(id),
  sport_code VARCHAR(50) NOT NULL,
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  coach_or_group_name VARCHAR(120),
  academic_year VARCHAR(9) NOT NULL,
  declaration_single_funding BOOLEAN NOT NULL,
  declaration_attendance BOOLEAN NOT NULL,
  declaration_gdpr BOOLEAN NOT NULL,
  declaration_profile_update BOOLEAN NOT NULL,
  parent_identity_document_id_ref UUID NOT NULL REFERENCES audit.document(id),
  student_identity_document_id_ref UUID NOT NULL REFERENCES audit.document(id),
  status schools.beneficiary_application_status NOT NULL DEFAULT 'PENDING_SCHOOL_VALIDATION',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at TIMESTAMPTZ,
  approved_by_user_id_ref UUID,
  program_cycle_id_ref UUID REFERENCES municipality.program_cycle(id),
  token_id_ref UUID REFERENCES municipality.monthly_token(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
  CHECK (student_age_years >= 0 AND student_age_years <= 120)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_beneficiary_application_student_cnp_year
  ON schools.beneficiary_application(student_cnp_hash, academic_year);

CREATE INDEX IF NOT EXISTS idx_beneficiary_application_school_status
  ON schools.beneficiary_application(school_id, status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_beneficiary_application_parent
  ON schools.beneficiary_application(parent_user_id_ref, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_beneficiary_application_student
  ON schools.beneficiary_application(student_id_ref, academic_year);

COMMENT ON COLUMN schools.beneficiary_application.parent_user_id_ref IS
  'Logical reference to users.user_account.id';
COMMENT ON COLUMN schools.beneficiary_application.student_id_ref IS
  'Logical reference to users.student_profile.id';
COMMENT ON COLUMN schools.beneficiary_application.approved_by_user_id_ref IS
  'Logical reference to users.user_account.id';

COMMIT;

