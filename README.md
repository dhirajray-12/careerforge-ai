<div align="center">

# CareerForge AI

**A career workspace for job seekers on web and mobile.**

Analyze a resume, practice an interview, and track applications from the same account.

[![React + TypeScript](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)](frontend/)
[![Vite](https://img.shields.io/badge/Web-Vite-646CFF?logo=vite&logoColor=white)](frontend/)
[![Node.js 24](https://img.shields.io/badge/Node.js-24_LTS-339933?logo=nodedotjs&logoColor=white)](backend/)
[![Flutter](https://img.shields.io/badge/Mobile-Flutter-02569B?logo=flutter&logoColor=white)](mobile/)
[![MongoDB](https://img.shields.io/badge/Data-MongoDB-47A248?logo=mongodb&logoColor=white)](docs/DATABASE.md)
[![Redis + BullMQ](https://img.shields.io/badge/Queues-Redis_%2B_BullMQ-DC382D?logo=redis&logoColor=white)](docs/ARCHITECTURE.md)

[Features](#features) · [Video](#video-walkthrough) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Quick start](#quick-start) · [Documentation](#documentation)

</div>

---

## Overview

CareerForge AI helps you prepare for roles and manage your search. The React web app and the Flutter mobile app use the same Express API and share your account and career records.

## Features

| Workspace                | What you can do                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| **Resume Studio**        | Upload PDF or DOCX resumes, compare versions, and export an ATS-style analysis.                                  |
| **Job Match**            | Compare resume evidence against a job description and review the skills the resume doesn’t show.                 |
| **Interview Lab**        | Practice role-specific questions, resume a session, and review feedback.                                         |
| **Knowledge Lab**        | Ask questions about private documents and follow citations to the passages used in a response.                   |
| **Career Desk**          | Track applications, draft resumes and outreach, build learning plans, and review reminders.                      |
| **Account and security** | Manage your profile and device sessions, verify email, recover your password, and export or delete your account. |

## Screenshots

### Video walkthrough

[![Play the CareerForge AI walkthrough](docs/media/walkthrough-poster.webp)](docs/media/careerforge-walkthrough.mp4)

[Watch or download the walkthrough (MP4)](docs/media/careerforge-walkthrough.mp4). The video covers resume analysis, job matching, interview feedback, application tracking, the recorded Knowledge Lab stream, and the Flutter design preview.

### Web homepage

![CareerForge AI homepage with a registration button and links to sign in](docs/media/web-home.webp)

### Career Desk

![Career Desk application board showing sample roles in Saved, Applied, Assessment, and Interview scheduled](docs/media/career-desk.webp)

### Live Knowledge Lab demo

Ask a question about an uploaded document, watch the answer arrive over Server-Sent Events, then open its citation to read the source passage. The capture uses a sample document and slows the real stream so each update is visible.

![Knowledge Lab streams an answer about onboarding and opens the cited passage](docs/media/knowledge-stream.gif)

[View the final answer and cited passage as a still image](docs/media/knowledge-lab.webp)

<details>
<summary>More web screens</summary>

#### Resume Studio

![Resume analysis with an estimated ATS score, scoring criteria, and recognized skills](docs/media/resume-studio.webp)

#### Job Match

![Job comparison showing matching resume evidence, skill gaps, and practice questions](docs/media/job-match.webp)

#### Interview Lab

![Completed practice interview with a score, feedback, and example approaches](docs/media/interview-lab.webp)

</details>

<details>
<summary>Flutter mobile preview</summary>

Static mockups based on the Flutter code, showing sign-in, the home dashboard, and the application tracker.

![Flutter design preview for the sign-in, dashboard, and application tracker screens](docs/media/flutter-preview.webp)

</details>

## Architecture

```mermaid
flowchart LR
    Web[React web app] --> API[Express API]
    Mobile[Flutter mobile app] --> API
    API --> Mongo[(MongoDB)]
    API --> Redis[(Redis and BullMQ)]
    Redis --> Worker[Background worker]
    Worker --> Mongo
    API --> RAG[LangChain and document retrieval]
    RAG --> Mongo
```

| Directory                | Responsibility                                                         |
| ------------------------ | ---------------------------------------------------------------------- |
| [`frontend/`](frontend/) | React, TypeScript, and Vite web client                                 |
| [`backend/`](backend/)   | Express API, MongoDB models, BullMQ workers, and LangChain integration |
| [`mobile/`](mobile/)     | Flutter and Dart app with Android and iOS runners                      |
| [`packages/`](packages/) | Shared TypeScript contracts and request validation                     |
| [`linux/`](linux/)       | Nginx, PM2, release scripts, and encrypted backup tooling              |
| [`docs/`](docs/)         | Architecture, API contracts, product requirements, and runbooks        |

## Quick start

Use Node.js 24 LTS, npm, and MongoDB. Docker Compose can start MongoDB and Redis on loopback.

```bash
git clone https://github.com/dhirajray-12/careerforge-ai.git
cd careerforge-ai
docker compose up -d
npm ci
```

1. Copy `backend/.env.example` to `backend/.env`. Set the MongoDB and Redis connection strings for your local services.
2. Run the following command twice. Use a different value for each JWT signing secret in `backend/.env`.

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Run `npm run dev:api` and `npm run dev:web` in separate terminals.
4. Open [the web app](http://localhost:5173). Use [the readiness endpoint](http://127.0.0.1:5000/api/v1/health/ready) to check the API.

### Configuration

| Capability              | Setup                                                                                                                                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Background jobs**     | Set `REDIS_URL` for queued ingestion, scheduled reminders, and shared auth rate limits. Local development can run with MongoDB alone and process uploads inline. Production requires Redis.                                                           |
| **AI feedback**         | Set `AI_OPENAI_API_KEY` and `AI_OPENAI_MODEL` on the API. Without them, practice mode uses local rules and guided questions.                                                                                                                          |
| **Knowledge retrieval** | Keyword retrieval and extractive answers work locally. The [Knowledge Lab guide](docs/KNOWLEDGE.md) covers embeddings, Atlas Vector Search, and index setup.                                                                                          |
| **Email**               | Configure `SMTP_URL` and `SMTP_FROM`, or set `DEV_MAIL_DIRECTORY=../.cache/mail` locally. Keep the development outbox private because it contains live account links.                                                                                 |
| **Google sign-in**      | Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI`. Use `http://localhost:5173/api/v1/auth/google/callback` as the registered local web callback. See the [mobile setup guide](docs/MOBILE_SETUP.md) for native configuration. |

## Testing and deployment

| Command                | What it checks                |
| ---------------------- | ----------------------------- |
| `npm run format:check` | Source formatting             |
| `npm run lint`         | Lint rules                    |
| `npm run typecheck`    | TypeScript contracts          |
| `npm test`             | Unit and integration tests    |
| `npm run build`        | Production web and API builds |

Set `TEST_MONGODB_URI` and `TEST_REDIS_URL` to disposable services to run the integration tests locally. GitHub Actions provides both services for CI. Follow the [mobile setup guide](docs/MOBILE_SETUP.md) for Flutter verification and the [Ubuntu runbook](linux/README.md) for same-origin HTTPS deployment with Nginx and PM2.

## Documentation

- [Project status and remaining release gates](TASKS.md)
- [Architecture](docs/ARCHITECTURE.md) and [database design](docs/DATABASE.md)
- [API reference](docs/API.md) and [OpenAPI contract](docs/openapi.json)
- [Career Desk guide](docs/CAREER_DESK.md) and [Knowledge Lab guide](docs/KNOWLEDGE.md)
- [Security](docs/SECURITY.md), [testing](docs/TESTING.md), and [changelog](CHANGELOG.md)

## Maintainer

[**dhirajray-12**](https://github.com/dhirajray-12)

### Optional AI service

See the [AI setup and verification guide](ai/README.md) for hybrid retrieval, model routing, practice plans, interview hints, evaluation and rollback. The standard quick start does not require Python.
