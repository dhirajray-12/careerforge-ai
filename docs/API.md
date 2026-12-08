# API contract

Both clients use /api/v1. [OpenAPI](openapi.json) describes implemented routes. Section 25 of the product requirements covers the wider roadmap.

## Account email routes

| Route | Request | Success |
|---|---|---|
| POST /auth/forgot-password | email | 202 with a generic acknowledgement |
| POST /auth/resend-verification | email | 202 with a generic acknowledgement |
| POST /auth/verify-email | token | 204 |
| POST /auth/reset-password | token and password | 204 and revocation of existing credentials |

Link requests return 503 if mail delivery is disabled. An invalid, expired or consumed link returns 400. Verification links last 24 hours. Reset links last 30 minutes. A successful reset signs out previous sessions. Only token digests are stored in MongoDB. Registration starts asynchronous verification email delivery when a mail adapter is configured. Existing users can request verification from their profile.

## Account management

| Route | Input and result |
|---|---|
| GET /auth/options | Returns enabled browser sign-in options |
| GET /auth/google and GET /auth/google/callback | Browser redirect with state, PKCE and a refresh cookie on success |
| PUT /users/me/onboarding | Saves profile fields and skill preferences and returns the profile |
| POST /users/me/password | Checks currentPassword and saves password. Returns 204 and revokes all sessions |
| DELETE /users/me | Checks password and permanently deletes the account. Returns 204 |
| GET /users/me/export | Downloads account JSON with up to 1,000 recent sessions, including a photo if present |
| DELETE /users/me/sessions/:id | Revokes a session owned by the caller and returns 204 |
| GET, PUT, DELETE /users/me/photo | Reads, uploads or removes the private photo. Upload uses multipart field photo, maximum 1 MiB |
| GET /admin/summary | Returns account count and readiness. Administrator role required |

Account routes use bearer authentication. Sign-in can remain enabled for accounts awaiting email verification. A Google-only account can set a local password through email recovery before using password-protected settings.

## Core career tools

| Method and route | Contract |
|---|---|
| GET /career/dashboard | Owner-scoped activity totals, recent scores and current-day provider usage |
| POST /resumes/upload | Multipart `file` and optional `versionOf`. Returns 202 for BullMQ or 201 after local extraction. Poll the version or collection until status is ready or failed |
| GET /resumes, GET /resumes/:id | Up to 50 version summaries or one version with extracted text |
| DELETE /resumes/:id | Deletes the version, its analyses and its job matches |
| POST /resumes/:id/analyze, GET /resumes/:id/analyses | Creates one ATS estimate or returns up to 20 saved reports. A pending or failed resume returns 409 |
| GET /resumes/:id/export | Downloads the latest analysis as PDF |
| POST /jobs/match, GET /jobs/matches | Creates a comparison using `resumeId`, `title` and `description`, or lists up to 30 comparisons |
| GET, DELETE /jobs/matches/:id | Reads or removes an owner-scoped comparison |
| POST /interviews/start | Creates a session using role, category, level, optional resume and context, and a question count from 3 to 5 |
| GET /interviews, GET /interviews/:id | List up to 30 sessions or resume a session by ID |
| POST /interviews/:id/answer | Accepts the current zero-based position and answer. A stale or repeated position returns 409 |
| POST /interviews/:id/complete, GET /interviews/:id/report | Finish early after at least one answer or read a completed report |

Career routes require bearer authorization. Resume ingestion limits files to 4 MiB, PDFs to 20 pages and extracted text to 24,000 characters. DOCX extraction reads bounded document XML. Career results use fixed recent-record caps. Requests fail with 429 when rate limits or provider quotas are reached and with 502 if a configured provider fails. Account export includes up to 200 recent records of each career data type. Account deletion removes career records.

## Knowledge Lab

| Method and route | Contract |
|---|---|
| GET /knowledge/options | Configured retrieval and answer modes |
| GET /documents, GET /documents/:id/status | Private library list or current document status |
| POST /documents/upload | Multipart `file` and optional `title`. Returns 201 inline or 202 when indexing is queued |
| POST /documents/import-resume | Imports the extracted text of the owned resume version identified by `resumeId` |
| PATCH /documents/:id, PUT /documents/:id/content | Rename metadata or replace content with a new multipart upload and revision |
| GET /documents/:id/chunks/:chunkId | Reads a cited passage from the active revision |
| DELETE /documents/:id | Deletes the document and its indexed passages |
| GET, POST /chat/conversations | List or create a private conversation |
| GET, PATCH, DELETE /chat/conversations/:id | Read recent turns, rename, or delete |
| POST /chat/conversations/:id/messages | Streams an answer to `question` with a UUID `requestId` and optional `documentIds` |
| POST /chat/conversations/:id/regenerate | Streams a new answer for the latest `turnId` with a new UUID `requestId` |
| PATCH /chat/conversations/:id/messages/:turnId/feedback | Set feedback to helpful, unhelpful or null |

