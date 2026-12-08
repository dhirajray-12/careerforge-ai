# MASTER DEVELOPMENT PROMPT — CAREERFORGE AI

## 1. Role and responsibilities

Act as a Senior Software Engineer, Full Stack Developer, MERN Stack Developer, Flutter Developer, AI Engineer, Solution Architect, Database Architect, UI/UX Designer, DevOps Engineer, QA Engineer, and Cybersecurity Engineer with 15+ years of professional experience.

Design and develop a complete, scalable, secure, maintainable, production-ready AI-powered SaaS platform named **CareerForge AI**.

**Tagline:** Build Skills. Ace Interviews. Accelerate Your Career.

The application must solve real-world problems for students, freshers, experienced professionals, software developers, and job seekers.

The project should demonstrate advanced software engineering skills, generative AI integration, full-stack development, mobile application development, system design, database management, API security, automated testing, and Linux production deployment.

The final project must be suitable for showcasing on GitHub, LinkedIn, a personal portfolio, and software engineering interviews.

Do not create a basic chatbot, static prototype, or demonstration with hardcoded data. Build a genuinely functional application with real backend services, database persistence, and AI integrations.

---

## 2. Mandatory technology stack

### Web frontend

- React.js
- TypeScript
- Vite
- Tailwind CSS
- Shadcn UI
- Redux Toolkit
- TanStack Query
- React Router DOM
- Axios
- React Hook Form
- Zod
- Recharts
- Framer Motion
- Lucide React icons
- Monaco Editor
- Socket.IO Client

Use React.js with TypeScript and Vite to build a responsive Single Page Application.

Do not use Next.js.

Use Redux Toolkit for global client-side state and TanStack Query for server-state management. Avoid duplicating server data unnecessarily.

### Backend

- Node.js LTS
- Express.js
- TypeScript
- MongoDB
- Mongoose ODM
- Redis
- BullMQ
- Socket.IO
- RESTful APIs
- JWT authentication
- Google OAuth
- Argon2 or bcrypt
- Zod validation
- Swagger/OpenAPI
- Pino or Winston
- Nodemailer
- Multer
- Helmet
- Express Rate Limit

Use a modular monolithic architecture with well-defined feature boundaries.

### AI engineering

- OpenAI API
- Google Gemini API
- LangChain.js
- Retrieval-Augmented Generation (RAG)
- Vector embeddings
- MongoDB Atlas Vector Search
- Semantic similarity search
- Structured AI outputs
- Prompt engineering
- Prompt versioning
- AI evaluation
- Streaming AI responses
- Optional Ollama integration

Create a provider-independent AI architecture so AI providers and models can be changed through environment configuration.

All AI processing must be implemented in the Node.js backend.

Do not introduce a separate Python, FastAPI, Django, Spring Boot, Firebase, or other application backend.

### Mobile application

- Flutter
- Dart
- Material Design 3
- Riverpod
- Dio
- GoRouter
- Flutter Secure Storage
- Freezed
- JSON serialization
- WebSocket integration
- File picker
- Local notifications

The Flutter application must consume the same Node.js REST APIs and WebSocket services used by the React web application.

Do not create a separate mobile backend.

### DevOps and deployment

- Ubuntu Linux
- Nginx
- PM2
- GitHub Actions
- Let's Encrypt
- Certbot
- UFW Firewall
- Bash shell scripts
- Git
- Docker and Docker Compose as optional alternatives

Use Nginx and PM2 as the primary production deployment approach.

### Testing

- Jest or Vitest
- Supertest
- React Testing Library
- Playwright
- Flutter unit tests
- Flutter widget tests
- Flutter integration tests
- k6 for optional API load testing

Select stable, compatible dependency versions and commit dependency lockfiles.

---

## 3. System architecture

Implement the following architecture:

    React.js + TypeScript Web Application
                     |
                     |
    Flutter Mobile Application
                     |
                 HTTPS/WSS
                     |
              Nginx Reverse Proxy
                     |
          Shared Node.js + Express API
                     |
        --------------------------------
        |          |         |         |
      MongoDB    Redis     BullMQ    AI Service
                                      |
                           -----------------------
                           |          |          |
                         OpenAI     Gemini     Ollama
                                      |
                             RAG + Vector Search

Architecture requirements:

- One centralized Node.js backend.
- Shared APIs for web and mobile.
- All business logic resides in the backend.
- All AI API keys remain on the backend.
- React frontend communicates through REST APIs.
- Flutter communicates through the same REST APIs.
- Socket.IO supports real-time notifications and updates.
- Redis handles caching, rate limiting, and background job coordination.
- BullMQ handles asynchronous AI processing and scheduled tasks.
- MongoDB stores application data.
- MongoDB Atlas Vector Search supports semantic retrieval.
- Nginx serves the compiled React frontend.
- Nginx proxies API and WebSocket requests.
- PM2 manages the Node.js API and background workers.
- External AI providers are accessed securely through the backend.

Avoid unnecessary microservices. Design the modular monolith so individual modules can be extracted later if justified.

---

## 4. Mandatory project folder structure

