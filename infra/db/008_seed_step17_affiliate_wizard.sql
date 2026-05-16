BEGIN;

INSERT INTO affiliates.bank_directory (code, name, is_active)
VALUES
  ('TREZ', 'Trezoreria Statului', TRUE),
  ('BTRL', 'Banca Transilvania', TRUE),
  ('RZBR', 'Raiffeisen Bank', TRUE),
  ('BRDE', 'BRD - Groupe Societe Generale', TRUE),
  ('INGB', 'ING Bank Romania', TRUE),
  ('CECE', 'CEC Bank', TRUE),
  ('BACX', 'UniCredit Bank', TRUE),
  ('PIRB', 'First Bank', TRUE),
  ('BPOS', 'OTP Bank Romania', TRUE),
  ('RNCB', 'BCR', TRUE)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      is_active = EXCLUDED.is_active,
      updated_at = now();

COMMIT;

