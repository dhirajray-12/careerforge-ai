# Foundation verification

Run lint, type checks, Vitest and both web and API builds from the repository root. The foundation suite exercises malformed input, origins, account authorization, config validation, JWT expiry and purpose, and liveness and readiness behavior using injected dependencies.

Set TEST_MONGODB_URI for integration tests. The suite creates and drops a unique database and covers owner-scoped profiles, photos, session management, account lifecycle, role checks, email links and Google callback handling with a synthetic identity provider. Set TEST_REDIS_URL to exercise two API instances against the same Redis store. CI provisions both services.

React Testing Library covers OAuth availability and onboarding. Local Chrome smoke tests exercise complete account flows. Live Google and SMTP checks require configured credentials.

The Flutter suite covers native refresh coalescing, revocation, offline restore, SSE framing, and sign-in validation. An opt-in MongoDB-backed API check verifies that a browser session sees an application edited using a restored native session. The backend Supertest suite also verifies shared application ownership and Google identity linking. Run the Flutter checks using the [mobile setup guide](MOBILE_SETUP.md).

Phase 3 tests extract real PDF and DOCX fixtures and exercise version ownership, ATS report exports, job evidence, duplicate interview answers and account deletion. Scoring tests cover literal skill boundaries, provider-output validation and contact redaction. The BullMQ test requires both disposable MongoDB and disposable Redis. Tests perform no live AI calls.

Phase 5 tests cover application ownership and revisions, CSV export, PDF and DOCX export, communication context, learning progress and a weekly-hours regression. Reminder delivery tests use a test mail adapter and verify opt-in and concurrent deduplication. Live delivery and scheduled Redis runs require configured services.