All Knowledge Lab routes require bearer authorization. Streaming responses use `text/event-stream`. The API emits `status`, `delta` and `done` as JSON event payloads. Once headers are sent, failures use an `error` event. Cancel by closing the connection. A replay can emit only `done`. See [Knowledge Lab](KNOWLEDGE.md) for index configuration and retention.

## Career Desk

| Route | Contract |
|---|---|
| GET, POST /applications | List 50 records per page with `q`, `status`, `sort` and `page`, or create an application |
| GET, PATCH, DELETE /applications/:id | Read or modify an owned record. PATCH requires its revision |
| GET /applications/calendar, GET /applications/export | Interview and follow-up dates for a UTC `month`, or up to 2,000 filtered rows as CSV |
| GET, POST /resume-drafts | List recent private drafts or create a draft |
| GET, PUT, DELETE /resume-drafts/:id | Read revision history, save with a revision, or delete |
| POST /resume-drafts/:id/duplicate, GET /resume-drafts/:id/export/:format | Duplicate saved content or export it as PDF or DOCX |
| POST /resume-drafts/polish | Return editable suggestions for supplied text |
| POST /communications/generate, GET /communications/history | Create a draft or list recent drafts |
| PATCH, DELETE /communications/:id | Edit subject, text or favorite state, or delete |
| POST /skills/analyze, POST /roadmaps/generate | Compare self-reported skills or generate a persistent study plan |
| GET /roadmaps, GET or DELETE /roadmaps/:id | List, read or delete saved plans |
| PATCH /roadmaps/:id/progress | Set completion for a single step using `stepId` and `completed` |
| GET /notifications, PATCH /notifications/:id/read, PATCH /notifications/read-all | List due reminders or mark them read |
| GET, PATCH /notifications/preferences | Read preferences or opt into email reminders after verification |
| GET /planner/dashboard | Application counts, upcoming dates, draft counts, progress and unread reminders |

Career Desk routes require bearer authorization. Application and resume draft edits return 409 for a stale revision. Calendar and reminder dates use UTC. Account export includes owned planner data, with per-type limits. Account deletion removes applications, drafts, study plans and notifications. See [Career Desk](CAREER_DESK.md) for behavior and limits.

| Operation | Input | Success |
|---|---|---|
| register, login | email, password, name for registration, optional native client header | registration acknowledgement, then browser cookie and access token or native token pair at login |
| refresh, logout, logout-all | browser cookie or native refresh credential for refresh and logout, access bearer for logout-all | browser cookie and access token or native token pair from refresh, 204 from logout |
| forgot/reset/verify | email or single-use token and new password as applicable | generic acceptance or 204 |
| Google login/callback | state, authorization code, and browser flow cookie | PKCE exchange and browser session |
| POST /auth/google/mobile | native client header and Google ID token without Origin | same linked account and native token pair |
| me, profile update, sessions, delete | bearer, allowlisted editable fields, reauthentication for deletion | public profile, session metadata or 204 |
| resume/document upload | multipart file, optional resume version ID or document title | ID and processing state |
| resume analyze, matches | resume version ID, title and job text for match | saved report or comparison with component scores and evidence |
| interview start/answer/complete | role, category and level, then the current position and answer | persisted interview state and a separate completed report |
| conversation CRUD and messages | title, message text, document scope | conversation metadata or stream of deltas and citations |
| application CRUD | company, role, status, dates and optional notes, current revision for edits | versioned application or 204 |
| roadmap and skills | target role, evidence sources, time budget, completed topic IDs | prioritized gaps and milestones |
| communications | type, tone, company, job, approved facts | editable draft |
| dashboard, notifications | access bearer | owner-only aggregates or bounded reminder list |
| health/live, health/ready | public, no credentials | 200 or 503 when dependencies unavailable |

The applications list accepts `page` and returns `items`, `total`, `page` and `pageSize`. Resume, interview, match, document, learning, outreach and notification histories return bounded arrays. Resume uploads return 201 for inline ingestion or 202 when queued. Resume analysis and job matching return their persisted results with 201. Use bearer authorization for private endpoints. Responses include a request ID and errors include a machine-readable code. Mobile uses the same SSE chat protocol and polls for ingestion or reminder updates.
