# Sport2Edu Step 8 - Settlement visibility endpoints

## Scope implemented

Step 8 introduces read/query APIs for operational visibility over settlement state:
- proposal list views (municipality and affiliate scoped);
- payment batch list view;
- payment batch item list view.

## Endpoints added

- `GET /api/settlement/municipality/proposals`
  - roles: `ROLE_ADMIN_MUNICIPALITY`, `ROLE_FINANCE_MUNICIPALITY`
  - query: `programCycleId`, optional `affiliateId`, optional `status`, optional `limit`, optional `offset`

- `GET /api/settlement/affiliate/proposals`
  - role: `ROLE_AFFILIATE_MANAGER`
  - scope: `AFFILIATE` via `affiliateId`
  - query: `programCycleId`, `affiliateId`, optional `status`, optional `limit`, optional `offset`

- `GET /api/settlement/municipality/payment-batches`
  - roles: `ROLE_ADMIN_MUNICIPALITY`, `ROLE_FINANCE_MUNICIPALITY`
  - query: optional `programCycleId`, optional `limit`, optional `offset`

- `GET /api/settlement/municipality/payment-batch-items`
  - roles: `ROLE_ADMIN_MUNICIPALITY`, `ROLE_FINANCE_MUNICIPALITY`
  - query: `paymentBatchId`, optional `limit`, optional `offset`

## Response characteristics

1. All list endpoints return `{ total, rows }` for pagination.
2. `limit` defaults:
   - proposals/batches: `50`
   - batch items: `100`
3. Numeric DB fields are normalized to numbers in API responses.
4. Timestamps are returned as ISO-8601 strings.

## Persistence impact

No new write operations and no new DDL; Step 8 reuses existing settlement tables.

## Next step

Step 9 should focus on quality gates:
- add integration tests for settlement status transitions;
- add regression tests for RBAC+scope on new read endpoints;
- add smoke scripts for end-to-end settlement flow.
