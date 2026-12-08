# CareerForge AI

Build Skills. Ace Interviews. Accelerate Your Career.

CareerForge is a career workspace for job seekers. This foundation includes browser registration, login, logout, and a private editable profile, backed by MongoDB. The shared API also supports token transport for the future Flutter client. Follow project status in [TASKS.md](TASKS.md) and the implementation plan in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Local setup

Use Node.js 24 LTS, npm and local MongoDB and Redis. With Docker, run `docker compose up -d` to start both services on loopback.

1. Run `npm ci`.
2. Create `backend/.env` from `backend/.env.example`. Generate each signing key independently with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Run `npm run dev:api` and `npm run dev:web` in separate terminals.
4. Open http://localhost:5173/register. Use http://127.0.0.1:5000/api/v1/health/ready to check the API.

Vite proxies API requests locally. Serve the web app and API on the same HTTPS origin in production. The API binds to loopback. Cookie transport uses an HttpOnly, same-site refresh cookie. A native client can send `X-CareerForge-Client: mobile` without an Origin header, store the returned refresh credential securely and submit it as `refreshToken` for refresh and logout. Clients must serialize refresh requests because replay revokes that session. See [Security](docs/SECURITY.md) for the proxy configuration requirement.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Set `TEST_MONGODB_URI` to a disposable MongoDB server to enable integration tests. The suite creates and drops a uniquely named database.

[Product requirements](docs/PRODUCT_REQUIREMENTS.md) · [API design](docs/API.md) · [Foundation OpenAPI](docs/openapi.json) · [Changelog](CHANGELOG.md)
