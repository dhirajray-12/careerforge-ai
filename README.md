<div align="center">

# CareerForge AI

**A career workspace for job seekers on web and mobile.**

Compare your resume with a job description, turn missing skills into interview practice, and track applications from one account.

[![React + TypeScript](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)](frontend/)
[![Vite](https://img.shields.io/badge/Web-Vite-646CFF?logo=vite&logoColor=white)](frontend/)
[![Node.js 24](https://img.shields.io/badge/Node.js-24_LTS-339933?logo=nodedotjs&logoColor=white)](backend/)
[![Flutter](https://img.shields.io/badge/Mobile-Flutter-02569B?logo=flutter&logoColor=white)](mobile/)
[![MongoDB](https://img.shields.io/badge/Data-MongoDB-47A248?logo=mongodb&logoColor=white)](docs/DATABASE.md)
[![Redis + BullMQ](https://img.shields.io/badge/Queues-Redis_%2B_BullMQ-DC382D?logo=redis&logoColor=white)](docs/ARCHITECTURE.md)

[Features](#features) · [Watch the demos](#watch-the-demos) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Quick start](#quick-start) · [Documentation](#documentation)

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

## Watch the demos

Both clips show the running web app with a fictional candidate, a sample job and a short engineering handbook. The local Python service handles practice plans and passage ranking. These recordings use no hosted model or external vector database.

| Recording | What to look for |
| --- | --- |
| [Resume to practice plan · 21 seconds](docs/media/resume-to-practice.mp4?raw=1) | Upload a DOCX, run the analysis, compare it with a Full Stack Engineer role and create a practice plan. |
| [Handbook to cited answer · 15 seconds](docs/media/handbook-citations.mp4?raw=1) | Add a document, ask about production releases and open the exact passage behind the answer. |

## Screenshots

### Resume Studio

Start with the resume itself. The report scores the document and groups the feedback by category. This score is separate from the match for a specific job.

![Resume Studio showing a score of 68 and the analysis of the sample resume](docs/media/resume-live.webp)

### Job Match

The sample resume matches React, TypeScript, Node.js and PostgreSQL. It contains no evidence of Redis or Docker. Choose **Create practice plan** to get exercises for those gaps and a question to rehearse.

![A 78 out of 100 job match with exercises and a Redis interview question](docs/media/practice-live.webp)

### Knowledge Lab

Ask “What does a production release require?” and select the citation. The source panel shows the release policy so you can check the answer against the original text.

![Knowledge Lab showing the answer and the cited passage from Engineering handbook.txt](docs/media/source-live.webp)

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
    API -. optional .-> Lab[Python FastAPI and LangGraph]
    RAG -. optional ranking .-> Lab
```

| Directory                | Responsibility                                                         |
| ------------------------ | ---------------------------------------------------------------------- |
| [`frontend/`](frontend/) | React, TypeScript, and Vite web client                                 |
| [`backend/`](backend/)   | Express API, MongoDB models, BullMQ workers, and LangChain integration |
| [`ai/`](ai/) | Optional Python service for practice plans, ranking, model routing and evaluation |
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

### Reproduce the demos

Complete steps 1 and 2 above. Follow the [local AI setup](ai/README.md#start-locally-without-a-model) before starting the API and web app. Enable `CF_PLANS=1` and `CF_HYBRID=1` on the API and `VITE_CF_PLANS=1` on the web client. Keep `CF_AI_SECRET` on the server.

1. Sign in and upload a resume in **Resume Studio**. Choose **Analyze resume**.
2. In **Job Match**, select the resume, enter the role and job description, then choose **Compare with resume** and **Create practice plan**.
3. In **Knowledge Lab**, upload a text file containing “Every production release needs a passing test suite and approval from a second engineer.” Wait for **Ready**, ask the question above and open the citation.

See the [AI setup and verification guide](ai/README.md) for hybrid retrieval, model routing, practice plans, interview hints, evaluation and rollback. The standard quick start does not require Python.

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
| `npm audit` | Known npm dependency vulnerabilities |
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
