# CareerForge AI implementation status

- [x] Phase 1 planning. Product requirements, engineering design, API contracts, acceptance gates, estimates and risks are in docs/.
- [x] Phase 2 foundation implementation. npm workspaces, React/Vite, Express, Mongoose, Redis configuration, environment validation, shared contracts, account management, web layouts and testing.
  - [x] Email verification and password recovery with expiring single-use links, SMTP and a local development outbox.
  - [x] Google OAuth, signed-in password change, onboarding, role checks, session revocation, private profile photos, and account deletion/export.
  - [x] Distributed auth rate limiting, React Testing Library coverage, shared DTO packaging and account layouts.
  - [ ] External verification. Exercise real Google and SMTP credentials and run the two-instance rate-limit test against Redis in CI.
- [x] Phase 3 core implementation. Server-side LangChain and structured output validation, private versioned PDF/DOCX ingestion, ATS estimates and PDF reports, evidence-based job matching, persistent mock interviews, workspace activity and daily usage tracking.
  - [ ] External verification. Exercise the configured OpenAI chat and embedding models and the BullMQ resume worker against live Redis.
  - [ ] Follow-up coverage. Add scanned-resume OCR, richer resume layouts, and multilingual PDF report fonts when needed.
- [x] Phase 4 core implementation. Private document revisions and resume imports, optional embeddings and Atlas Vector Search, cited chat with SSE, conversation management and retrieval evaluation.
  - [ ] External verification. Run live Atlas and OpenAI checks with configured credentials, and exercise queue-backed document indexing on Redis.
  - [ ] Extend source connectors after career management ships. Automatic indexing of profile fields, saved matches, interview reports and learning roadmaps is pending.
- [x] Phase 5 career management implementation. Application board/list/calendar, resume drafting and exports, communications, skill-gap assessments, learning plans, reminders and dashboard analytics.
  - [ ] External verification. Exercise live Redis reminder scheduling, SMTP delivery and configured AI drafting.
  - [ ] Later extensions. Resource curation, richer portfolio planning and completion or security notification events.
- [ ] Phase 6 release verification.
  - [x] Implement the Flutter workspace and Android/iOS runners. Share the existing API, accounts and career records with the web app.
  - [x] Verify native session rotation and shared application edits with MongoDB. Verify the Google account-linking contract with a synthetic identity.
  - [ ] Run the Flutter tests and produce the Android APK and AAB. Windows Application Control blocked the Dart VM used by Flutter. The mobile CI workflow defines these checks and has yet to run.
  - [ ] Verify iOS compilation and signing on macOS, and exercise live Google sign-in with registered clients.
- [ ] Phase 7 production verification.
  - [x] Implement the Ubuntu release path under `linux/` with Nginx, PM2, systemd, TLS setup, rollback, health checks, log rotation, and encrypted backups.
  - [x] Split the HTTP and BullMQ roles. Readiness checks MongoDB and the worker heartbeat for the active release.
  - [x] Verify Nginx routing, headers, streaming, and asset caching on loopback. Rehearse an encrypted MongoDB restore and verify data in the scratch namespace.
  - [ ] Run the Linux workflow on Ubuntu to verify live Redis processing, PM2 lifecycle, and release rollback. Windows Application Control blocked the portable Redis fixture.
  - [ ] Verify TLS issuance and renewal, reboot recovery, monitoring and the release on the target host.
- [ ] Phase 8. Optional advanced features and billing.

## Linux checkpoint

The deployment files, operations scripts, and runbook are under `linux/`. Bash syntax and ShellCheck passed. Nginx 1.30.8 passed configuration validation, local TLS and redirect checks, SPA navigation, API error isolation, forwarded-IP replacement, SSE delivery, asset caching, and 40 frontend reads. The MongoDB rehearsal encrypted a synthetic backup, restored it into a fresh namespace, verified the record, and removed the verification databases.

Node.js 24 formatting, lint, TypeScript and both production builds passed. The test suite passed 45 tests against local MongoDB and skipped four Redis-dependent tests, including the split-worker test. The workspace npm audit reported zero known vulnerabilities. Ubuntu CI and target-host checks remain open.

## Flutter checkpoint

The Flutter client includes account onboarding, a dashboard, resume analysis, job matching, interview reports, cited chat, application tracking, learning plans, outreach drafts and in-app reminders. It reuses Express and MongoDB. The app exposes system, light and dark themes and polls for queued uploads and reminders while their screens are active.

Dart formatting and static analysis passed. The Node.js 24 suite passed 45 tests against local MongoDB, with three Redis-dependent checks skipped. JavaScript formatting, lint, TypeScript and both production builds passed. The npm audit reported zero known vulnerabilities.

The Android and iOS runner sources are in `mobile/`. The Windows host denied execution of the Dart VM used by Flutter, so this run produced no APK, AAB or Flutter test results. `Verify Flutter mobile` runs Dart checks, the Flutter tests and API parity flow, packages Android, and compiles an unsigned iOS runner on GitHub-hosted runners.

## Career Desk checkpoint

The Node.js 24 suite passed 43 tests against local MongoDB. Three Redis-dependent tests were skipped. Chrome verified application stages, calendar and CSV export, resume autosave and PDF/DOCX downloads, draft editing and favorites, learning progress, and reminder read state. It also checked the Notifications view at 390px. The dependency audit reported zero known vulnerabilities. Live Redis scheduling, SMTP delivery and configured AI drafting remain verification gates.

## Knowledge Lab checkpoint

Chrome verified upload, streamed cited answers, source lookup, feedback, conversation persistence after reload, replacement, regeneration and mobile layout. The local preview runs on MongoDB with keyword retrieval and extractive answers. The Phase 4 audit reported zero known dependency vulnerabilities. Atlas, Redis and OpenAI integration remain external verification gates.

The final suite passed 35 tests against local MongoDB. Three Redis-dependent tests were skipped. Formatting, lint, TypeScript and both production builds passed.

## Core career tools checkpoint

The Phase 3 suite passed 24 automated tests against MongoDB, including real PDF/DOCX fixtures, isolation, versioning, report output and duplicate interview answer protection. Two Redis-dependent tests were skipped locally and are configured in CI. Chrome passed upload, analysis, report download, job comparison and interview resume and completion at desktop and mobile widths. The local preview uses practice mode and inline extraction. The dependency audit reported zero known vulnerabilities.

## Foundation checkpoint

The final Phase 2 verification passed 17 automated tests, including MongoDB integration and React Testing Library coverage. One Redis integration test was skipped locally and is configured in CI. Chrome passed onboarding, export, password change and deletion on a synthetic account. Lint, formatting, type checks, web and API builds and the dependency audit passed. The local preview is running with MongoDB and the development mail outbox.

On 2026-12-08 the Vitest suite passed 11 tests against a temporary MongoDB 7.0.24 instance. The integration suite covered private profile persistence for two accounts, browser refresh replay, native rotation, session listing, logout and logout-all. Live Redis connectivity and browser automation remain pending. The local checks used Node.js 20.20.1. CI and the documented development environment target Node.js 24 LTS.

The local preview also passed a Chrome smoke test at 390px viewport width. It covered the home page, registration, sign-in, profile edits, session restoration after reload, and sign-out everywhere. A maintained browser suite in CI remains pending.
