# Sport2Edu Step 6 - Settlement pipeline and payment export

## Scope implemented

Step 6 adds backend operations for:
- generation of reimbursement proposals from current eligibility results;
- affiliate confirmation of proposals;
- municipality approval or rejection of proposals;
- payment batch creation from approved proposals;
- treasury XML export for payment batches.

## Endpoints added

- `POST /api/settlement/generate-proposals`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`
  - input: `programCycleId`, optional `affiliateId`

- `POST /api/settlement/confirm-proposal`
  - role: `ROLE_AFFILIATE_MANAGER`
  - scope: `AFFILIATE` via `affiliateId`
  - input: `programCycleId`, `affiliateId`

- `POST /api/settlement/approve-proposal`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`
  - input: `proposalId`

- `POST /api/settlement/reject-proposal`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`
  - input: `proposalId`, `reason`

- `POST /api/settlement/create-payment-batch`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`
  - input: `programCycleId`

- `POST /api/settlement/export-payment-xml`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`
  - input: `paymentBatchId`

## Implemented rules

1. Proposals are generated only from current eligible results (`is_current = true`, `is_eligible = true`) linked to tokens with status `ELIGIBLE_FOR_SETTLEMENT`.
2. Existing proposal lines are rebuilt on generation; proposal totals are recalculated from included lines.
3. Approved or paid proposals are treated as locked and cannot be regenerated.
4. Payment batches include only approved proposals not already linked to another batch.
5. XML export is allowed only for payment batches in `DRAFT` state and marks:
   - batch as `EXPORTED`;
   - batch items as `SENT`;
   - export metadata row in `municipality.payment_export`.

## Configuration

- `SETTLEMENT_POINT_VALUE_CENTS` (optional, default `100`)
  - conversion used for `amount_cents = points * point_value_cents`.

## Persistence updates

Step 6 writes and updates:
- `municipality.reimbursement_proposal`
- `municipality.reimbursement_line`
- `municipality.payment_batch`
- `municipality.payment_batch_item`
- `municipality.payment_export`

No new DDL was required; existing Step 2 schema objects were reused.

## Current limitations

1. XML payload is generated and stored as metadata response content, but no filesystem/object-storage persistence adapter is added yet.
2. No explicit transition to `SUBMITTED_TO_MUNICIPALITY`; approval is accepted directly from `CONFIRMED_BY_AFFILIATE`.
3. No automatic marking of proposal status to `PAID` after treasury confirmation.

## Next step

Step 7 should harden settlement and audit trail:
- write `audit.audit_event` for settlement actions;
- add conflict-safe guards for repeated batch/export operations;
- prepare treasury feedback endpoint for `SETTLED` / `FAILED` item reconciliation.