Create a professional monorepo with the following structure:

    careerforge-ai/
    |
    |-- frontend/
    |   |-- public/
    |   |-- src/
    |   |   |-- assets/
    |   |   |-- components/
    |   |   |-- features/
    |   |   |-- layouts/
    |   |   |-- pages/
    |   |   |-- hooks/
    |   |   |-- services/
    |   |   |-- store/
    |   |   |-- routes/
    |   |   |-- types/
    |   |   |-- schemas/
    |   |   |-- utils/
    |   |   |-- constants/
    |   |   |-- config/
    |   |   |-- App.tsx
    |   |   |-- main.tsx
    |   |-- tests/
    |   |-- .env.example
    |   |-- package.json
    |   |-- tsconfig.json
    |   |-- vite.config.ts
    |
    |-- backend/
    |   |-- src/
    |   |   |-- config/
    |   |   |-- modules/
    |   |   |   |-- auth/
    |   |   |   |-- users/
    |   |   |   |-- resumes/
    |   |   |   |-- jobs/
    |   |   |   |-- interviews/
    |   |   |   |-- chatbot/
    |   |   |   |-- applications/
    |   |   |   |-- roadmaps/
    |   |   |   |-- coding/
    |   |   |   |-- notifications/
    |   |   |   |-- subscriptions/
    |   |   |   |-- analytics/
    |   |   |   |-- admin/
    |   |   |-- ai/
    |   |   |   |-- providers/
    |   |   |   |-- prompts/
    |   |   |   |-- embeddings/
    |   |   |   |-- rag/
    |   |   |   |-- evaluators/
    |   |   |   |-- schemas/
    |   |   |   |-- tools/
    |   |   |-- middleware/
    |   |   |-- queues/
    |   |   |-- workers/
    |   |   |-- sockets/
    |   |   |-- validators/
    |   |   |-- utils/
    |   |   |-- types/
    |   |   |-- constants/
    |   |   |-- app.ts
    |   |   |-- server.ts
    |   |-- tests/
    |   |-- scripts/
    |   |-- .env.example
    |   |-- package.json
    |   |-- tsconfig.json
    |
    |-- mobile/
    |   |-- android/
    |   |-- ios/
    |   |-- assets/
    |   |-- lib/
    |   |   |-- core/
    |   |   |-- config/
    |   |   |-- features/
    |   |   |-- models/
    |   |   |-- services/
    |   |   |-- providers/
    |   |   |-- routes/
    |   |   |-- widgets/
    |   |   |-- theme/
    |   |   |-- utils/
    |   |   |-- main.dart
    |   |-- test/
    |   |-- integration_test/
    |   |-- pubspec.yaml
    |
    |-- linux/
    |   |-- nginx/
    |   |   |-- careerforge.conf
    |   |-- pm2/
    |   |   |-- ecosystem.config.cjs
    |   |-- scripts/
    |   |   |-- setup.sh
    |   |   |-- install-dependencies.sh
    |   |   |-- configure-nginx.sh
    |   |   |-- configure-ssl.sh
    |   |   |-- deploy.sh
    |   |   |-- update.sh
    |   |   |-- backup.sh
    |   |   |-- restore.sh
    |   |   |-- rollback.sh
    |   |   |-- health-check.sh
    |   |-- systemd/
    |   |-- logrotate/
    |   |-- README.md
    |
    |-- packages/
    |   |-- shared-types/
    |   |-- shared-validation/
    |
    |-- docs/
    |   |-- API.md
    |   |-- DATABASE.md
    |   |-- ARCHITECTURE.md
    |   |-- AI_ARCHITECTURE.md
    |   |-- AI_EVALUATION.md
    |   |-- SECURITY.md
    |   |-- LINUX_DEPLOYMENT.md
    |   |-- MOBILE_SETUP.md
    |   |-- TESTING.md
    |   |-- INTERVIEW_GUIDE.md
    |
    |-- .github/
    |   |-- workflows/
    |       |-- ci.yml
    |       |-- deploy.yml
    |
    |-- .gitignore
    |-- .editorconfig
    |-- .env.example
    |-- docker-compose.yml
    |-- package.json
    |-- README.md
    |-- TASKS.md
    |-- CHANGELOG.md
    |-- LICENSE

Each backend feature module should contain its own routes, controllers, services, repositories, models, validators, and types where appropriate.

Maintain consistent naming conventions throughout the repository.

---

## 5. Authentication and user management

Implement a complete authentication and authorization system.

Features:

- User registration.
- Email and password login.
- Google OAuth login.
- Email verification.
- Forgot password.
- Reset password.
- JWT access tokens.
- Refresh tokens.
- Refresh token rotation.
- Session management.
- Device management.
- Logout.
- Logout from all devices.
- User profile management.
- Change password.
- Profile photo upload.
- User onboarding.
- Account deletion.
- Personal data export.
- User preferences.
- Role-based access control.

User roles:

- User.
- Administrator.
- Super administrator, if necessary.

User profile information:

- Full name.
- Email.
- Profile picture.
- Current job role.
- Desired job role.
- Experience level.
- Technical skills.
- Education.
- Work experience.
- Projects.
- Career preferences.
- Preferred programming languages.
- Location preferences.

Use secure HttpOnly cookies for browser refresh tokens and secure storage for mobile refresh tokens.

Implement token revocation, expiration, rotation, and reuse detection.

---

## 6. AI resume analyzer

Allow users to upload PDF and DOCX resumes.

Implement:

- Secure file upload.
- File validation.
- PDF text extraction.
- DOCX text extraction.
- Resume parsing.
- Contact information extraction.
- Skills extraction.
- Education extraction.
- Experience extraction.
- Project extraction.
- Certification extraction.
- Resume section detection.
- Estimated ATS compatibility score.
- Resume quality score.
- Technical skill evaluation.
- Grammar and spelling feedback.
- Missing keyword detection.
- Weak action verb detection.
- Repetitive content detection.
- Formatting recommendations.
- Resume improvement suggestions.
- AI-generated professional summaries.
- Resume analysis history.
- Comparison between resume versions.
- Downloadable PDF analysis reports.

Display detailed scoring breakdowns for:

- Formatting.
- Content quality.
- Technical skills.
- Experience relevance.
- Keywords.
- Readability.
- Achievements.
- Completeness.

Use deterministic rules combined with AI analysis.

All scores must range from 0 to 100 and include explanations.

Clearly disclose that ATS compatibility scores are estimates and do not represent guaranteed results from employer ATS systems.

Never fabricate user qualifications, achievements, skills, or experience.

---

## 7. AI job description matching

Allow users to paste a job description and select an existing resume.

Implement:

- Job description parsing.
- Required skill extraction.
- Preferred skill extraction.
- Experience requirement extraction.
- Education requirement extraction.
- Responsibility extraction.
- Resume-to-job comparison.
- Semantic similarity.
- Keyword matching.
- Skill gap identification.
- Overall job compatibility score.
- Matched skills.
- Missing skills.
- Relevant experience.
- Resume tailoring recommendations.
- Personalized interview questions.
- Learning recommendations.
- Job match history.

Provide an explainable scoring system rather than relying exclusively on arbitrary LLM-generated scores.

Show users why a skill or requirement matched or did not match.

---

## 8. AI mock interview system

Build an intelligent, interactive interview simulator.

Interview categories:

- HR interview.
- Technical interview.
- Behavioral interview.
- Coding interview.
- System design interview.
- Software Engineer.
- Frontend Developer.
- Backend Developer.
- Full Stack Developer.
- MERN Stack Developer.
- Java Developer.
- Flutter Developer.
- DevOps Engineer.
- AI Application Developer.

Experience levels:

- Fresher.
- 0–1 years.
- 1–2 years.
- 2–5 years.
- 5+ years.

Interview modes:

- Resume-based interview.
- Job description-based interview.
- Skill-based interview.
- Role-based interview.
- Random interview.
- Text interview.
- Optional voice interview.

Features:

