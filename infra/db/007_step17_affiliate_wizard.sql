BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'affiliates'
      AND t.typname = 'legal_form'
  ) THEN
    CREATE TYPE affiliates.legal_form AS ENUM (
      'ONG_ASOCIATIE',
      'SRL',
      'CLUB_DREPT_PUBLIC',
      'ALTA_FORMA'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'affiliates'
      AND t.typname = 'affiliate_platform_contract_status'
  ) THEN
    CREATE TYPE affiliates.affiliate_platform_contract_status AS ENUM (
      'GENERATED',
      'ACCEPTED',
      'SUSPENDED',
      'TERMINATED'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'affiliates'
      AND t.typname = 'affiliate_platform_obligation_status'
  ) THEN
    CREATE TYPE affiliates.affiliate_platform_obligation_status AS ENUM (
      'PENDING_CONFIRMATION',
      'CONFIRMED',
      'INVOICED',
      'PAID',
      'OVERDUE',
      'CANCELLED'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'audit'
      AND t.typname = 'document_type'
  ) THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'audit'
      AND t.typname = 'document_type'
      AND e.enumlabel = 'FISCAL_CERTIFICATE'
  ) THEN
    ALTER TYPE audit.document_type ADD VALUE 'FISCAL_CERTIFICATE';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'audit'
      AND t.typname = 'document_type'
      AND e.enumlabel = 'AFFILIATE_LOGO'
  ) THEN
    ALTER TYPE audit.document_type ADD VALUE 'AFFILIATE_LOGO';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS affiliates.bank_directory (
  code VARCHAR(30) PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID
);

ALTER TABLE affiliates.affiliate
  ADD COLUMN IF NOT EXISTS legal_form affiliates.legal_form,
  ADD COLUMN IF NOT EXISTS head_office_address VARCHAR(500),
  ADD COLUMN IF NOT EXISTS bank_code VARCHAR(30),
  ADD COLUMN IF NOT EXISTS cis_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS legal_representative_full_name VARCHAR(150),
  ADD COLUMN IF NOT EXISTS legal_representative_cnp_hash VARCHAR(255),
  ADD COLUMN IF NOT EXISTS platform_operator_full_name VARCHAR(150),
  ADD COLUMN IF NOT EXISTS platform_operator_phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS public_description TEXT,
  ADD COLUMN IF NOT EXISTS public_website VARCHAR(255),
  ADD COLUMN IF NOT EXISTS public_city VARCHAR(100),
  ADD COLUMN IF NOT EXISTS public_logo_document_id_ref UUID,
  ADD COLUMN IF NOT EXISTS critical_fields_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS declaration_tax_clearance BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS declaration_staff_integrity BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS declaration_gdpr_terms BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS declaration_federation BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_affiliate_bank_code'
  ) THEN
    ALTER TABLE affiliates.affiliate
      ADD CONSTRAINT fk_affiliate_bank_code
      FOREIGN KEY (bank_code)
      REFERENCES affiliates.bank_directory(code);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_affiliate_cis_number
  ON affiliates.affiliate(cis_number)
  WHERE cis_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS affiliates.affiliate_platform_contract (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  contract_version VARCHAR(30) NOT NULL DEFAULT 'v1',
  contracting_party_name VARCHAR(255) NOT NULL DEFAULT 'SC Footpool SRL',
  fee_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00,
  contract_status affiliates.affiliate_platform_contract_status NOT NULL DEFAULT 'GENERATED',
  contract_text TEXT NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  accepted_by_user_id_ref UUID,
  suspended_at TIMESTAMPTZ,
  terminated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (fee_percent >= 0 AND fee_percent <= 100),
  UNIQUE (affiliate_id, contract_version)
);

CREATE TABLE IF NOT EXISTS affiliates.affiliate_platform_obligation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates.affiliate(id),
  contract_id UUID REFERENCES affiliates.affiliate_platform_contract(id),
  source_period_label VARCHAR(20),
  source_program_cycle_id_ref UUID,
  gross_amount_cents BIGINT NOT NULL DEFAULT 0,
  fee_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00,
  fee_amount_cents BIGINT NOT NULL DEFAULT 0,
  status affiliates.affiliate_platform_obligation_status NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  CHECK (gross_amount_cents >= 0),
  CHECK (fee_amount_cents >= 0),
  CHECK (fee_percent >= 0 AND fee_percent <= 100)
);

CREATE INDEX IF NOT EXISTS idx_affiliate_platform_obligation_status
  ON affiliates.affiliate_platform_obligation(affiliate_id, status, due_at DESC);

COMMENT ON COLUMN affiliates.affiliate.legal_representative_cnp_hash IS
  'SHA-256 hash of representative CNP, never stored in clear text.';
COMMENT ON COLUMN affiliates.affiliate.public_logo_document_id_ref IS
  'Logical reference to audit.document.id';
COMMENT ON COLUMN affiliates.affiliate_platform_contract.accepted_by_user_id_ref IS
  'Logical reference to users.user_account.id';

COMMIT;

