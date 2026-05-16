## Handover State
- Project: Sport2Edu
- Current step: Step 19 - QA regression hardening
- Status: Completed
- Last completed work:
  - Hardened E2E scripts to be rerun-safe:
    - `flow_step14_e2e.js`
    - `flow_step16_full_api_e2e.js`
    - `flow_step17b_commission_e2e.js`
  - Added automatic cleanup for test artifacts (proposal/lines/payment items/eligibility/commission obligations/month closure) before flow execution.
  - Standardized deterministic demo scopes for hardening flows (`school2`, `affiliate2`, manager/school validator/parent dedicated demo users).
  - Added sequential full regression runner:
    - `apps/api/scripts/flow_step19_regression.js`
    - executes Step 14 -> Step 15 -> Step 16 -> Step 17B in order.
  - Added QA documentation for regression hardening and execution rule (no parallel run for Step16+Step17B).

- Files created or changed:
  - apps/api/scripts/flow_step14_e2e.js
  - apps/api/scripts/flow_step16_full_api_e2e.js
  - apps/api/scripts/flow_step17b_commission_e2e.js
  - apps/api/scripts/flow_step19_regression.js
  - apps/api/README.md
  - docs/qa-step19-regression-hardening.md
  - README.md
  - handover_state.md

- Verification executed:
  - `npm.cmd run build` (apps/api) -> OK
  - `node --check apps/api/scripts/flow_step14_e2e.js` -> OK
  - `node --check apps/api/scripts/flow_step16_full_api_e2e.js` -> OK
  - `node --check apps/api/scripts/flow_step17b_commission_e2e.js` -> OK
  - `GET /api/health` -> OK
  - `node scripts/flow_step14_e2e.js` -> OK
  - `node scripts/flow_step15_beneficiary_wizard_e2e.js` -> OK
  - `node scripts/flow_step16_full_api_e2e.js` -> OK
  - `node scripts/flow_step17b_commission_e2e.js` -> OK

- Operational note for repeated E2E runs:
  - Step 16 and Step 17B must run sequentially, not in parallel.
  - Recommended single command for full local validation: `node scripts/flow_step19_regression.js`.

- Exact next step:
  - Git handoff/package step:
    - review diff,
    - create commit for Step 19 hardening,
    - push to remote branch once `origin` is configured.

- Notes for next AI:
  - DB migrations required in order: `001..009`.
  - Preserve agreed UX constraints (simple login + 2 CTA + popup Confirm/Contest with mandatory contest reason).
  - Keep regression scripts rerun-safe; avoid introducing parallel execution over shared affiliate/cycle test data.
