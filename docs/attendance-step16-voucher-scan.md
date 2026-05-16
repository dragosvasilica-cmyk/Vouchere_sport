# Attendance Step 16 - Scan Voucher + API-only end-to-end

## Obiectiv
Eliminarea dependentei de insert-uri manuale in DB pentru pornirea fluxului de pontaj/decont, printr-un endpoint dedicat de scanare voucher in portalul afiliat.

## Implementare

### Endpoint nou
- `POST /api/attendance/scan-voucher`

Input:
- `affiliateId` (obligatoriu)
- `tokenCode` (obligatoriu)
- `trainingGroupId` (optional)
- `trainingGroupName` (optional)
- `sessionStartsHour` (optional, default `17`)
- `sessionDurationMinutes` (optional, default `90`)

### Ce face scanarea voucherului
1. Valideaza voucherul (`municipality.monthly_token`) dupa `tokenCode`.
2. Blocheaza utilizarea daca token-ul este in status final (`CANCELLED`, `EXPIRED`, `SETTLED`).
3. Previne asocierea la alt club daca token-ul e deja atasat unui alt afiliat.
4. Stabileste grupa de antrenament:
   - valideaza grupa existenta daca vine `trainingGroupId`, sau
   - creeaza automat grupa (daca lipsea) pe baza `trainingGroupName`.
5. Face upsert pentru `affiliates.monthly_enrollment` (si dezactiveaza enrollment-uri curente conflictuale pentru acelasi elev/ciclu).
6. Marcheaza token-ul ca `ASSIGNED_TO_AFFILIATE` + `assigned_at`.
7. Asigura `affiliates.monthly_closure` in stare `OPEN`.
8. Creeaza automat sesiuni planificate pentru luna curenta (Marti/Joi) daca nu exista deja pentru grupa/ciclu.

## UI
- In ecranul afiliat `/app/attendance/grid`, a fost adaugata actiunea `Scan Voucher` inaintea grilei.

## Validare executata
- `npm run build` (API): OK
- `node scripts/flow_step16_full_api_e2e.js`: OK

Flux acoperit de script:
1. `parent` submit dosar
2. `school` aprobare dosar
3. `affiliate` scan voucher
4. pontaj (prezente + medical)
5. validare medical
6. inchidere luna + eligibilitate
7. generate/confirm/approve proposal
8. create batch + export XML + reconcile

Rezultat: flux complet `voucher -> pontaj -> eligibilitate -> decont` ruleaza API-only, fara bootstrap SQL direct in runtime.

