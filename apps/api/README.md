# Sport2Edu API

Backend NestJS pentru Sport2Edu.

## Step 16 status

Implementat:
- autentificare JWT (`/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/me`);
- navigatie pe rol pentru frontend:
  - `navigation` inclus in raspunsurile `login` si `refresh`;
  - `GET /api/auth/navigation` pentru regenerare meniu pe baza tokenului;
- guard de autentificare pe bearer token;
- guard RBAC cu verificare de rol si scope;
- endpoint-uri de onboarding pe roluri (`/api/onboarding/*`);
- endpoint-uri de onboarding pentru provisionare conturi:
  - `POST /api/onboarding/public/self-register`
  - `POST /api/onboarding/public/affiliate-self-register`
  - `GET /api/onboarding/public/schools`
  - `GET /api/onboarding/public/affiliates`
  - `GET /api/onboarding/public/s2-streets`
  - `GET /api/onboarding/public/school-classes`
  - `GET /api/onboarding/public/sport-branches`
  - `GET /api/onboarding/public/affiliates-by-sport`
  - `POST /api/onboarding/municipality/import-users-csv`
  - activare automata cont parinte dupa `school/validate-student` cu status `VALIDATED`
- endpoint-uri wizard beneficiar (parinte + scoala):
  - `POST /api/onboarding/parent/beneficiary-applications`
  - `GET /api/onboarding/parent/beneficiary-applications`
  - `GET /api/onboarding/school/pending-beneficiary-applications`
  - `POST /api/onboarding/school/approve-beneficiary-application`
  - la aprobare scoala se emite automat tokenul de 250 puncte pentru luna curenta si se creeaza enrollment-ul lunar pentru afiliatul selectat
- endpoint de health (`/api/health`);
- servire frontend static din `apps/web` pe acelasi host/port cu API-ul (fallback pentru rutele browser non-API);
- frontendul include ecrane functionale pe rute/roluri, consumand endpoint-urile existente (onboarding, attendance, settlement);
- persistenta auth/onboarding pe PostgreSQL (cu fallback in-memory optional);
- modul de pontaj cu state machine (`/api/attendance/*`);
- scan voucher afiliat:
  - `POST /api/attendance/scan-voucher` (asociere token la club, upsert enrollment, bootstrap sesiuni lunare);
- upload document medical (metadata) si validare/respingere administrativa.
- inchidere/redeschidere luna si calcul eligibilitate la final de luna.
- modul de decont (`/api/settlement/*`) cu:
  - generare propuneri;
  - confirmare afiliat;
  - aprobare/respingere municipalitate;
  - creare batch de plata;
  - export XML pentru trezorerie;
  - reconciliere feedback trezorerie (`reconcile-payment-item`).
- endpoint-uri de listare pentru vizibilitate:
  - `GET /api/settlement/municipality/proposals`
  - `GET /api/settlement/affiliate/proposals`
  - `GET /api/settlement/municipality/payment-batches`
  - `GET /api/settlement/municipality/payment-batch-items`
- audit events pentru actiunile critice de settlement in `audit.audit_event`.

## Role-based browser navigation contract

Raspunsul de autentificare include:
- `navigation.defaultPortalKey`
- `navigation.defaultLandingPath`
- `navigation.portals[]` (fiecare cu `portalKey`, `landingPath`, `menu[]`, `scopeRefId`)

Portale suportate:
- `ADMINISTRATOR`
- `MUNICIPALITY` (primarie/subordonata)
- `AFFILIATE` (club sportiv)
- `SCHOOL`
- `PARENT` (elev/parinte)

## Run local

1. `npm.cmd install`
2. `npm.cmd run build`
3. `npm.cmd run start:dev`

UI web:
- deschide `http://localhost:4000/` dupa start;
- login-ul deschide automat portalul rolului implicit pe baza `navigation.defaultPortalKey` + `navigation.defaultLandingPath`.

Test e2e voucher -> decont (automat):
- `node scripts/flow_step14_e2e.js` (din `apps/api`)
- scriptul acopera: self-register, validare scoala, setup cycle, pontaj, eligibilitate, propunere, batch, export, reconciliere.