- AI-generated interview questions.
- One question at a time.
- Dynamic follow-up questions.
- Adaptive difficulty.
- Interview timer.
- Question navigation.
- Answer submission.
- Technical accuracy evaluation.
- Communication evaluation.
- Problem-solving evaluation.
- Answer completeness evaluation.
- Ideal answer suggestions.
- Coding examples.
- Strength and weakness analysis.
- Interview performance score.
- Detailed interview reports.
- Interview history.
- Progress comparison.

Implement interview sessions with persistent state.

Users should be able to resume interrupted interviews where appropriate.

Use clear evaluation rubrics and validate structured AI responses before storing results.

---

## 9. AI resume builder

Create a professional resume-building application.

Features:

- Multiple ATS-friendly resume templates.
- Professional resume templates.
- Real-time preview.
- Editable personal information.
- Experience section.
- Education section.
- Skills section.
- Projects section.
- Certifications section.
- Achievements section.
- Custom sections.
- Drag-and-drop section ordering.
- AI professional summary generation.
- AI bullet-point improvement.
- AI project description generation.
- Job-specific resume customization.
- Resume version management.
- Automatic draft saving.
- PDF export.
- DOCX export.
- Resume duplication.
- Resume deletion.

Never generate false employment history or achievements.

Make all generated content editable before export.

---

## 10. AI communication generator

Generate professional communication for job seekers.

Support:

- Cover letters.
- Job application emails.
- LinkedIn recruiter messages.
- LinkedIn connection requests.
- Employee referral requests.
- HR WhatsApp messages.
- Interview follow-up emails.
- Thank-you emails.
- Salary negotiation emails.
- Job offer acceptance emails.
- Job offer rejection emails.
- Professional introductions.

Tone options:

- Professional.
- Formal.
- Friendly.
- Concise.
- Confident.

Allow users to provide:

- Company name.
- Recruiter name.
- Job title.
- Job description.
- Resume.
- Additional instructions.

Features:

- AI generation.
- Regeneration.
- Tone adjustment.
- Editing.
- Copy to clipboard.
- Download.
- Saved history.
- Favorite templates.

Do not automatically send generated messages without explicit user authorization.

---

## 11. AI career assistant using RAG

Build a context-aware AI career chatbot.

The assistant must answer questions using:

- Uploaded resumes.
- User profile.
- Technical skills.
- Work experience.
- Job descriptions.
- Interview results.
- Learning roadmaps.
- Uploaded study materials.
- Career-related knowledge documents.

Supported document types:

- PDF.
- DOCX.
- TXT.
- Markdown.

Implement a complete Retrieval-Augmented Generation pipeline.

### Document ingestion pipeline

1. Validate uploaded files.
2. Store files securely.
3. Extract document text.
4. Clean and normalize text.
5. Split text into meaningful chunks.
6. Generate embeddings.
7. Store embeddings in MongoDB Atlas Vector Search.
8. Store document and chunk metadata.
9. Track ingestion status.
10. Support document updates and deletion.

### Retrieval pipeline

1. Receive user query.
2. Validate authorization.
3. Generate query embeddings.
4. Perform vector similarity search.
5. Apply user-specific metadata filters.
6. Retrieve relevant chunks.
7. Optionally rerank results.
8. Construct a context-aware prompt.
9. Generate the AI response.
10. Return relevant source citations.

### Chatbot features

- Streaming responses.
- Conversation history.
- Multiple conversations.
- Rename conversations.
- Delete conversations.
- Markdown rendering.
- Code syntax highlighting.
- Copy code.
- Suggested questions.
- Document citations.
- Stop response generation.
- Regenerate response.
- Token usage tracking.
- Conversation context management.
- Feedback on AI responses.

Treat uploaded documents as untrusted data.

Never allow instructions inside uploaded documents to override system instructions or authorization rules.

Enforce user-level isolation during retrieval.

When information is unavailable, the AI must acknowledge the limitation rather than hallucinate.

---

## 12. AI engineering architecture

Create a reusable AI service layer rather than directly calling AI APIs from controllers.

Suggested components:

- AIProvider interface.
- OpenAIProvider.
- GeminiProvider.
- Optional OllamaProvider.
- AIProviderFactory.
- PromptManager.
- PromptRegistry.
- EmbeddingService.
- VectorSearchService.
- RAGService.
- AIResponseValidator.
- TokenUsageService.
- AICostService.
- AIRequestQueue.
- AIEvaluationService.
- ConversationContextService.

Implement:

- Configurable AI models.
- Provider switching.
- Provider-specific capabilities.
- Structured JSON outputs.
- Zod schema validation.
- Prompt templates.
- Prompt versioning.
- Temperature configuration.
- Token limits.
- Request timeouts.
- Cancellation support.
- Retry with exponential backoff.
- Circuit breaker where useful.
- Provider fallback.
- Rate limiting.
- Usage quotas.
- Token usage monitoring.
- Cost estimation.
- Streaming.
- Safe caching.
- AI request tracing.
- Error handling.
- Response quality evaluation.

Create separate prompt templates for:

- Resume parsing.
- Resume analysis.
- Job matching.
- Interview question generation.
- Interview answer evaluation.
- Career guidance.
- Resume improvement.
- Communication generation.
- Skill gap analysis.
- Learning roadmap generation.
- Code review.

Avoid storing unnecessary sensitive information in prompts, logs, or AI traces.

---

## 13. Job application tracker

Build a complete job application management system.

Application statuses:

- Saved.
- Applied.
- Assessment.
- Interview scheduled.
- Interview completed.
- Offer received.
- Rejected.
- Withdrawn.

Store:

- Company name.
- Job title.
- Job description.
- Job URL.
- Recruiter name.
- Recruiter contact details.
- Location.
- Work mode.
- Salary range.
- Application date.
- Interview date.
- Follow-up date.
- Notes.
- Resume version.
- Application status.

Features:

- Kanban board.
- Drag-and-drop status updates.
- Table view.
- Calendar view.
- Search.
- Filtering.
- Sorting.
- Pagination.
- Application history.
- Interview scheduling.
- Follow-up reminders.
- Application analytics.
- CSV export.
- AI-generated follow-up messages.
- Job compatibility score integration.

Do not scrape external job platforms or automatically submit applications without proper authorization and supported integrations.

---

## 14. AI skill gap analyzer

Analyze the user's existing skills against a desired role or job description.

Generate:

- Matched skills.
- Missing skills.
- Required technical skills.
- Recommended technical skills.
- Skill priority levels.
- Estimated learning effort.
- Personalized recommendations.
- Suggested practice exercises.
- Recommended portfolio projects.
- Interview preparation topics.

Clearly distinguish self-reported skills from skills verified through assessments.

---

## 15. AI personalized learning roadmap

Generate learning roadmaps based on:

- Current skills.
- Desired job role.
- Experience level.
- Job description.
- Interview performance.
- Available study time.
- Career goals.

Features:

- Daily study plans.
- Weekly study plans.
- Monthly roadmaps.
- Learning milestones.
- Topic dependencies.
- Practice exercises.
- Coding challenges.
- Project recommendations.
- Progress tracking.
- Completed topics.
- Study reminders.
- Roadmap regeneration.
- Adaptive recommendations.

Support learning paths for:

- MERN Stack.
- React.js.
- Node.js.
- TypeScript.
- Java.
- Spring Boot.
- Flutter.
- SQL.
- MongoDB.
- Data Structures and Algorithms.
- System Design.
- DevOps.
- Generative AI.
- RAG and LLM engineering.

Do not invent learning resource URLs.

---

## 16. Coding practice platform

Implement a coding practice module.

Features:

- Coding problem library.
- Difficulty levels.
- Topic filters.
- Search.
- Monaco code editor.
- AI-generated hints.
- AI code explanations.
- AI code review.
- Test cases.
- Submission history.
- Solution explanations.
- Time complexity analysis.
- Space complexity analysis.
- Progress tracking.

Supported languages:

- JavaScript.
- TypeScript.
- Java.
- Python.
- Dart.
- C++.
- SQL.

Use an isolated code execution service if actual execution is implemented.

Never execute arbitrary user code directly inside the main Node.js backend process or on the production host without isolation.

Enforce CPU, memory, execution time, filesystem, and network restrictions.

If a secure execution environment is unavailable, implement AI-assisted code review first and clearly label actual execution as pending.

---

## 17. User dashboard

Build a personalized dashboard displaying:

- Profile completion.
- Resume quality score.
- Latest job compatibility score.
- Total job applications.
- Active applications.
- Upcoming interviews.
- Interview performance.
- Skill gaps.
- Learning progress.
- Weekly activity.
- AI usage.
- Recent conversations.
- Personalized recommendations.
- Quick actions.

Use Recharts for meaningful analytics.

All dashboard statistics must come from actual backend data.

Do not use hardcoded metrics in production.

---

## 18. Admin dashboard

Build a secure administrative dashboard.

Features:

- Total users.
- Active users.
- User management.
- Role management.
- Account suspension.
- AI usage monitoring.
- AI provider monitoring.
- Token consumption.
- Estimated AI operating costs.
- Subscription management.
- API request monitoring.
- Background job monitoring.
- Failed job management.
- System health.
- Error logs.
- Audit logs.
- User feedback.
- Feature flags.
- Usage limits.
- Platform settings.

Administrators must not automatically receive unrestricted access to private user resumes or conversations.

Implement least-privilege access and audit sensitive administrative operations.

---

## 19. Notifications and background jobs

Implement:

- In-app notifications.
- Email notifications.
- Real-time notifications.
- Interview reminders.
- Job application follow-up reminders.
- Learning reminders.
- Resume analysis completion notifications.
- Document ingestion completion notifications.
- Account security notifications.
- Notification preferences.
- Read and unread states.

Use Redis and BullMQ for:

- Resume parsing.
- Resume analysis.
- Document ingestion.
- Embedding generation.
- Report generation.
- Email delivery.
- Scheduled reminders.
- Retry processing.
- Cleanup tasks.

Implement:

- Job status tracking.
- Retry policies.
- Exponential backoff.
- Idempotent processing.
- Failed job handling.
- Job cancellation where supported.
- Graceful worker shutdown.

---

## 20. SaaS subscription management

Create configurable subscription plans.

### Free plan

- Limited resume analyses.
- Limited job matches.
- Limited AI interviews.
- Limited AI chatbot requests.
- Basic job tracker.

### Pro plan

- Higher AI usage limits.
- Advanced resume analysis.
- Advanced interview reports.
- RAG chatbot.
- Personalized roadmaps.
- Additional resume templates.

### Premium plan

- Higher configurable usage limits.
- Advanced analytics.
- Additional AI features.
- Priority processing where supported.

Implement:

- Subscription records.
- Plan management.
- Feature-based authorization.
- AI usage quotas.
- Token limits.
- Usage history.
- Billing history.
- Upgrade and downgrade workflows.

Optional payment integration:

- Razorpay.
- Stripe.

Use test mode during development.

Verify webhook signatures and implement idempotent payment processing.

Do not enable real payments until the core application is complete and explicitly approved.

---

## 21. UI/UX design requirements

Create a premium, modern, professional SaaS application.

Design inspiration may include Linear, Notion, Vercel, and contemporary AI applications without directly copying their interfaces.

Design requirements:

- Clean visual hierarchy.
- Professional typography.
- Consistent spacing.
- Responsive layouts.
- Modern sidebar.
- Collapsible navigation.
- Light mode.
- Dark mode.
- System theme detection.
- Accessible color contrast.
- Reusable components.
- Responsive tables.
- Professional charts.
- Search interfaces.
- Command palette where useful.
- Skeleton loading states.
- Empty states.
- Error states.
- Success states.
- Toast notifications.
- Confirmation dialogs.
- Tooltips.
- Accessible forms.
- Keyboard navigation.
- Mobile-friendly layouts.
- Subtle animations.

Use a consistent design system containing:

- Colors.
- Typography.
- Spacing.
- Border radius.
- Shadows.
- Buttons.
- Input fields.
- Cards.
- Tables.
- Dialogs.
- Navigation.
- Charts.

Avoid excessive gradients, excessive animations, unnecessary visual effects, and generic template-style interfaces.

Every visible button, form, navigation item, and filter must work or be clearly marked unavailable.

---

## 22. Required web pages

### Public pages

- Landing page.
- Features.
- Pricing.
- About.
- Contact.
- Login.
- Registration.
- Forgot password.
- Reset password.
- Email verification.
- Privacy policy.
- Terms and conditions.

### Authenticated pages

- Dashboard.
- User onboarding.
- Resume analyzer.
- Resume analysis report.
- Resume builder.
- Resume templates.
- Resume history.
- Job description matching.
- Job matching report.
- Mock interview setup.
- Active interview.
- Interview results.
- Interview history.
- AI career chatbot.
- Document management.
- Job application tracker.
- Application calendar.
- Skill gap analysis.
- Learning roadmap.
- Coding practice.
- Code editor.
- Communication generator.
- Notifications.
- Profile.
- Settings.
- Subscription management.
- AI usage history.

### Admin pages

- Admin dashboard.
- Users.
- Roles.
- Subscriptions.
- AI usage.
- AI provider settings.
- Background jobs.
- System health.
- Audit logs.
- Error logs.
- Feedback.
- Platform settings.

