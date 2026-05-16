# Step 19 - QA Regression Hardening (rerun-safe)

## Context

La validarea finala au aparut blocaje pe rerun local:
- propuneri de decont deja `PAID` pe acelasi `affiliate + program_cycle`;
- obligatii comision ramase in stari care blocheaza pontajul;
- rularea in paralel a scripturilor Step 16 si Step 17B produce conflicte de inchidere/redeschidere luna.

## Ce s-a implementat

1. Hardening scripturi e2e pentru rerun:
- `apps/api/scripts/flow_step14_e2e.js`
- `apps/api/scripts/flow_step16_full_api_e2e.js`
- `apps/api/scripts/flow_step17b_commission_e2e.js`

Schimbari:
- cleanup automat controlat al artifactelor de test (propuneri, linii, item-uri batch, eligibilitate, obligatii comision, starea lunii) pentru afiliatul/ciclul folosit de script;
- aliniere pe date demo deterministe pentru scope valid (`school2`, `affiliate2`, `manager2`, `school.validator.2`, `parent2`);
- prevenire blocaje de status la rerulari repetate.

2. Runner de regresie secvential:
- `apps/api/scripts/flow_step19_regression.js`
- ruleaza in ordine: Step 14 -> Step 15 -> Step 16 -> Step 17B
- opreste executia la prima eroare si raporteaza durata pe script.

## Regula operationala

- `flow_step16_full_api_e2e.js` si `flow_step17b_commission_e2e.js` NU se ruleaza in paralel.
- Pentru validare completa locala se foloseste runnerul secvential Step 19.

## Comenzi recomandate

```powershell
cd apps/api
node scripts/flow_step19_regression.js
```

