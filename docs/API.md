# API contract

Both clients use /api/v1. The product requirements section 25 enumerates method and path for each feature. The table below defines planned payloads and outcomes. The published foundation contract in openapi.json enumerates implemented routes only.

| Operation | Input | Success |
|---|---|---|
| register, login | normalized email, password, registration name, client type | public account and session after login |
| refresh, logout, logout-all | browser cookie or mobile refresh credential, access bearer for logout-all | rotated token pair or 204 |
| forgot/reset/verify | email or single-use token and new password as applicable | generic acceptance or 204 |
| Google login/callback | allowlisted client, state, authorization code | PKCE exchange and session |
| me, profile update, sessions, delete | bearer, allowlisted editable fields, reauthentication for deletion | public profile, session metadata or 204 |
| resume/document upload | multipart file, title | 202 with ID and processing state |
| resume analyze, matches | resume version ID, job text for match | 202 with job ID, final report has component scores and evidence |
| interview start/answer/complete | role, level, mode, then question ID and answer | current question, report ID when complete |
| conversation CRUD and messages | title, message text, document scope | conversation metadata or stream of deltas and citations |
| application CRUD | company, title, stage, dates and optional notes | versioned application or 204 |
| roadmap and skills | target role, evidence sources, time budget, completed topic IDs | prioritized gaps and milestones |
| communications | type, tone, company, job, approved facts | editable draft |
| dashboard, notifications | identity, cursor, read filter | owner-only aggregates or notification page |
| health/live, health/ready | public, no credentials | 200 or 503 when dependencies unavailable |

Private lists use opaque cursor and limit (default 20, maximum 100), returning data and nextCursor. Create returns 201, accepted processing returns 202. Use bearer authentication on private endpoints. Return 400 for invalid fields, 401 for expired credentials, 403 for insufficient privilege, 404 for absent or foreign entities, 409 for version conflict, 413 for oversized files, 429 for throttling and 503 for dependency outages. Return a request ID and machine-readable error code. Protect mutating operations with ownership predicates and versioned writes. Clients can poll job status after a lost Socket.IO event.