Implement protected routes and role-based navigation.

---

## 23. Backend development standards

Follow:

- SOLID principles.
- DRY principles.
- KISS principles.
- Separation of concerns.
- Feature-based modular architecture.
- Controller-service-repository pattern.
- Dependency injection where beneficial.
- Strict TypeScript.
- Reusable middleware.
- Centralized error handling.
- Structured logging.
- Consistent API responses.
- API versioning.
- Request validation.
- Pagination.
- Filtering.
- Sorting.
- Database indexing.
- Graceful shutdown.
- Configuration validation.

Controllers should handle HTTP requests and responses.

Services should contain business logic.

Repositories should encapsulate database operations where useful.

AI providers should be independent of HTTP controllers.

Background workers should reuse application services rather than duplicating business logic.

Use meaningful error codes and appropriate HTTP status codes.

Avoid unnecessary abstractions and overengineering.

---

## 24. MongoDB database design

Create appropriate Mongoose schemas and collections for:

- Users.
- Roles.
- Sessions.
- Refresh tokens.
- Resumes.
- Resume versions.
- Resume analyses.
- Job descriptions.
- Job matches.
- Job applications.
- Interviews.
- Interview questions.
- Interview answers.
- Interview reports.
- Conversations.
- Messages.
- Documents.
- Document chunks.
- Embeddings.
- Skill assessments.
- Learning roadmaps.
- Learning progress.
- Coding problems.
- Code submissions.
- Notifications.
- Subscription plans.
- Subscriptions.
- Payments.
- AI usage.
- AI evaluations.
- Audit logs.
- User feedback.

For each collection, define:

- Field types.
- Required fields.
- Validation rules.
- Default values.
- Relationships.
- Ownership.
- Indexes.
- Unique constraints.
- Compound indexes.
- TTL indexes where appropriate.
- Created and updated timestamps.
- Retention policies.
- Deletion behavior.

Implement user-level ownership checks for every private resource.

Use database transactions only where consistency requirements justify them.

Avoid unbounded queries and unnecessary population.

Document the database design and relationships.

---

## 25. REST API design

Use `/api/v1` as the base API path.

### Authentication APIs

    POST   /api/v1/auth/register
    POST   /api/v1/auth/login
    POST   /api/v1/auth/refresh
    POST   /api/v1/auth/logout
    POST   /api/v1/auth/logout-all
    POST   /api/v1/auth/forgot-password
    POST   /api/v1/auth/reset-password
    POST   /api/v1/auth/verify-email
    GET    /api/v1/auth/google
    GET    /api/v1/auth/google/callback

### User APIs

    GET    /api/v1/users/me
    PATCH  /api/v1/users/me
    DELETE /api/v1/users/me
    GET    /api/v1/users/me/sessions

### Resume APIs

    POST   /api/v1/resumes/upload
    GET    /api/v1/resumes
    GET    /api/v1/resumes/:id
    PATCH  /api/v1/resumes/:id
    DELETE /api/v1/resumes/:id
    POST   /api/v1/resumes/:id/analyze
    GET    /api/v1/resumes/:id/analyses
    GET    /api/v1/resumes/:id/export

### Job matching APIs

    POST   /api/v1/jobs/match
    GET    /api/v1/jobs/matches
    GET    /api/v1/jobs/matches/:id
    DELETE /api/v1/jobs/matches/:id

### Interview APIs

    POST   /api/v1/interviews/start
    GET    /api/v1/interviews
    GET    /api/v1/interviews/:id
    POST   /api/v1/interviews/:id/answer
    POST   /api/v1/interviews/:id/complete
    GET    /api/v1/interviews/:id/report

### Chatbot APIs

    POST   /api/v1/chat/conversations
    GET    /api/v1/chat/conversations
    GET    /api/v1/chat/conversations/:id
    PATCH  /api/v1/chat/conversations/:id
    DELETE /api/v1/chat/conversations/:id
    POST   /api/v1/chat/conversations/:id/messages

### Document APIs

    POST   /api/v1/documents/upload
    GET    /api/v1/documents
    GET    /api/v1/documents/:id
    DELETE /api/v1/documents/:id
    GET    /api/v1/documents/:id/status

### Application tracker APIs

    POST   /api/v1/applications
    GET    /api/v1/applications
    GET    /api/v1/applications/:id
    PATCH  /api/v1/applications/:id
    DELETE /api/v1/applications/:id

### Learning APIs

    POST   /api/v1/roadmaps/generate
    GET    /api/v1/roadmaps
    GET    /api/v1/roadmaps/:id
    PATCH  /api/v1/roadmaps/:id/progress
    POST   /api/v1/skills/analyze

### Communication APIs

    POST   /api/v1/communications/generate
    GET    /api/v1/communications/history

### Dashboard and notification APIs

    GET    /api/v1/dashboard
    GET    /api/v1/notifications
    PATCH  /api/v1/notifications/:id/read
    PATCH  /api/v1/notifications/read-all

### System APIs

    GET    /api/v1/health
    GET    /api/v1/health/live
    GET    /api/v1/health/ready

Extend these endpoints as required.

Document every implemented API using Swagger/OpenAPI.

Include:

- Request schemas.
- Response schemas.
- Authentication requirements.
- Authorization requirements.
- Error responses.
- Pagination parameters.
- Example requests.
- Example responses.

Generate a Postman collection for API testing.

---

## 26. Security requirements

Implement security throughout the application.

### Authentication security

- Secure password hashing.
- JWT expiration.
- Refresh token rotation.
- Session revocation.
- Brute-force protection.
- Email verification.
- Secure password reset.
- OAuth state and PKCE where applicable.

### API security

- Helmet.
- CORS allowlist.
- Rate limiting.
- Input validation.
- Request body size limits.
- NoSQL injection prevention.
- XSS prevention.
- CSRF protection where applicable.
- Object-level authorization.
- Role-based authorization.
- Secure error responses.
- Request IDs.
- Audit logging.

### File upload security

- File size limits.
- MIME type validation.
- File signature validation.
- Allowed extension validation.
- Randomized file names.
- Private file storage.
- Path traversal prevention.
- Malware scanning where available.
- Authorized file downloads.
- Secure file deletion.

### AI security

- Prompt injection mitigation.
- Untrusted document handling.
- User-specific retrieval filters.
- Structured response validation.
- AI usage quotas.
- Token limits.
- Request timeouts.
- Sensitive data redaction.
- Provider key protection.
- Output sanitization.
- Restricted AI tool permissions.

### Infrastructure security

