# Step 14 - Inrolare publica extinsa + test voucher->decont

## Ce s-a implementat
- Extindere onboarding public:
  - `GET /api/onboarding/public/schools` (lista scoli active, search + limit)
  - `GET /api/onboarding/public/affiliates` (lista afiliati activi, search + limit)
  - `POST /api/onboarding/public/self-register` extins cu `affiliateId`
  - `POST /api/onboarding/public/affiliate-self-register` (manager + date juridice + documente metadata)
- Persistenta noua:
  - `users.student_affiliate_selection` (alegerea clubului la inrolare elev/parinte)
- UI public:
  - formular self-register parinte/elev;
  - formular self-register afiliat;
  - dropdown-uri pentru scoala si afiliat cu filtrare search in browser.

## Seed/Migrari
- `infra/db/003_step14_self_enrollment.sql`
- `infra/db/004_seed_step14_demo_data.sql`

## Validare practica efectuata
S-a rulat un flow complet de test:
1. Listare scoli/afiliati public.
2. Self-register parinte/elev cu selectie scoala + afiliat.
3. Verificare blocare login inainte de validarea scolii.
4. Validare elev de catre rolul scoala -> activare automata parinte.
5. Configurare program cycle de catre municipalitate.
6. Pregatire date voucher/enrollment/sedinte (bootstrap DB pentru pasii lipsa ca endpoint dedicat).
7. Pontaj afiliat (4 prezente + 1 medical cu document validat).
8. Inchidere luna + calcul eligibilitate (>=50%).
9. Decont: generare propunere -> confirmare afiliat -> aprobare municipalitate -> creare batch -> export XML -> reconciliere `CONFIRMED`.

Script repetabil de test:
- `apps/api/scripts/flow_step14_e2e.js`
- rulare: `node apps/api/scripts/flow_step14_e2e.js`

## Observatie importanta
Fluxul end-to-end functioneaza in MVP curent, dar emiterea automata de token lunar si asocierea initiala token->enrollment necesita inca endpoint-uri dedicate (acum s-au facut prin bootstrap DB in test).
