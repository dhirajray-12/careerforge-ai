# CareerForge AI engineering plan

The full product requirements, page inventory, technology choices and target repository tree are in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), sections 2–4 and 5–28. The first release serves job seekers who need to carry the same resume evidence through matching, interview preparation and application tracking. Recruiters are message recipients. Administrators manage service health and quotas.

```mermaid
flowchart LR
 Web[React SPA] --> Edge[Nginx HTTPS]
 Mobile[Flutter] --> Edge
 Edge --> API[Express /api/v1 and Socket.IO]
 API --> Mongo[(MongoDB)]
 API --> Redis[(Redis and BullMQ)]
 Redis --> Worker[PM2 worker]
 Worker --> Mongo
 Worker --> AI[OpenAI or Gemini]
 API --> AI
 Worker --> Files[Private file storage]
 Mongo --> Search[Atlas Vector Search]
```

## Repository boundaries

| Directory | Responsibility |
|---|---|
| frontend/src | pages and layouts compose feature forms, services call Axios, TanStack Query owns remote state, Redux holds UI preferences |
| backend/src/modules | auth, users, resumes, jobs, interviews, chatbot, applications, roadmaps, coding, notifications, subscriptions, analytics and admin own their routes, services and models |
| backend/src/ai | providers, versioned prompts, output schemas, embeddings, retrieval and evaluation |
| backend/src/queues, workers, sockets | queue submission, asynchronous consumers and authenticated user rooms |
| packages/shared-types, shared-validation | public DTOs and portable request schemas |
| mobile/lib | features, repositories, providers, routes, services, core and theme |
| linux | nginx, pm2, scripts, systemd, logrotate and operational instructions |
| docs, .github/workflows | architecture, API and runbooks, CI and approved releases |

## Data model

ObjectId keys, createdAt and updatedAt apply to persistent entities. Private records carry indexed ownerId. Use (ownerId, createdAt, _id) for stable history pagination. Validate enums and bounded strings at ingress. Derive owner and role on the server. On deletion revoke sessions immediately, tombstone the owner, then retry cascades through files, chunks, conversations and dependent records. Access queries always exclude tombstones.

| Collections | Principal fields and constraints |
|---|---|
| users, roles | unique normalized email, password digest, display name, role enum default user, verifiedAt nullable, profile and preferences. Role definitions contain bounded permissions |
| sessions, refresh credentials | user ID, device, current digest, expiry, revokedAt. Unique credential digest, TTL on expiry. Single-use rotation with atomic comparison |
| resumes, resumeVersions, resumeAnalyses | owner, label, file key, immutable version number, parsed sections, score components 0–100, rationale, prompt version. Unique (resumeId, version) |
| jobDescriptions, jobMatches, applications | required and preferred skills, source version, evidence per match, company, role, state default saved, dates and history. Index (ownerId,status,followUpDate) |
| interviews, questions, answers, reports | role, mode, difficulty, state, question ordinal, response text, rubric scores, evidence. Unique (interviewId,ordinal) and report per completed session |
| documents, chunks with embeddings | file key, revision, ingestion state, content hash, ordinal, page, text, vector and embedding model. Unique (documentId,revision,ordinal). Atlas vector filter on ownerId and revision |
| conversations, messages | title, conversationId, role, content, citations, generation state, feedback. Index (ownerId,conversationId,createdAt) |
| skillAssessments, roadmaps, learningProgress | evidence source, target role, prerequisites, milestone dates, completion. Unique (ownerId,roadmapId,topicId) |
| codingProblems, submissions | catalog slug unique, difficulty, language, code, rubric and status. User owns submissions |
| communications, notifications | type, editable draft, favorite, related record, dueAt, readAt. Unique delivery key |
| plans, subscriptions, payments | plan code unique, limits, owner, provider IDs, period, signed-event ID unique |
| aiUsage, evaluations, auditLogs, feedback | request ID, model, token counts, rate snapshot, latency, prompt version, rubric result, actor and action. Expire operational traces after 30 days by design, review financial retention before billing |

```mermaid
erDiagram
 USER ||--o{ SESSION : opens
 USER ||--o{ RESUME : owns
 RESUME ||--|{ VERSION : has
 VERSION ||--o{ ANALYSIS : receives
 VERSION ||--o{ MATCH : supports
 JOB ||--o{ MATCH : compares
 USER ||--o{ APPLICATION : tracks
 USER ||--o{ INTERVIEW : practices
 INTERVIEW ||--o{ ANSWER : records
 USER ||--o{ DOCUMENT : uploads
 DOCUMENT ||--o{ CHUNK : contains
 USER ||--o{ CONVERSATION : starts
 CONVERSATION ||--o{ MESSAGE : contains
```

