# Sport2Edu Step 2 - Data Model Notes

Acest document descrie deciziile de modelare implementate in `infra/db/001_init.sql`.

## Scope

Au fost definite:
- schemele PostgreSQL `users`, `affiliates`, `schools`, `municipality`, `audit`;
- enum-urile principale de business;
- tabelele initiale pentru MVP;
- chei primare, constrangeri, indexuri si audit fields.

## Audit fields

Tabelele operationale includ campuri de audit:
- `created_at`
- `created_by_user_id`
- `updated_at`
- `updated_by_user_id`

Tabelele de log includ timestamp si actor:
- `affiliates.attendance_change_log`
- `audit.audit_event`

## Cross-domain strategy

Regula aplicata:
- foreign keys doar in interiorul aceleiasi scheme;
- intre scheme se folosesc referinte logice, denumite cu sufixul `_ref`.

Exemple:
- `affiliates.monthly_enrollment.student_id_ref` -> `users.student_profile.id`
- `affiliates.monthly_enrollment.program_cycle_id_ref` -> `municipality.program_cycle.id`
- `municipality.monthly_token.assigned_affiliate_id_ref` -> `affiliates.affiliate.id`
- `audit.document_link.entity_id_ref` -> entitate din domeniul indicat de `domain_name`

Aceasta abordare pastreaza modelul compatibil cu o migrare viitoare spre servicii separate.

## Key business constraints implemented

- un singur token lunar per elev per ciclu:
  - `UNIQUE(program_cycle_id, student_id_ref)` in `municipality.monthly_token`
- un singur enrollment curent per elev per ciclu:
  - index partial `ux_affiliates_monthly_enrollment_current`
- un singur closure pe afiliat/ciclu:
  - `UNIQUE(affiliate_id, program_cycle_id_ref)` in `affiliates.monthly_closure`
- un singur proposal pe afiliat/ciclu:
  - `UNIQUE(program_cycle_id, affiliate_id_ref)` in `municipality.reimbursement_proposal`
- stari de prezenta modelate explicit:
  - `ABSENT_NEUTRAL`, `PRESENT`, `MEDICAL_PENDING_DOCUMENT`, `MEDICAL_VALID`, `MEDICAL_REJECTED`

## Next expected work (Step 3)

- autentificare si autorizare (JWT + refresh flow);
- evaluarea accesului pe rol si scope;
- integrarea tabelelor de users/roles in middleware-ul de RBAC.
