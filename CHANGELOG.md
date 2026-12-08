# Changelog

## Unreleased

- Added Ubuntu release tooling for Nginx and PM2, separate HTTP and BullMQ process roles, health checks, rollback, and encrypted MongoDB backup and restore rehearsal.
- Added the Flutter mobile workspace with shared career records, native session restoration, Google sign-in configuration, resume upload and analysis, job matching, interview practice, cited chat, applications, learning, outreach and reminders.
- Fixed browser sessions being revoked when two workspace tabs refresh at the same time. Tabs coordinate rotation of the shared session cookie.
- Added Career Desk with an application board, list, calendar, status history, guarded CSV exports and Recharts analytics.
- Added private resume drafts with autosave, section ordering, saved revisions, live previews and PDF and DOCX export.
- Added editable outreach drafts, skill-gap comparisons, learning plans and opt-in reminder emails.

- Added Knowledge Lab with private PDF, DOCX, TXT and Markdown ingestion, optional resume imports, document revisions and cited answers.
- Added Atlas Vector Search configuration, BullMQ knowledge indexing, streamed chat responses, conversation history and ratings.

- Added Resume Studio with private PDF/DOCX uploads, version comparisons, ATS estimates and PDF reports.
- Added evidence-based Job Match, optional semantic similarity, resumable mock interviews and workspace activity.
- Added a LangChain OpenAI adapter with validated outputs and daily usage tracking, plus BullMQ extraction when Redis is configured.

- Redesigned the homepage, account screens and responsive workspace with an editorial photo, sidebar navigation and profile and security cards.

- Added Google sign-in, career preferences, private profile photos, per-session sign-out, password changes, account export and account deletion.
- Added role-gated account statistics, Redis-backed auth limits, shared API types and React Testing Library coverage.

- Added email verification and password recovery. Password resets revoke existing sessions.

- Added a public home page and separate workspace overview, profile, and session pages.

- Refined the responsive sign-in and profile screens.
- Added Prettier commands and a CI formatting check.
- Enabled an accounts-only local preview with MongoDB when Redis is unavailable.

## 0.1.0 · Foundation in development

- Added product requirements, architecture, roadmap and API planning.
- Initialized npm workspaces and added a React account workspace with a shared Express API.
- Added persistent users and revocable sessions, browser and native token transport, validation and health probes.
- Added automated security and account lifecycle checks, a development Compose file and CI.