## Identity and trust

The foundation uses the same Mongoose accounts and sessions for local-password and Google sign-in. OAuth feeds the existing browser refresh flow. Account changes and recovery compare or advance a credential version. User-facing profile, onboarding, session and settings routes share an authenticated layout, with role checks enforced in Express. Configured Redis provides a shared store for auth throttling. Planned data and process components in the diagrams are introduced in later phases.

Registration normalizes email and hashes passwords. Login issues a short-lived signed access JWT and a random rotating refresh credential. Web stores access in memory and refresh in an HttpOnly, same-site, production Secure cookie. Mobile uses secure storage. Verify issuer, audience, expiry, session and owner. Reuse revokes the session family. Password reset and email verification use expiring single-use digests. OAuth uses state, PKCE and verified identity linking. Apply exact origins, CSRF checks on cookie operations, per-IP and per-account limits, JSON limits, file signature and decompression limits. Keep uploads outside static roots. Audit admin actions. Scope admin queries to operational metadata. Never log raw credentials or resume text.

## AI and retrieval

Phase 3 adds the `backend/src/modules/career` module. Each resume upload creates an immutable version. MongoDB briefly stores the raw file. The BullMQ job carries only the version ID and deletes the binary after extraction. Local development can extract inline. Reports, match evidence and interview history use owner-scoped records. Interview answers advance through a conditional update on the current position. The shared React and native API contracts are published in OpenAPI.

The LangChain adapter validates structured output, bounds time and output, and records call reservations and reported chat tokens. Job matching combines observed skill evidence with lexical or configured semantic similarity. Practice mode runs entirely locally. The Phase 3 embedding call compares two texts for a single job match.

Phase 4 introduces a private library with revisioned chunks. BullMQ gets the document ID and revision. Retrieval limits candidates to owned, ready documents before ranking. Atlas queries pre-filter by owner, document IDs and embedding model key. Before answering, the API compares returned chunk revisions with MongoDB's active revision. A short-lived MongoDB lease serializes chat turns, and request identifiers make completed requests replayable. SSE streams status and validated answer text. Private documents and complete conversation turns are available through the same backend used by web and future Flutter clients.

Inject providers exposing generateStructured, stream and embed with model capability declarations. Apply bounded deadlines, transient retries, quota reservations and usage reconciliation. Record model, prompt revision, usage and latency. Validate output with Zod before persistence. For matching, report required-skill coverage, keyword evidence and normalized cosine similarity separately, version the weights, and flag missing inputs. Resume scoring combines section rules with evidence-linked feedback. Each interview turn persists before transitioning to the next question. Use deterministic command IDs for retries.

Ingestion validates type and signature, stores a private file, extracts text with page offsets, splits by section with bounded overlap, embeds chunks and activates the revision only after all writes succeed. Query embeddings must use the indexed model and dimensions. Pre-filter Atlas search by owner, confirm active revision and document visibility, then pass bounded excerpts as untrusted data. Only allow citations to retrieved chunk IDs. Return insufficient-evidence responses when retrieval fails. Stream typed delta, citation, done and error events. Abort provider work on disconnect. Re-index in parallel on model change.

## Web and Flutter

Phase 5 adds a planner module to the shared API. Application mutations compare a revision and append status history atomically. Resume drafts store bounded, restorable revisions and render server-side PDF and DOCX exports from the saved content. Communications use provider-assisted drafts or local templates and leave sending to the user. Skill gaps use self-reported profile evidence. Roadmaps store editable progress on dated milestones.

Reminders use stable keys derived from the source record and UTC date. BullMQ scans due entries every five minutes when Redis is configured. The local preview collects due reminders when the notification list is opened. Verified users may separately opt in to email. Delivery claims prevent simultaneous sends, and known delivery failures can be retried. An ambiguous interrupted delivery remains claimed. The browser polls in-app notifications every 30 seconds while their page is active.

Use Inter for forms and DM Serif Text for editorial headings, warm neutral surfaces, deep green actions, 4px spacing increments, 8px control corners and visible focus outlines. Use semantic labels, inline validation, reduced-motion support, system theme and single-column layouts on narrow screens. Tables collapse into labeled cards. Empty views explain the first available action. Chart values come from API aggregates.

