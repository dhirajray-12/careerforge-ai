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

Registration normalizes email and hashes passwords. Login issues a short-lived signed access JWT and a random rotating refresh credential. Web stores access in memory and refresh in an HttpOnly, same-site, production Secure cookie. Mobile uses secure storage. Verify issuer, audience, expiry, session and owner. Reuse revokes the session family. Password reset and email verification use expiring single-use digests. OAuth uses state, PKCE and verified identity linking. Apply exact origins, CSRF checks on cookie operations, per-IP and per-account limits, JSON limits, file signature and decompression limits. Keep uploads outside static roots. Audit admin actions. Scope admin queries to operational metadata. Never log raw credentials or resume text.

## AI and retrieval

Inject providers exposing generateStructured, stream and embed with model capability declarations. Apply bounded deadlines, transient retries, quota reservations and usage reconciliation. Record model, prompt revision, usage and latency. Validate output with Zod before persistence. For matching, report required-skill coverage, keyword evidence and normalized cosine similarity separately, version the weights, and flag missing inputs. Resume scoring combines section rules with evidence-linked feedback. Each interview turn persists before transitioning to the next question. Use deterministic command IDs for retries.

Ingestion validates type and signature, stores a private file, extracts text with page offsets, splits by section with bounded overlap, embeds chunks and activates the revision only after all writes succeed. Query embeddings must use the indexed model and dimensions. Pre-filter Atlas search by owner, confirm active revision and document visibility, then pass bounded excerpts as untrusted data. Only allow citations to retrieved chunk IDs. Return insufficient-evidence responses when retrieval fails. Stream typed delta, citation, done and error events. Abort provider work on disconnect. Re-index in parallel on model change.

## Web and Flutter

Use Inter for forms and DM Serif Text for editorial headings, warm neutral surfaces, deep green actions, 4px spacing increments, 8px control corners and visible focus outlines. Use semantic labels, inline validation, reduced-motion support, system theme and single-column layouts on narrow screens. Tables collapse into labeled cards. Empty views explain the first available action. Chart values come from API aggregates.

Flutter uses Material 3 and GoRouter for protected routes. Riverpod exposes feature repositories over Dio and typed Freezed DTOs. Serialize refresh attempts, retry once, clear state on revocation, reconnect Socket.IO with fresh credentials. Select files through the platform picker. Paginate history, show recoverable offline states and refresh after reconnect. Configure API_BASE_URL, SOCKET_URL and APP_ENV per build. Android needs Flutter, Android SDK and a signing key for release. iOS requires macOS, Xcode and signing.

## Deployment and configuration

Ubuntu hosts Nginx on 80/443, redirects to TLS, serves frontend/dist with SPA fallback and keeps /api and /socket.io as independent proxy locations. Disable buffering for streams. PM2 runs separate API and worker processes under a dedicated user. Bind API, MongoDB and Redis privately. Under /var/www/careerforge-ai use releases/<sha>, current and shared/{.env,uploads,logs}. After CI, deploy a tested SHA, build, prepare compatible indexes, switch symlink, reload, probe readiness and roll back on failure. Back up files and database together, encrypt backups, rehearse restoration. Use host key verification, protected environments, UFW and Certbot renewal checks.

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
