# Sport2Edu Step 11 - Account provisioning flows

## Scope implemented

Step 11 extends onboarding with two provisioning channels:
- self-service registration for parent + student, pending school validation;
- municipality bulk import of users from CSV.

## Endpoints added

- `POST /api/onboarding/public/self-register`
  - no auth required
  - creates:
    - `users.user_account` with status `INVITED`
    - parent/student/link records
    - inactive parent role assignment
    - `schools.student_enrollment_validation` with `PENDING`

- `POST /api/onboarding/municipality/import-users-csv`
  - role required: `ROLE_ADMIN_MUNICIPALITY`
  - body:
    - `csvContent` (required)
    - `defaultPassword` (optional)
  - imports/upserts users and role assignments

## Behavior update

- `POST /api/onboarding/school/validate-student` now:
  - keeps existing validation logic;
  - when status is `VALIDATED`, activates pending parent access:
    - user status becomes `ACTIVE`
    - parent role assignment is set active.

## CSV format

Expected headers:
- `email,firstName,lastName,role,scopeType,scopeRefId,status,password`

Required:
- `email`
- `firstName`
- `lastName`
- `role`

Role/scope rules:
- `ROLE_ADMIN_MUNICIPALITY`, `ROLE_FINANCE_MUNICIPALITY`, `ROLE_PARENT` => `scopeType=GLOBAL`
- `ROLE_AFFILIATE_MANAGER`, `ROLE_AFFILIATE_COACH` => `scopeType=AFFILIATE` + `scopeRefId`
- `ROLE_SCHOOL_VALIDATOR` => `scopeType=SCHOOL` + `scopeRefId`

## Verification result

Smoke flow confirmed:
1. `self-register` returns `201`;
2. login before school validation returns `401`;
3. school validation returns `201` and activation counters;
4. login after validation returns `200`;
5. admin CSV import returns `201`;
6. imported user login returns `200`.
