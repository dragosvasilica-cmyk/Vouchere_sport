# Sport2Edu Step 4 - Attendance module, medical document flow

## Scope implemented

Step 4 introduces the attendance backend module with:
- attendance state transitions;
- medical document attach flow;
- municipality validation/reject actions for medical documents;
- role and scope protection on all attendance endpoints.

## State machine

Implemented attendance statuses:
- `ABSENT_NEUTRAL`
- `PRESENT`
- `MEDICAL_PENDING_DOCUMENT`
- `MEDICAL_VALID`
- `MEDICAL_REJECTED`

Implemented transition guard:
- from `ABSENT_NEUTRAL` -> `PRESENT`, `MEDICAL_PENDING_DOCUMENT`
- from `PRESENT` -> `ABSENT_NEUTRAL`, `MEDICAL_PENDING_DOCUMENT`
- from `MEDICAL_PENDING_DOCUMENT` -> `ABSENT_NEUTRAL`, `PRESENT`, `MEDICAL_VALID`, `MEDICAL_REJECTED`
- from `MEDICAL_VALID` -> `MEDICAL_PENDING_DOCUMENT`, `ABSENT_NEUTRAL`, `PRESENT`
- from `MEDICAL_REJECTED` -> `MEDICAL_PENDING_DOCUMENT`, `ABSENT_NEUTRAL`, `PRESENT`

`MEDICAL_VALID` requires a linked medical document.

## Endpoints added

Affiliate scope endpoints (`ROLE_AFFILIATE_MANAGER`, `ROLE_AFFILIATE_COACH` + `AFFILIATE` scope):
- `GET /api/attendance/grid`
- `POST /api/attendance/mark-present`
- `POST /api/attendance/reset-absent`
- `POST /api/attendance/mark-medical-pending`
- `POST /api/attendance/upload-medical-document`

Municipality endpoints (`ROLE_ADMIN_MUNICIPALITY` or `ROLE_FINANCE_MUNICIPALITY`):
- `POST /api/attendance/validate-medical-document`
- `POST /api/attendance/reject-medical-document`

## Persistence behavior

Attendance writes:
- `affiliates.attendance_record`
- `affiliates.attendance_change_log`

Medical document writes:
- `audit.document`
- `audit.document_validation`
- `audit.document_link`
- plus link back to `affiliates.attendance_record.medical_document_id_ref`

Month closure guard:
- transitions are blocked if `affiliates.monthly_closure` is `CLOSED` for the affiliate + cycle.

## Current limitations

1. Upload flow is metadata-based (bucket/object/checksum), no binary streaming endpoint yet.
2. No anti-virus callback integration yet (document starts as `PENDING` scan status).
3. No automatic audit event writes to `audit.audit_event` yet.
4. No dedicated endpoint yet for bulk "mark all present" operation.

## Next technical step

Step 5 should implement:
- month closure/reopen workflow endpoints;
- eligibility calculation pipeline over attendance + medical valid states;
- idempotent recalculation versioning into `municipality.eligibility_result`.
