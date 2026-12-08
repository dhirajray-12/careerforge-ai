# CareerForge AI

Build Skills. Ace Interviews. Accelerate Your Career.

CareerForge is a career workspace for job seekers. The foundation includes a private career profile, optional Google sign-in, email verification, password recovery, device sessions, and account export and deletion. The shared API supports browser and native token transport. Follow project status in [TASKS.md](TASKS.md) and the implementation plan in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

The workspace includes **Resume Studio**, **Job Match**, **Interview Lab**, and **Knowledge Lab**. Analyze a resume, compare it with a job description, practice a resumable interview, or ask questions over private documents with clickable citations.

**Career Desk** adds an application board and calendar, editable resume drafts with PDF and DOCX exports, communication drafts, and learning plans. Reminders appear in the Notifications tab. Verified accounts can opt in to reminder emails when Redis and mail delivery are configured. See the [Career Desk guide](docs/CAREER_DESK.md) for workflows and limits.

The [Flutter mobile app](docs/MOBILE_SETUP.md) uses the same account, resumes, interview history, Knowledge Lab conversations, applications, learning plans, drafts and reminders. It has its own native session and appearance settings.

## Local setup

Use Node.js 24 LTS, npm and local MongoDB and Redis. With Docker, run `docker compose up -d` to start both services on loopback.

For local development, omit `REDIS_URL` to run with MongoDB, inline extraction and on-demand in-app reminders. Configure Redis for BullMQ ingestion, scheduled reminder checks and shared auth limits. Production requires Redis.

Set `AI_OPENAI_API_KEY` and `AI_OPENAI_MODEL` in `backend/.env` to enable model-generated feedback. Optionally set `AI_OPENAI_EMBEDDING_MODEL` for semantic similarity. The default practice mode uses local rules, recognized keywords and guided questions. It leaves technical accuracy unscored. The provider key stays on the API server.

Knowledge Lab works locally with keyword retrieval and extractive answers. For Atlas Vector Search, configure the OpenAI embedding model, `KNOWLEDGE_VECTOR_INDEX`, and `KNOWLEDGE_VECTOR_DIMENSIONS`, then run `npm run knowledge:index -w backend` before uploading documents. See [Knowledge retrieval](docs/KNOWLEDGE.md) for setup, privacy and test coverage.

For email verification and password recovery, configure `SMTP_URL` and `SMTP_FROM`. In local development, set `DEV_MAIL_DIRECTORY=../.cache/mail` to write messages as private `.eml` files. Open the newest message from the outbox and follow its link. The preview outbox contains live account links and should stay private.

To enable Google sign-in, configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI`. Register the same callback with Google. The local callback is `http://localhost:5173/api/v1/auth/google/callback`. Configure `REDIS_URL` to share auth rate limits across API processes.

1. Run `npm ci`.
2. Create `backend/.env` from `backend/.env.example`. Generate each signing key independently with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Run `npm run dev:api` and `npm run dev:web` in separate terminals.
4. Open http://localhost:5173. Create an account or sign in to open the workspace overview, profile, and active sessions. Use http://127.0.0.1:5000/api/v1/health/ready to check the API.

Vite proxies API requests locally. Serve the web app and API on the same HTTPS origin in production. The API binds to loopback. Cookie transport uses an HttpOnly, same-site refresh cookie. A native client can send `X-CareerForge-Client: mobile` without an Origin header, store the returned refresh credential securely and submit it as `refreshToken` for refresh and logout. Clients must serialize refresh requests because replay revokes that session. See [Security](docs/SECURITY.md) for the proxy configuration requirement.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Set `TEST_MONGODB_URI` to a disposable MongoDB server to enable integration tests. The suite creates and drops a uniquely named database. Set `TEST_REDIS_URL` to verify that two API instances share the same auth rate limit. CI supplies both services.

Run `npm run format` to apply Prettier to the source or `npm run format:check` to check formatting.

## Linux deployment

The [Ubuntu runbook](linux/README.md) covers Nginx, PM2, TLS, immutable releases, rollback, and encrypted MongoDB backups. Review the [release gates](docs/LINUX_DEPLOYMENT.md) before putting a host into service.

[Product requirements](docs/PRODUCT_REQUIREMENTS.md) · [API design](docs/API.md) · [Foundation OpenAPI](docs/openapi.json) · [Changelog](CHANGELOG.md)
