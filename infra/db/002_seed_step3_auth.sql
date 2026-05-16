BEGIN;

-- Demo IDs used by Step 3
-- admin user:   00000000-0000-0000-0000-000000000001
-- manager user: 00000000-0000-0000-0000-000000000002
-- parent user:  00000000-0000-0000-0000-000000000003
-- school user:  00000000-0000-0000-0000-000000000004
-- affiliate id: 10000000-0000-0000-0000-000000000001
-- school id:    20000000-0000-0000-0000-000000000001
-- student id:   30000000-0000-0000-0000-000000000001

INSERT INTO users.user_account (id, email, password_hash, status, first_name, last_name)
VALUES
  (
    '00000000-0000-0000-0000-000000000001',
    'admin@sport2edu.local',
    'plain:Password123!',
    'ACTIVE',
    'Admin',
    'Municipality'
  ),
  (
    '00000000-0000-0000-0000-000000000002',
    'manager@club.local',
    'plain:Password123!',
    'ACTIVE',
    'Affiliate',
    'Manager'
  ),
  (
    '00000000-0000-0000-0000-000000000003',
    'parent@family.local',
    'plain:Password123!',
    'ACTIVE',
    'Parent',
    'User'
  ),
  (
    '00000000-0000-0000-0000-000000000004',
    'school.validator@school.local',
    'plain:Password123!',
    'ACTIVE',
    'School',
    'Validator'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO schools.school (id, school_code, name, school_type, city)
VALUES
  (
    '20000000-0000-0000-0000-000000000001',
    'S2-SCHOOL-001',
    'Scoala Demo Sector 2',
    'PUBLIC',
    'Bucuresti'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO users.student_profile (id, first_name, last_name, status, home_school_id_ref)
VALUES
  (
    '30000000-0000-0000-0000-000000000001',
    'Student',
    'Demo',
    'ACTIVE',
    '20000000-0000-0000-0000-000000000001'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO users.parent_profile (id, user_id)
VALUES
  (
    '40000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000003'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO affiliates.affiliate (
  id,
  legal_name,
  trade_name,
  tax_id,
  iban,
  status
)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    'Club Sportiv Demo SRL',
    'Club Demo',
    'RO12345678',
    'RO49AAAA1B31007593840000',
    'ACTIVE'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO users.user_role_assignment (
  id,
  user_id,
  role,
  scope_type,
  scope_ref_id,
  is_active,
  active_from
)
VALUES
  (
    '50000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    'ROLE_ADMIN_MUNICIPALITY',
    'GLOBAL',
    NULL,
    TRUE,
    CURRENT_DATE
  ),
  (
    '50000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'ROLE_FINANCE_MUNICIPALITY',
    'GLOBAL',
    NULL,
    TRUE,
    CURRENT_DATE
  ),
  (
    '50000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000002',
    'ROLE_AFFILIATE_MANAGER',
    'AFFILIATE',
    '10000000-0000-0000-0000-000000000001',
    TRUE,
    CURRENT_DATE
  ),
  (
    '50000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000003',
    'ROLE_PARENT',
    'GLOBAL',
    NULL,
    TRUE,
    CURRENT_DATE
  ),
  (
    '50000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000004',
    'ROLE_SCHOOL_VALIDATOR',
    'SCHOOL',
    '20000000-0000-0000-0000-000000000001',
    TRUE,
    CURRENT_DATE
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
