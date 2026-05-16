# Sport2Edu Step 5 - Month closure and eligibility calculation

## Scope implemented

Step 5 adds backend operations for:
- affiliate month closure;
- municipality month reopen;
- end-of-month eligibility calculation for settlement.

## Endpoints added

- `POST /api/attendance/close-month`
  - role: `ROLE_AFFILIATE_MANAGER`
  - scope: `AFFILIATE` via `affiliateId`

- `POST /api/attendance/reopen-month`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`

- `POST /api/attendance/calculate-eligibility`
  - role: `ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`

## Implemented rules

1. Attendance transitions are blocked when `monthly_closure` is `CLOSED`.
2. Eligibility calculation requires the month to be `CLOSED` for the affiliate/program cycle.
3. Formula:
   - `qualifying_sessions = attended_sessions + medical_valid_sessions`
   - `achieved_pct = qualifying_sessions / total_sessions * 100`
   - eligible if `achieved_pct >= attendance_threshold_pct`
4. Calculation history:
   - previous `eligibility_result` rows are marked `is_current = false`
   - a new version is inserted with incremented `calculation_version`

## Persistence updates

Calculation writes:
- `municipality.eligibility_result`
- `municipality.monthly_token` status updates:
  - `ELIGIBLE_FOR_SETTLEMENT`
  - `INELIGIBLE`

Month closure writes:
- `affiliates.monthly_closure`

## Current limitations

1. No automatic write to `audit.audit_event` for closure/reopen/calculate actions yet.
2. No scheduler/cron wrapper yet for automatic end-of-month run.
3. No protection yet against concurrent duplicate calculate requests.

## Next step

Step 6 should build decont pipeline:
- proposal generation from current eligibility results;
- affiliate confirmation;
- municipality approval and payment batch preparation.
