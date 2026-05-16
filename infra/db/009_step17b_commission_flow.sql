BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'affiliates'
      AND t.typname = 'affiliate_platform_obligation_status'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON t.oid = e.enumtypid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'affiliates'
        AND t.typname = 'affiliate_platform_obligation_status'
        AND e.enumlabel = 'CONTESTED'
    ) THEN
      ALTER TYPE affiliates.affiliate_platform_obligation_status ADD VALUE 'CONTESTED';
    END IF;
  END IF;
END $$;

ALTER TABLE affiliates.affiliate_platform_obligation
  ADD COLUMN IF NOT EXISTS confirmed_by_user_id_ref UUID,
  ADD COLUMN IF NOT EXISTS contested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS contested_by_user_id_ref UUID,
  ADD COLUMN IF NOT EXISTS contest_reason TEXT,
  ADD COLUMN IF NOT EXISTS invoice_reference VARCHAR(120);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'affiliates'
      AND indexname = 'ux_affiliate_platform_obligation_cycle'
  ) THEN
    CREATE UNIQUE INDEX ux_affiliate_platform_obligation_cycle
      ON affiliates.affiliate_platform_obligation(affiliate_id, source_program_cycle_id_ref)
      WHERE source_program_cycle_id_ref IS NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_affiliate_platform_obligation_due
  ON affiliates.affiliate_platform_obligation(status, due_at);

COMMENT ON COLUMN affiliates.affiliate_platform_obligation.confirmed_by_user_id_ref IS
  'Logical reference to users.user_account.id';
COMMENT ON COLUMN affiliates.affiliate_platform_obligation.contested_by_user_id_ref IS
  'Logical reference to users.user_account.id';

COMMIT;

