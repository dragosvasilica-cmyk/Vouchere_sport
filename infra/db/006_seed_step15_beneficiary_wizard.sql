BEGIN;

INSERT INTO schools.s2_street (id, street_name, is_active)
VALUES
  ('60000000-0000-0000-0000-000000000001', 'Strada Avrig', TRUE),
  ('60000000-0000-0000-0000-000000000002', 'Bulevardul Basarabia', TRUE),
  ('60000000-0000-0000-0000-000000000003', 'Strada Chiristigiilor', TRUE),
  ('60000000-0000-0000-0000-000000000004', 'Soseaua Colentina', TRUE),
  ('60000000-0000-0000-0000-000000000005', 'Strada Maica Domnului', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO schools.school_class (
  id,
  school_id,
  academic_year,
  grade_level,
  class_label,
  is_active
)
VALUES
  ('21000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2025-2026', 5, 'A', TRUE),
  ('21000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '2025-2026', 4, 'B', TRUE),
  ('21000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', '2025-2026', 6, 'A', TRUE),
  ('21000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', '2025-2026', 3, 'C', TRUE),
  ('21000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000005', '2025-2026', 7, 'A', TRUE)
ON CONFLICT (school_id, academic_year, grade_level, class_label) DO NOTHING;

INSERT INTO affiliates.affiliate_sport (
  id,
  affiliate_id,
  sport_code,
  sport_name,
  is_active
)
VALUES
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'BASCHET', 'Baschet', TRUE)
ON CONFLICT (affiliate_id, sport_code) DO UPDATE
  SET sport_name = EXCLUDED.sport_name,
      is_active = TRUE,
      updated_at = now();

COMMIT;

