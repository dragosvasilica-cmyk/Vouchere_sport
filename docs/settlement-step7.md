# Sport2Edu Step 7 - Settlement hardening, audit trail and treasury reconciliation

## Scope implemented

Step 7 adds:
- audit event writes for critical settlement actions;
- conflict-safe behavior for proposal-to-batch and export transitions;
- treasury feedback endpoint for payment item reconciliation.

## Endpoints added

- `POST /api/settlement/reconcile-payment-item`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`
  - input:
    - `paymentBatchItemId`
    - `status` (`CONFIRMED` or `FAILED`)
    - optional `failureReason`

## Hardening updates

1. `create-payment-batch` now performs a conflict-safe reservation:
   - only proposals currently `APPROVED` and not already present in any `payment_batch_item` are selected;
   - selected proposals are atomically moved to `SUBMITTED_TO_MUNICIPALITY` in the same transaction.
2. `export-payment-xml` now locks the batch row (`FOR UPDATE`) and exports only from `DRAFT`.
3. Batch reference generation now includes UUID suffix to reduce collision risk.

## Treasury reconciliation behavior

1. Reconciliation accepts only `SENT` items (or idempotent same-status repeats).
2. Item status becomes `CONFIRMED` or `FAILED`.
3. Batch status is recalculated from item statuses:
   - all `CONFIRMED` => `SETTLED`
   - all `FAILED` => `FAILED`
   - mixed/partial => `PARTIALLY_SETTLED`
4. When batch becomes `SETTLED`, linked reimbursement proposals are marked `PAID`.

## Audit events written

For each action, `audit.audit_event` receives payload metadata:
- `SETTLEMENT_PROPOSALS_GENERATED`
- `SETTLEMENT_PROPOSAL_CONFIRMED`
- `SETTLEMENT_PROPOSAL_APPROVED`
- `SETTLEMENT_PROPOSAL_REJECTED`
- `SETTLEMENT_PAYMENT_BATCH_CREATED`
- `SETTLEMENT_PAYMENT_XML_EXPORTED`
- `SETTLEMENT_PAYMENT_ITEM_RECONCILED`

## Current limitations

1. API does not yet expose read/list endpoints for audit browsing.
2. Export payload is still returned inline; no persistent binary export storage adapter is implemented.
3. No automated retry policy exists for failed treasury items.

## Next step

Step 8 should add observability and operational tooling:
- list/query endpoints for settlement and reconciliation state;
- basic integration tests for settlement transitions;
- operational dashboard primitives for municipality users.