Test e2e wizard beneficiar (Step 15):
- `node scripts/flow_step15_beneficiary_wizard_e2e.js` (din `apps/api`)
- scriptul acopera: submit dosar beneficiar, listare pending in portal scoala, aprobare dosar, emitere token 250 puncte, verificare status in portal parinte.

Test e2e complet API-only (Step 16):
- `node scripts/flow_step16_full_api_e2e.js` (din `apps/api`)
- scriptul acopera: submit dosar, aprobare scoala, scan voucher afiliat, pontaj, eligibilitate, propunere decont, batch plata, export XML, reconciliere.

Test e2e comision afiliat + gating pontaj (Step 17B):
- `node scripts/flow_step17b_commission_e2e.js` (din `apps/api`)
- scriptul acopera:
  - confirm proposal -> generare obligatie comision,
  - popup flow API (`contest`/`confirm` obligatie),
  - blocare pontaj pe statusuri blocante,
  - deblocare dupa confirmare obligatie,
  - continuare pipeline decont pana la reconciliere.

Important:
- `flow_step16_full_api_e2e.js` si `flow_step17b_commission_e2e.js` trebuie rulate secvential (nu in paralel), deoarece folosesc acelasi afiliat/ciclu demo.

Runner regresie completa (Step 19 hardening):
- `node scripts/flow_step19_regression.js` (din `apps/api`)
- ruleaza secvential: Step 14 -> Step 15 -> Step 16 -> Step 17B, cu cleanup automat pentru rerun.

Pentru DB local PostgreSQL (dev):
1. Instaleaza PostgreSQL 17 (user: `postgres`, parola: `postgres`, port: `5432`)
2. Creeaza baza `sport2edu`
3. Ruleaza:
   - `infra/db/001_init.sql`
   - `infra/db/002_seed_step3_auth.sql`
   - `infra/db/003_step14_self_enrollment.sql`
   - `infra/db/004_seed_step14_demo_data.sql`
   - `infra/db/005_step15_beneficiary_wizard.sql`
   - `infra/db/006_seed_step15_beneficiary_wizard.sql`
4. Configureaza `apps/api/.env` (preset inclus in repo pentru local dev)
5. Ruleaza si migrarile noi pentru Step 17:
   - `infra/db/007_step17_affiliate_wizard.sql`
   - `infra/db/008_seed_step17_affiliate_wizard.sql`
   - `infra/db/009_step17b_commission_flow.sql`

Pentru storage in-memory (fara PostgreSQL), seteaza:
- `AUTH_STORAGE=in_memory`

Pentru conversia puncte -> suma la decont, optional:
- `SETTLEMENT_POINT_VALUE_CENTS=100`

## Demo users

Daca folosesti PostgreSQL:
1. ruleaza `infra/db/001_init.sql`
2. ruleaza `infra/db/002_seed_step3_auth.sql`

Parole pentru toate conturile demo: `Password123!`

- `admin@sport2edu.local` (admin + finance municipality, global)
- `manager@club.local` (affiliate manager scoped pe un affiliate demo)
- `parent@family.local` (parent)
- `school.validator@school.local` (school validator scoped pe o scoala demo)

Atentie:
- implementarea SQL curenta foloseste `pg` adapter.
- migrarea catre Prisma ramane o optimizare ulterioara, nu un blocker functional.
- pentru testarea endpoint-urilor de attendance sunt necesare date de lucru in `affiliates.monthly_enrollment` si `affiliates.planned_session`.
- pentru testarea endpoint-urilor de settlement este necesar sa existe eligibilitate curenta (`municipality.eligibility_result.is_current = true`) si token-uri `ELIGIBLE_FOR_SETTLEMENT`.
- reconcilierea item-urilor de plata functioneaza pentru item-uri in status `SENT`.
- seed-ul demo foloseste ID-uri UUID-like (non-RFC v1-v5); validarea API le accepta explicit.
