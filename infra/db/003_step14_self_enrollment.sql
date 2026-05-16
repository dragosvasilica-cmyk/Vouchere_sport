BEGIN;

CREATE TABLE IF NOT EXISTS users.student_affiliate_selection (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users.student_profile(id),
  affiliate_id_ref UUID NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  selected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_user_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by_user_id UUID,
  UNIQUE(student_id)
);

CREATE INDEX IF NOT EXISTS idx_users_student_affiliate_selection_affiliate
  ON users.student_affiliate_selection(affiliate_id_ref, is_active);

COMMENT ON COLUMN users.student_affiliate_selection.affiliate_id_ref IS
  'Logical reference to affiliates.affiliate.id';

COMMIT;