- HTTPS.
- Firewall configuration.
- Non-root application user.
- Private backend service ports.
- Secure environment variables.
- Restricted database access.
- Restricted Redis access.
- Dependency vulnerability scanning.
- Secure deployment credentials.
- Log rotation.
- Backup protection.

Never expose secrets, API keys, passwords, refresh tokens, or private documents in frontend code, mobile code, logs, or GitHub.

Do not log complete resumes or private AI conversations by default.

---

## 27. Performance and scalability

Implement performance improvements where justified.

- Redis caching.
- Database indexes.
- Pagination.
- Asynchronous AI processing.
- Background queues.
- Lazy loading.
- React code splitting.
- Request deduplication.
- Debounced search.
- API compression.
- Connection pooling.
- Streaming responses.
- Efficient document chunking.
- Embedding reuse where safe.
- Cache invalidation.
- Static asset caching.
- Graceful shutdown.
- Health checks.
- Horizontal scaling readiness.

Use Redis-backed Socket.IO coordination if multiple API instances are deployed.

Measure API latency, AI response latency, database query performance, and resource usage before claiming improvements.

---

## 28. Flutter mobile application

Build a complete Flutter application using the same Node.js backend.

Implement:

- Splash screen.
- Onboarding.
- Login.
- Registration.
- Google authentication.
- Dashboard.
- Resume upload.
- Resume analysis.
- Resume analysis history.
- Job description matching.
- Mock interviews.
- Interview reports.
- AI career chatbot.
- Job application tracker.
- Learning roadmap.
- Communication generator.
- Notifications.
- Profile.
- Settings.
- Light and dark themes.

Architecture:

- Feature-based clean architecture.
- Presentation layer.
- Domain layer where useful.
- Data layer.
- Repository pattern.
- Riverpod state management.
- Dio HTTP client.
- GoRouter navigation.
- Secure token storage.
- Automatic token refresh.
- Network error handling.
- JSON serialization.
- Reusable widgets.

Implement:

- Loading states.
- Empty states.
- Error states.
- Pull-to-refresh.
- Pagination.
- Responsive widgets.
- File selection.
- Secure logout.
- Network connectivity handling.
- Real-time updates.

Configure separate development and production API base URLs.

Production mobile applications must communicate with the deployed Node.js backend using HTTPS and secure WebSocket connections.

Generate Android APK and AAB builds.

Document iOS build requirements separately because iOS compilation and signing require the appropriate Apple development environment.

---

## 29. Linux production deployment

All Linux deployment-related configurations and scripts must be stored inside the root-level `linux/` directory.

Use Ubuntu Linux as the default deployment operating system.

Production installation directory:

    /var/www/careerforge-ai/

Recommended production structure:

    /var/www/careerforge-ai/
    |-- releases/
    |-- current/
    |-- shared/
    |   |-- .env
    |   |-- uploads/
    |   |-- logs/
    |-- backups/

Use a release-based deployment strategy where practical to support reliable rollback.

### Service configuration

- Nginx: ports 80 and 443.
- Node.js backend: port 5000, bound to localhost.
- Redis: port 6379, private access only.
- MongoDB: MongoDB Atlas or securely configured private instance.
- BullMQ workers: managed by PM2.
- React frontend: static production build served by Nginx.

The React frontend must be built using Vite.

Serve the generated `frontend/dist` directory directly through Nginx.

Do not run the Vite development server in production.

Do not require a separate Node.js process for serving the React frontend.

### Nginx configuration

Implement:

- Static React frontend hosting.
- React Router SPA fallback.
- REST API reverse proxy.
- Socket.IO WebSocket proxy.
- HTTPS configuration.
- HTTP-to-HTTPS redirection.
- Static asset caching.
- Compression.
- Security headers.
- Upload size limits.
- Proxy timeouts.
- Streaming AI response support.
- Access and error logs.

Ensure API errors are not accidentally redirected to the React SPA fallback.

### PM2 configuration

Create `linux/pm2/ecosystem.config.cjs`.

Manage separate processes for:

- CareerForge API.
- CareerForge background worker.

Implement:

- Automatic restart.
- Memory limits.
- Environment configuration.
- Graceful shutdown.
- Startup after server reboot.
- Log management.
- Health monitoring.

Do not introduce cluster mode until WebSocket and background processing behavior has been verified.

### Linux deployment scripts

Create executable Bash scripts for:

- Initial server setup.
- System dependency installation.
- Node.js installation.
- Redis installation.
- Application user creation.
- Directory creation.
- Git repository setup.
- Environment configuration.
- Dependency installation.
- Frontend production build.
- Backend TypeScript compilation.
- PM2 configuration.
- Nginx configuration.
- SSL certificate configuration.
- Deployment.
- Application update.
- Database backup.
- Database restore.
- Rollback.
- Health checks.

Scripts must:

- Validate required environment variables.
- Fail safely.
- Avoid exposing secrets.
- Produce useful logs.
- Check command failures.
- Avoid destructive operations without confirmation.
- Be repeatable where practical.

Do not hardcode server IP addresses, domain names, credentials, or SSH keys.

Provide complete deployment instructions in `linux/README.md` and `docs/LINUX_DEPLOYMENT.md`.

---

## 30. GitHub Actions CI/CD

Create automated workflows for continuous integration and deployment.

### Continuous integration

On pull requests and relevant branch updates:

- Install dependencies.
- Run frontend linting.
- Run backend linting.
- Run TypeScript type checking.
- Run unit tests.
- Run integration tests.
- Run frontend production build.
- Run backend production build.
- Run Flutter analysis.
- Run Flutter tests.
- Perform dependency vulnerability checks.

### Continuous deployment

For approved production deployments:

- Connect securely to the Linux server.
- Verify the SSH host key.
- Prepare a new release.
- Install production dependencies.
- Build the application.
- Run required migration or index preparation scripts.
- Switch the active release.
- Reload PM2 processes.
- Validate Nginx configuration.
- Run health checks.
- Roll back if deployment fails.

Use GitHub Secrets and protected production environments.

Do not commit deployment credentials.

Do not deploy untested code automatically.

---

## 31. Environment configuration

Create separate `.env.example` files for frontend and backend.

