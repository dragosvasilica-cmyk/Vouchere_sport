# Settlement Step 17B - Flux Comision Afiliat + Gating Pontaj

## Obiectiv
Implementarea mecanismului operational pentru comisionul platformei:
- emitere obligatie comision la confirmarea propunerii de decont,
- popup decizie afiliat (`Confirm` / `Contest`),
- blocare pontaj cand exista obligatii blocate,
- dashboard afiliat cu ultimele 3 facturi si venit net (95%).

## Baza de date
- Migratie noua: `infra/db/009_step17b_commission_flow.sql`
  - status nou in enum obligatii: `CONTESTED`
  - coloane noi in `affiliates.affiliate_platform_obligation`:
    - `confirmed_by_user_id_ref`
    - `contested_at`
    - `contested_by_user_id_ref`
    - `contest_reason`
    - `invoice_reference`
  - index unic pe `(affiliate_id, source_program_cycle_id_ref)` pentru o obligatie/ciclu.

## Flux automat la decont
La `POST /api/settlement/confirm-proposal`:
1. propunerea devine `CONFIRMED_BY_AFFILIATE`;
2. sistemul genereaza/actualizeaza obligatia de comision pentru afiliat:
   - `gross_amount_cents` = valoarea decontului propus;
   - `fee_percent` = din contract (fallback 5%);
   - `fee_amount_cents` = comision calculat;
   - `status = PENDING_CONFIRMATION`;
   - `due_at = now + 15 zile`.

## Endpoint-uri noi (afiliat)
- `GET /api/settlement/affiliate/commission-dashboard?affiliateId=...`
  - returneaza:
    - `activeObligation` (pentru popup),
    - `requiresPopupDecision`,
    - `blockingReasons`,
    - `lastThreeInvoices`,
    - `aggregate` (gross/fee/net + `netPercent=95`).

- `POST /api/settlement/affiliate/confirm-obligation`
  - input: `affiliateId`, `obligationId`
  - status nou: `CONFIRMED`

- `POST /api/settlement/affiliate/contest-obligation`
  - input: `affiliateId`, `obligationId`, `reason`
  - `reason` este obligatoriu
  - status nou: `CONTESTED`

## Gating pontaj
In modulul Attendance, inainte de operatii critice:
- `mark-present`
- `reset-absent`
- `mark-medical-pending`
- `upload-medical-document`
- `close-month`

sistemul:
1. aplica automat `OVERDUE` pentru obligatii depasite la termen;
2. blocheaza operatiile daca exista status:
   - `PENDING_CONFIRMATION`
   - `CONTESTED`
   - `OVERDUE`

Mesajele de eroare identifica explicit obligatia care blocheaza.

## Frontend minimal (pentru test API)
In dashboard afiliat (`apps/web/app.js`) au fost adaugate actiuni:
- `Dashboard Comision`
- `Popup: Confirma Sold`
- `Popup: Contesta Sold` (cu motiv obligatoriu)

Acestea pregatesc terenul pentru UX-ul final cu popup dedicat.

## Verificare
- `npm.cmd run build` in `apps/api` -> OK
- `node --check apps/web/app.js` -> OK

