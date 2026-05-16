# Sport2Edu MVP Architecture

## 1. Goal

Primul obiectiv este un MVP solid, usor de extins, care:
- elimina intermediarul privat dintre Primarie/Subordonata si afiliati;
- scoate scoala din fluxul lunar;
- trateaza scutirea medicala ca stare a prezentei, nu ca modul separat;
- mentine produsul suficient de simplu pentru implementare rapida si suficient de disciplinat pentru extensie ulterioara.

## 2. Recommended MVP Architecture

### Primary recommendation

Varianta recomandata este:
- monorepo;
- modular monolith pentru backend;
- un singur codebase web pentru MVP;
- PostgreSQL cu scheme separate pe domenii;
- object storage pentru documente;
- contracte interne clare intre domenii.

### Why this is the right MVP choice

Aceasta varianta reduce costul operational si complexitatea initiala, dar pastreaza limite curate intre domenii. In loc sa pornim cu microservicii si probleme premature de infrastructura, definim bounded contexts clare si reguli stricte de dependenta. Astfel, domeniile pot fi extrase ulterior in servicii separate daca produsul si volumul o cer.

### Suggested stack

- Backend: TypeScript + NestJS
- Database: PostgreSQL
- ORM: Prisma
- Frontend: Next.js
- Auth: JWT access tokens + refresh tokens
- File storage: S3-compatible object storage

Prisma este alegerea implicita pentru MVP deoarece ofera schema explicita, migrari clare si productivitate buna intr-un proiect nou. Daca apar constrangeri speciale pe mapping sau patterns foarte specifice de ORM, TypeORM poate deveni alternativa, dar nu este recomandarea principala.

## 3. Bounded Contexts

### Users and Identity

Responsabilitati:
- utilizatori;
- autentificare;
- roluri;
- sesiuni;
- legatura parinte-copil;
- token digital vizibil pentru parinte.

Entitati logice:
- User
- UserRole
- ParentProfile
- StudentProfile
- ParentStudentLink
- Session
- RefreshToken

### Affiliates

Responsabilitati:
- date juridice afiliat;
- grupe si ramuri sportive;
- utilizatori interni afiliat;
- asociere elev la afiliat pentru luna curenta;
- calendar sedinte;
- pontaj;
- stari medicale;
- inchidere de luna la nivel operational.

Entitati logice:
- Affiliate
- AffiliateBranch
- AffiliateSport
- AffiliateMember
- TrainingGroup
- MonthlyEnrollment
- PlannedSession
- AttendanceRecord
- AttendanceChangeLog

### Schools

Responsabilitati:
- evidenta scoli;
- clase;
- validarea initiala a calitatii de elev;
- istoric validari.

Entitati logice:
- School
- SchoolClass
- SchoolValidator
- StudentEnrollmentValidation

### Municipality

Responsabilitati:
- configurare program;
- bugete;
- reguli active;
- generare token lunar;
- eligibilitate pentru decont;
- propuneri de decont;
- aprobare administrativa;
- export XML pentru plata.

Entitati logice:
- ProgramCycle
- BudgetAllocation
- MonthlyToken
- EligibilityResult
- ReimbursementProposal
- ReimbursementLine
- PaymentBatch
- PaymentExport

### Audit and Documents

Responsabilitati:
- metadate documente;
- audit log cross-domain;
- validari documente;
- evenimente administrative sensibile.

Entitati logice:
- Document
- DocumentLink
- DocumentValidation
- AuditEvent

## 4. Data Isolation Strategy

### Recommendation

Pentru MVP recomand:
- un singur cluster PostgreSQL;
- scheme separate pe domenii:
  - `users`
  - `affiliates`
  - `schools`
  - `municipality`
  - `audit`

### Why schemas first

Aceasta alegere pastreaza:
- cost mic de operare;
- backup si observabilitate mai simple;
- tranzactii si migrari mai usor de gestionat;
- separare suficient de buna pentru echipa si cod.

### Rule for cross-domain references

Nu se folosesc join-uri cross-domain in logica de business ca mecanism principal. Referintele intre domenii trebuie tratate ca:
- ID-uri logice;
- contracte de aplicatie;
- servicii interne bine delimitate.

Astfel, daca mai tarziu trecem la baze separate sau servicii separate, impactul este controlat.

## 5. Core Business Model

### Token lifecycle

1. Primaria/Subordonata creeaza ciclul lunar activ.
2. Pentru fiecare elev eligibil se genereaza un `MonthlyToken` de 250 puncte.
3. Parintele vede tokenul in cont.
4. Afiliatul asociaza tokenul cu elevul pentru luna respectiva.
5. Pontajul este actualizat flexibil de afiliat.
6. La inchiderea lunii se calculeaza eligibilitatea.
7. Daca elevul este eligibil, tokenul intra in propunerea de decont.

### Attendance state model