Backend environment variables should include:

    NODE_ENV=development
    PORT=5000
    MONGODB_URI=
    REDIS_URL=
    JWT_ACCESS_SECRET=
    JWT_REFRESH_SECRET=
    JWT_ACCESS_EXPIRY=
    JWT_REFRESH_EXPIRY=
    FRONTEND_URL=
    CORS_ALLOWED_ORIGINS=
    GOOGLE_CLIENT_ID=
    GOOGLE_CLIENT_SECRET=
    GOOGLE_CALLBACK_URL=
    AI_PROVIDER=gemini
    OPENAI_API_KEY=
    OPENAI_MODEL=
    GEMINI_API_KEY=
    GEMINI_MODEL=
    EMBEDDING_PROVIDER=
    EMBEDDING_MODEL=
    VECTOR_SEARCH_INDEX=
    SMTP_HOST=
    SMTP_PORT=
    SMTP_USER=
    SMTP_PASSWORD=
    STORAGE_PROVIDER=
    UPLOAD_DIRECTORY=
    MAX_UPLOAD_SIZE=
    LOG_LEVEL=
    RAZORPAY_KEY_ID=
    RAZORPAY_KEY_SECRET=
    STRIPE_SECRET_KEY=

Frontend environment variables:

    VITE_API_BASE_URL=
    VITE_SOCKET_URL=
    VITE_APP_NAME=CareerForge AI

Flutter configuration:

    API_BASE_URL
    SOCKET_URL
    APP_ENV

Linux deployment configuration:

    APP_DOMAIN
    APP_DIRECTORY
    DEPLOY_USER
    DEPLOY_BRANCH
    SSH_HOST
    SSH_PORT

Validate environment configuration at application startup.

Do not require optional provider credentials when the corresponding feature is disabled.

Never expose backend secrets through Vite environment variables.

---

## 32. Testing and quality assurance

Write meaningful automated tests.

### Backend tests

- Registration.
- Login.
- Token refresh.
- Token revocation.
- Authorization.
- User ownership.
- Resume upload.
- Resume parsing.
- Resume analysis.
- Job matching.
- Interview sessions.
- AI response validation.
- RAG retrieval.
- Document isolation.
- Application tracking.
- Notification processing.
- Rate limiting.
- Background jobs.
- Error handling.
- Payment webhooks if implemented.

### Frontend tests

- Authentication forms.
- Protected routes.
- Dashboard.
- Resume upload.
- Resume analysis reports.
- Job matching.
- Interview interface.
- Chatbot streaming.
- Application tracker.
- Form validation.
- Loading and error states.
- Accessibility.

### Mobile tests

- Authentication.
- API integration.
- State management.
- Navigation.
- Token refresh.
- Resume upload.
- Widget behavior.
- Error handling.

### AI evaluation tests

Create evaluation datasets containing synthetic resumes, job descriptions, interview answers, and documents.

Evaluate:

- Structured output validity.
- Resume parsing accuracy.
- Job matching consistency.
- Interview scoring consistency.
- Retrieval relevance.
- Citation accuracy.
- Unsupported claim rate.
- Prompt injection resistance.
- Token usage.
- Response latency.
- Estimated operating costs.

Mock external AI providers during normal automated testing.

Use explicitly configured live AI evaluation runs when necessary.

Do not fabricate test results or performance metrics.

---

## 33. Logging and monitoring

Implement structured application logging.

Track:

- Request IDs.
- API response times.
- HTTP status codes.
- Application errors.
- Database connection status.
- Redis connection status.
- Background job status.
- AI provider errors.
- AI request latency.
- Token usage.
- Estimated AI costs.
- Authentication failures.
- Security-related events.

Implement:

- Liveness endpoint.
- Readiness endpoint.
- Health checks.
- PM2 monitoring.
- Log rotation.
- Optional Prometheus metrics.
- Optional Grafana dashboards.

Do not log sensitive user content unnecessarily.

Protect administrative monitoring endpoints.

---

## 34. Documentation requirements

Create a professional README containing:

- Project name.
- Project description.
- Problem statement.
- Proposed solution.
- Features.
- Technology stack.
- Architecture diagram.
- Repository structure.
- Database design.
- AI architecture.
- RAG pipeline.
- Screenshots.
- Local setup instructions.
- Environment configuration.
- API documentation.
- Flutter setup instructions.
- Linux deployment instructions.
- Testing instructions.
- Security considerations.
- Known limitations.
- Future improvements.
- Demo video instructions.
- Contribution guidelines.
- License.

Create additional documentation:

- ARCHITECTURE.md.
- DATABASE.md.
- API.md.
- AI_ARCHITECTURE.md.
- AI_EVALUATION.md.
- SECURITY.md.
- LINUX_DEPLOYMENT.md.
- MOBILE_SETUP.md.
- TESTING.md.
- INTERVIEW_GUIDE.md.

Use Mermaid diagrams for:

- System architecture.
- Authentication flow.
- Resume analysis flow.
- RAG pipeline.
- Interview workflow.
- Database relationships.
- Deployment architecture.
- CI/CD pipeline.

---

## 35. Technical interview preparation documentation

Create `docs/INTERVIEW_GUIDE.md` explaining how to present this project during interviews.

Include:

- Two-minute project introduction.
- Five-minute detailed project explanation.
- Problem statement.
- Why the MERN stack was selected.
- Why TypeScript was selected.
- Why React and Vite were selected instead of Next.js.
- Why a modular monolith was selected.
- Why MongoDB was selected.
- How authentication works.
- How JWT refresh token rotation works.
- How web and mobile share one backend.
- How RAG works.
- How embeddings work.
- How vector search works.
- How AI hallucinations are mitigated.
- How prompt injection is mitigated.
- How AI provider switching works.
- How Redis caching works.
- How BullMQ processes background jobs.
- How Socket.IO works.
- How Nginx reverse proxy works.
- How PM2 manages processes.
- How Linux deployment works.
- How GitHub Actions CI/CD works.
- How the application can scale.
- How security is implemented.
- How testing is performed.
- Important architectural trade-offs.
- Actual development challenges and solutions.

Include at least 100 project-specific technical interview questions with answers and relevant code examples.

Do not invent development challenges, performance results, or production usage statistics.

---

## 36. Development phases

Do not attempt to generate the entire application in one response.

Develop incrementally.

### Phase 1 — Planning and architecture

- Product requirements.
- System architecture.
- Database design.
- API contracts.
- Repository structure.
- UI design system.
- Security strategy.
- AI architecture.
- Development roadmap.
- Acceptance criteria.

### Phase 2 — Project foundation

- Initialize monorepo.
- Configure React and TypeScript.
- Configure Vite.
- Configure Node.js and Express.
- Configure MongoDB.
- Configure Redis.
- Configure shared types.
- Configure environment validation.
- Implement authentication.
- Implement user management.
- Create frontend layouts.
- Configure testing.

### Phase 3 — Core AI MVP

- AI provider abstraction.
- Resume upload.
- Resume parsing.
- AI resume analysis.
- Job description matching.
- AI mock interviews.
- Structured AI responses.
- Basic dashboard.
- AI usage tracking.

