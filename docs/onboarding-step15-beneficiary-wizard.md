# Onboarding Step 15 - Beneficiary Wizard (4 pasi)

## Obiectiv
Implementare flux complet de inscriere beneficiar in 4 pasi, cu campuri obligatorii pentru parinte/elev, validare scoala si emitere automata token de `250` puncte.

## Ce s-a implementat

### 1. API public pentru dropdown-uri (fara text liber)
- `GET /api/onboarding/public/s2-streets`
- `GET /api/onboarding/public/school-classes`
- `GET /api/onboarding/public/sport-branches`
- `GET /api/onboarding/public/affiliates-by-sport`

### 2. API parinte (dosar beneficiar)
- `POST /api/onboarding/parent/beneficiary-applications`
- `GET /api/onboarding/parent/beneficiary-applications`

Reguli:
- emailul din dosar trebuie sa corespunda cu contul autentificat;
- CNP parinte + CNP elev validate cu checksum;
- anti-duplicare pe elev/an academic (hash CNP elev + an academic);
- declaratiile legale sunt obligatorii (`true`);
- documentele (CI parinte + document elev) sunt inregistrate in `audit.document`, cu link pe dosar.

### 3. API scoala (validare dosar)
- `GET /api/onboarding/school/pending-beneficiary-applications`
- `POST /api/onboarding/school/approve-beneficiary-application`

La aprobare:
- dosarul devine `APPROVED_BY_SCHOOL`;
- se valideaza `schools.student_enrollment_validation`;
- se asigura automat `program_cycle` pentru luna curenta;
- se emite/actualizeaza tokenul de `250` puncte in `municipality.monthly_token`;
- tokenul se asociaza la afiliatul din dosar;
- se creeaza/actualizeaza `affiliates.monthly_enrollment` pentru luna curenta;
- se deschide/actualizeaza `affiliates.monthly_closure` in stare `OPEN`.

### 4. UI minimal browser-first (rol-based)
- portal `PARENT`:
  - ruta noua: `/app/parent/beneficiary-wizard`
  - ruta noua: `/app/parent/beneficiary-applications`
- portal `SCHOOL`:
  - ruta noua: `/app/school/beneficiary-applications`

Rutele folosesc actiuni conectate direct la endpoint-urile de mai sus.

## Schimbari de schema/seed

### Migration
- `infra/db/005_step15_beneficiary_wizard.sql`
  - `users.student_profile.national_id_hash`
  - `schools.s2_street`
  - `schools.beneficiary_application` + enum status
  - indexuri pentru anti-duplicare si listare operationala

### Seed
- `infra/db/006_seed_step15_beneficiary_wizard.sql`
  - strazi S2 demo
  - clase scolare demo (2025-2026)
  - ramura `BASCHET` pentru afiliatul demo principal

## Validare executata local
- `npm run build` in `apps/api` (OK)
- flux API testat end-to-end:
  1. parent submit dosar
  2. school list pending
  3. school approve
  4. parent list status
- rezultat: token emis cu succes si vizibil in statusul dosarului.