Stari de business recomandate:
- `ABSENT_NEUTRAL`
- `PRESENT`
- `MEDICAL_PENDING_DOCUMENT`
- `MEDICAL_VALID`
- `MEDICAL_REJECTED`

Reguli:
- click simplu => `PRESENT`
- actiune explicita de reset => `ABSENT_NEUTRAL`
- dublu click sau long-press => `MEDICAL_PENDING_DOCUMENT`
- dupa validarea documentului => `MEDICAL_VALID`

Nu recomand modelul click 1 / click 2 / click 3 ca flux principal, pentru ca degradeaza controlul utilizatorului si produce ambiguitati pe mobil.

### Month closing

Afiliatul trebuie sa aiba o actiune explicita de inchidere a pontajului lunar. Dupa inchidere:
- modificarile sunt blocate sau controlate prin redeschidere;
- orice redeschidere este auditata;
- recalculul eligibilitatii este determinist.

## 6. High-Level Logical Data Model

### Users schema

- `users.user`
- `users.user_role`
- `users.parent_profile`
- `users.student_profile`
- `users.parent_student_link`
- `users.session`
- `users.refresh_token`

### Affiliates schema

- `affiliates.affiliate`
- `affiliates.affiliate_member`
- `affiliates.training_group`
- `affiliates.monthly_enrollment`
- `affiliates.planned_session`
- `affiliates.attendance_record`
- `affiliates.attendance_change_log`

### Schools schema

- `schools.school`
- `schools.school_class`
- `schools.school_validator`
- `schools.student_enrollment_validation`

### Municipality schema

- `municipality.program_cycle`
- `municipality.budget_allocation`
- `municipality.monthly_token`
- `municipality.eligibility_result`
- `municipality.reimbursement_proposal`
- `municipality.reimbursement_line`
- `municipality.payment_batch`
- `municipality.payment_export`

### Audit schema

- `audit.document`
- `audit.document_link`
- `audit.document_validation`
- `audit.audit_event`

## 7. Initial Project Structure

```text
Sport2Edu/
  apps/
    api/
    web/
  packages/
    contracts/
    shared-kernel/
  infra/
    db/
  docs/
    architecture-mvp.md
  handover_state.md
  README.md
```

### apps/api

Va contine backend-ul modular. Structura recomandata ulterior:

```text
apps/api/src/
  modules/
    users/
    affiliates/
    schools/
    municipality/
    audit/
  common/
  config/
  main.ts
```

### apps/web

Va contine interfata unica pentru:
- administratie;
- afiliati;
- parinti;
- validatori scoala.

Separarea pe roluri trebuie facuta prin routing, guard-uri si layout-uri dedicate, nu prin codebase-uri diferite in MVP.

### packages/contracts

Pentru:
- DTO-uri;
- contracte API;
- enum-uri partajate;
- payload-uri pentru evenimente interne, daca vor aparea.

### packages/shared-kernel

Pentru:
- tipuri comune;
- utilitare pure;
- conventii de ID;
- primitive reutilizabile fara dependenta de infrastructura.

## 8. MVP vs Later Versions

### In MVP

- modular monolith;
- web app unica;
- scheme separate in PostgreSQL;
- upload documente medicale;
- inchidere de luna;
- calcul eligibilitate;
- propunere de decont;
- aprobare administrativa;
- export XML.

### Later

- PWA dedicata;
- aplicatie mobila nativa;
- separare in servicii;
- cozi si async jobs mai sofisticate;
- integrare cu registre educationale sau alte sisteme publice;
- dashboard avansat de analytics.

## 9. Major Technical Decisions for V1

1. Monorepo cu frontend si backend separate, dar coordonate.
2. Modular monolith in backend, nu microservicii.
3. PostgreSQL cu scheme separate, nu instante multiple din prima zi.
4. Prisma ca ORM implicit.
5. Next.js pentru web responsive unic.
6. Storage extern pentru documente, metadate in baza de date.
7. State machine explicita pentru prezenta si status medical.
8. Handover obligatoriu la finalul fiecarui pas.

## 10. Decisions That Need User Validation Before Step 2

1. Confirmare stack:
   - NestJS
   - Prisma
   - PostgreSQL
   - Next.js
2. Confirmare ca MVP-ul este web-first, fara aplicatie mobila separata.
3. Confirmare ca folosim scheme separate in acelasi PostgreSQL, nu baze complet separate din prima etapa.
4. Confirmare ca `ROLE_AFFILIATE_MANAGER` si `ROLE_AFFILIATE_COACH` raman separate.
5. Confirmare ca inchiderea lunii este actiune explicita si redeschiderea necesita audit.

## 11. Output Expected in Step 2

In pasul urmator trebuie definite:
- schemele fizice sau modelele ORM;
- enum-urile oficiale;
- cheile unice;
- regulile de integritate;
- strategiile de audit fields;
- referintele logice cross-domain.