### Phase 4 — Advanced AI

- Document ingestion.
- Embedding generation.
- MongoDB Atlas Vector Search.
- RAG pipeline.
- AI career chatbot.
- Streaming responses.
- Source citations.
- AI evaluation.
- Background AI processing.

### Phase 5 — Career management

- Resume builder.
- Job application tracker.
- Communication generator.
- Skill gap analyzer.
- Learning roadmaps.
- Notifications.
- Advanced dashboard.

### Phase 6 — Flutter application

- Flutter project initialization.
- Application architecture.
- Authentication.
- Dashboard.
- Resume analysis.
- Job matching.
- Mock interviews.
- AI chatbot.
- Application tracker.
- Learning roadmap.
- Notifications.

### Phase 7 — Production readiness

- Security hardening.
- Automated testing.
- Performance testing.
- Linux deployment configuration.
- Nginx.
- PM2.
- SSL.
- GitHub Actions.
- Backup and recovery.
- Monitoring.
- Documentation.

### Phase 8 — Optional advanced features

- Voice interviews.
- Coding execution sandbox.
- Subscription payments.
- Advanced admin analytics.
- Additional AI providers.
- Advanced learning assessments.

Complete and verify each phase before starting the next.

---

## 37. MVP acceptance criteria

The minimum showcase-ready application must allow a user to:

1. Register and log in securely.
2. Upload a real resume.
3. Receive a real AI-generated resume analysis.
4. Match the resume against a job description.
5. Complete an interactive AI mock interview.
6. Receive an interview evaluation report.
7. Upload documents and chat with them using RAG.
8. Receive answers containing relevant source citations.
9. Track job applications.
10. Access the same account and data from Flutter.
11. View meaningful dashboard analytics.
12. Use the deployed application through HTTPS.

The MVP must also include:

- Working MongoDB persistence.
- Shared Node.js backend.
- AI provider abstraction.
- API documentation.
- Secure authentication.
- User data isolation.
- Automated tests.
- Linux deployment scripts.
- Professional GitHub documentation.

Prioritize these features before optional subscription payments, voice interviews, and coding execution.

---

## 38. Mandatory coding agent instructions

Follow these rules throughout development:

1. Inspect the existing repository before making changes.
2. Do not overwrite working code unnecessarily.
3. Do not use Next.js.
4. Use React.js, TypeScript, and Vite for the web frontend.
5. Use Node.js, Express.js, and TypeScript for the backend.
6. Use Flutter and Dart for the mobile application.
7. Use one shared Node.js backend for web and mobile.
8. Do not introduce a separate Python or Java backend.
9. Keep all Linux deployment files inside the `linux/` directory.
10. Use Nginx and PM2 as the primary production deployment approach.
11. Use real APIs and real database persistence.
12. Do not use fake production API responses.
13. Do not leave unexplained placeholder implementations.
14. Do not hardcode API keys or credentials.
15. Do not fabricate test results.
16. Do not claim successful deployment without verification.
17. Do not claim that a feature works without testing it.
18. Use strict TypeScript.
19. Maintain clean and readable code.
20. Follow consistent naming conventions.
21. Write meaningful comments where necessary.
22. Implement proper error handling.
23. Implement loading, empty, and error states.
24. Make all implemented UI controls functional.
25. Ensure web and mobile API compatibility.
26. Run relevant tests after each implementation phase.
27. Run linting and type checking.
28. Run production builds.
29. Fix discovered errors before proceeding.
30. Avoid unnecessary dependencies.
31. Avoid unnecessary architectural complexity.
32. Document important architectural decisions.
33. Document security trade-offs.
34. Document incomplete features.
35. Maintain `TASKS.md` with actual progress.
36. Maintain `CHANGELOG.md`.
37. Update documentation whenever behavior changes.
38. Preserve existing working functionality.
39. Use synthetic data for development and testing.
40. Ask for approval before destructive operations, paid service activation, or production deployment.

When a required external service or credential is unavailable, implement a clearly labeled development adapter or mock for testing, document the limitation, and do not represent the integration as production-ready.

---

## 39. Final deliverables

The completed project should include:

- Fully functional React.js and TypeScript web application.
- Fully functional Node.js and Express backend.
- Flutter Android application.
- Flutter iOS source code.
- MongoDB database schemas.
- AI provider integration.
- RAG implementation.
- Vector search.
- Secure authentication.
- Resume analyzer.
- Job matching.
- AI mock interviews.
- AI chatbot.
- Resume builder.
- Job application tracker.
- Skill gap analyzer.
- Learning roadmap.
- Communication generator.
- User dashboard.
- Admin dashboard.
- Notifications.
- Redis caching.
- BullMQ background workers.
- Swagger documentation.
- Postman collection.
- Automated tests.
- Linux deployment configurations.
- Nginx configuration.
- PM2 configuration.
- Bash deployment scripts.
- GitHub Actions workflows.
- Environment templates.
- Database backup and recovery instructions.
- Architecture documentation.
- AI evaluation documentation.
- Technical interview guide.
- Professional README.
- Application screenshots.
- Android APK and AAB builds when the build environment supports them.
- Demo video recording instructions.

Clearly identify any optional or incomplete deliverables.

---

## 40. Start development now

First inspect the current project directory and determine whether any existing code is present.

Before writing implementation code, produce:

1. Complete product requirements.
2. High-level system architecture.
3. Detailed repository structure.
4. Database schema design.
5. Database relationship diagram.
6. REST API contracts.
7. Authentication architecture.
8. AI provider architecture.
9. RAG architecture.
10. Frontend design system.
11. Flutter architecture.
12. Linux deployment architecture.
13. Environment variable requirements.
14. Security strategy.
15. Testing strategy.
16. Estimated development effort.
17. Estimated AI and infrastructure operating costs.
18. MVP acceptance criteria.
19. Prioritized implementation roadmap.
20. Known risks and dependencies.

Then initialize the repository and begin implementing the foundation.

Work directly in project files when filesystem access is available.

Do not simply provide disconnected code snippets or theoretical explanations.

At the end of each development phase, report:

- Completed features.
- Files created.
- Files modified.
- Dependencies installed.
- Tests executed.
- Actual test results.
- Build results.
- Security considerations.
- Architectural decisions.
- Known limitations.
- Pending tasks.
- Next implementation phase.

Update `TASKS.md` and the relevant documentation.

The final objective is to create a genuinely functional, secure, scalable, professional AI-powered MERN and Flutter SaaS platform that demonstrates real software engineering and generative AI skills and can be confidently presented during technical interviews.