Flutter uses Material 3, GoRouter for protected routes, and Riverpod for the app session and settings. Its Dio client keeps the access token in memory and rotates the refresh token in platform secure storage. It serializes refresh requests, retries a protected request once, and returns to sign-in after revocation. File selection uses the native picker. Application history uses the API's numbered pages. Live chat reads the same SSE stream as React. Active upload and reminder screens poll the API and refresh when the app returns to the foreground. Set `API_BASE_URL` and `APP_ENV` per build. Android uses the Android SDK and a release signing key. iOS requires macOS, Xcode and signing. See the [Flutter setup guide](MOBILE_SETUP.md).

## Deployment and configuration

Ubuntu hosts Nginx with TLS, Vite SPA fallback, distinct API and WebSocket proxy locations, and buffering disabled for chat streams. The application currently streams chat over SSE. PM2 runs distinct API and BullMQ worker roles from the same Express backend build under the application account. A release-scoped Redis heartbeat makes readiness depend on its own worker. Local development keeps the combined role.

The deployment scripts build a Git revision under `/var/www/careerforge-ai/releases/`, switch `current` atomically, and restore the prior release on a failed health check. Shared state includes the environment file, logs, PM2 state, and content-hashed frontend assets. MongoDB owns application records and private uploaded data. The backup script encrypts MongoDB archives, and the restore script rehearses in a freshly named namespace. See the [Linux runbook](../linux/README.md).

Environment contract and secret ownership are specified in section 31 of the requirements. Web exposes only public URLs and display name. Foundation starts with database, Redis, origin and port. Require provider credentials only when enabling their modules. Production secrets and signing keys belong outside releases.

## Verification and release gates

| Phase / estimated engineer-weeks | Exit evidence |
|---|---|
| 1 Planning / 1–2 | All twenty planning outputs located and reviewed against brief |
| 2 Foundation / 3–5 | Live and ready probes distinguish storage failure, two users can register and manage profiles, rotated credentials reject replay, cookie and mobile flows tested |
| 3 Core AI / 4–7 | Upload real PDF/DOCX, inspect evidence and ATS estimate, match a supplied job, finish and resume a persisted interview and receive scored report |
| 4 RAG / 3–5 | Upload two users’ documents, verify source citations, isolation, update and deletion. Measure quality on synthetic fixtures |
| 5 Career management / 4–7 | Persist tracker changes, drafts and milestones, deliver reminders once, dashboard agrees with stored activity |
| 6 Flutter / 4–6 | Same account and records on web and phone, refresh and reconnect tests, Android builds and iOS source |
| 7 Release / 3–5 | Lint, typechecks, unit and integration tests, builds, Playwright and Flutter journeys, HTTPS deployment and restore rehearsal |
| 8 Optional / 3–8 | Separately approve payments, sandboxed execution, voice and advanced analytics |

Estimates assume one experienced full-time engineer, one deployment region and text interviews. Phases 1–7 total 22–37 engineer-weeks. Supertest exercises real MongoDB and Redis in isolated test databases. Mock AI only in automated suites. Record schema validity, citation precision, unsupported claims, token cost and latency by prompt revision. Verify tenant isolation, malformed uploads, retry idempotency, provider outages, screen-reader labels and keyboard flows. MVP release requires every criterion in section 37, including actual HTTPS and device checks.

## Monthly budget and dependencies

Illustrative pilot of 1,000 AI turns at 3,000 input and 600 output tokens each. At assumed rates of $0.75/M input and $4.50/M output the estimate is $4.95. Another 1M embedding tokens at $0.02/M adds $0.02. Billable reasoning, retries and longer chat histories change the total. Configure rates per model and verify at activation. [Model pricing](https://platform.openai.com/pricing/) · [Embedding pricing](https://developers.openai.com/api/docs/models/text-embedding-3-small)

A 2 GiB VM at $12 plus Atlas Flex at $8–30 gives $20–42 per month before AI. Budget another $5–15 for backups, email and storage, giving an illustrative $30–62 monthly total including the example AI workload, before tax and domain fees. A load test must establish worker concurrency for this VM. [Droplet pricing](https://www.digitalocean.com/pricing/droplets) · [Atlas Flex](https://www.mongodb.com/docs/atlas/billing/atlas-flex-costs/)

External dependencies include Atlas vector index provisioning, provider quotas, SMTP, OAuth redirect registration, release signing, DNS and a Linux host. Record parser failures for scanned documents, limit extracted text and allow re-upload. Measure bias and unsupported claims on synthetic resumes. Expose component score explanations and explicitly label ATS estimates. Keep code execution and paid billing behind separate release gates.
