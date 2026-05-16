# Sport2Edu

Sport2Edu este o platforma modulara pentru digitalizarea programului municipal de sprijin pentru activitati sportive ale elevilor.

Status curent:
- Pasul 1 finalizat: arhitectura MVP, delimitarea domeniilor si structura initiala a proiectului.
- Pasul 2 finalizat: schema de baza de date si constrangeri.
- Pasul 3 finalizat: auth + RBAC + onboarding cu persistenta PostgreSQL.
- Pasul 4 finalizat: modul de pontaj, state machine, upload/validare documente medicale.
- Pasul 5 finalizat: inchidere/redeschidere luna si calcul eligibilitate pentru decont.
- Pasul 6 finalizat: pipeline de decont (propuneri, confirmare, aprobare, batch plata, export XML).
- Pasul 7 finalizat: hardening decont (audit events, concurenta, reconciliere feedback Trezorerie).
- Pasul 8 finalizat: endpoint-uri de vizibilitate operationala pentru decont (propuneri, batch-uri, item-uri).
- Pasul 9 finalizat: stabilizare runtime local (PostgreSQL + seed + validare smoke end-to-end).
- Pasul 10 finalizat: contract de navigatie pe rol + routing server-side.
- Pasul 11 finalizat: provisioning conturi (self-register si import CSV admin).
- Pasul 12 finalizat: frontend minimal browser-first cu detectare automata de rol la login.
- Pasul 13 finalizat: ecrane functionale pe roluri/rute cu actiuni API (dashboard, onboarding, pontaj, decont, export).
- Pasul 14 finalizat: auto-inrolare publica extinsa (parinte + afiliat), selectii cu search pentru scoala/club, plus validare practica end-to-end voucher->decont.
- Pasul 15 finalizat: wizard digital pentru inscriere beneficiar (4 pasi), validare scoala cu emitere automata token 250 puncte si creare automata enrollment lunar.
- Pasul 16 finalizat: scan voucher in portal afiliat + bootstrap automat sesiuni de antrenament + test API-only complet voucher->pontaj->eligibilitate->decont.
- Pasul 17A finalizat: extindere wizard afiliat (date juridice/fiscale complete, banci, CIS, sporturi multiple, declaratii obligatorii, contract platforma 5%, profil public afiliat).
- Pasul 17B finalizat: flux comision afiliat (confirm/contest cu motiv), dashboard ultimele 3 facturi + net 95%, blocare pontaj pe obligatii neconfirmate/contestate/restante.
- Pasul 18 finalizat: UX login simplificat (user/parola/login + 2 CTA de inrolare) si popup comision afiliat cu optiuni Confirm/Contest + motiv obligatoriu la contestatie.
- Pasul 19 finalizat: hardening QA/regresie (scripturi e2e rerun-safe pentru step14/16/17B + runner secvential full regression).

Documente cheie:
- `docs/architecture-mvp.md`
- `docs/data-model-step2.md`
- `docs/auth-rbac-step3.md`
- `docs/attendance-step4.md`
- `docs/eligibility-step5.md`
- `docs/settlement-step6.md`
- `docs/settlement-step7.md`
- `docs/settlement-step8.md`
- `docs/onboarding-step11-provisioning.md`
- `docs/frontend-step12.md`
- `docs/frontend-step13.md`
- `docs/onboarding-step14-self-enrollment.md`
- `docs/onboarding-step15-beneficiary-wizard.md`
- `docs/attendance-step16-voucher-scan.md`
- `docs/onboarding-step17-affiliate-wizard.md`
- `docs/settlement-step17b-commission-flow.md`
- `docs/frontend-step18-login-commission-ux.md`
- `docs/qa-step19-regression-hardening.md`
- `handover_state.md`

Structura initiala:
- `apps/api` - backend modular pentru domeniile principale
- `apps/web` - interfata web responsive pentru administratie, afiliati si parinti
- `packages/contracts` - DTO-uri, contracte API si tipuri partajate
- `packages/shared-kernel` - primitive comune, utilitare si conventii cross-domain
- `infra/db` - decizii si materiale legate de persistenta
- `docs` - documentatie de arhitectura si decizii
