# Sport2Edu Step 3 - Auth, Authorization, RBAC, Onboarding

## Scope

Pasul 3 implementeaza:
- autentificare cu access token + refresh token;
- autorizare pe rol si scope;
- endpoint-uri de onboarding separate pe responsabilitati de rol.

## Implemented API baseline

### Auth

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`

### Onboarding

- `GET /api/onboarding/flows`
- `POST /api/onboarding/parent/link-student`
- `POST /api/onboarding/school/validate-student`
- `POST /api/onboarding/affiliate/assign-member`
- `POST /api/onboarding/municipality/setup-program-cycle`

### Health

- `GET /api/health`

## RBAC model in code

Role checks:
- decorator `RequireRoles(...)`
- guard `RbacGuard`

Scope checks:
- decorator `RequireScope(scopeType, requestKey)`
- guard-ul compara scope-ul din rol cu valoarea din request (`params`, `query`, `body`)

Exemple:
- `school/validate-student` cere `ROLE_SCHOOL_VALIDATOR` plus scope `SCHOOL` pe `schoolId`
- `affiliate/assign-member` cere `ROLE_AFFILIATE_MANAGER` plus scope `AFFILIATE` pe `affiliateId`

## Important Step 3 decisions

1. Auth uses JWT access/refresh with session tracking.
2. Session rotation is applied on refresh.
3. RBAC reads role assignments from the authenticated context.
4. Default storage for auth and onboarding is PostgreSQL (`AUTH_STORAGE=postgres`).
5. In-memory repository remains available only as fallback (`AUTH_STORAGE=in_memory`).
6. SQL schema from Step 2 remains source for persistence model.

## Step 3 limitations

1. No password reset flow yet.
2. No account lockout/rate limiting yet.
3. No audit event persistence wired into endpoints yet.
4. Current data access uses SQL adapter (`pg`) and not Prisma yet.

## Required continuation

In pasul urmator de implementare tehnica pe backend:
1. Add audit writes for auth and onboarding actions in `audit.audit_event`.
2. Add login throttling and account lockout policy.
3. Optional: replace SQL adapter with Prisma while keeping same domain contracts.
4. Continue with Step 4 implementation (attendance state machine + medical docs flow).

Persistenta deja conectata:
- auth sessions in `users.user_session`
- onboarding writes in:
   - `users.parent_student_link`
   - `schools.student_enrollment_validation`
   - `affiliates.affiliate_member`
   - `municipality.program_cycle` and `municipality.budget_allocation`
