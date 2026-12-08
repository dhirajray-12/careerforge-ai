# Foundation security

- Identity uses normalized unique email and bcrypt at cost 12. Registration accepts at least 12 characters and at most 72 UTF-8 bytes to stay within the bcrypt input limit.
- Access JWTs expire after 15 minutes. Refresh credentials expire after seven days from sign-in. The API checks token purpose, signature, expiry and session state. Rotation stores a digest through a conditional MongoDB update. A signed, unexpired refresh token that fails this comparison revokes its session.
- Browser refresh credentials use an HttpOnly cookie restricted to /api/v1/auth with SameSite=Strict and Secure in production. The production deployment must serve web and API on one HTTPS origin. The server accepts JSON native refresh credentials via the documented client transport.
- Helmet supplies security headers. The origin check rejects foreign browser origins. Express validates request size and Zod validates accepted fields. Profile access derives account identity from the session and ignores client-supplied identifiers.
- Production rate limiting trusts a loopback proxy. The deployment proxy must overwrite X-Forwarded-For with the trusted client address. The current limiter runs per API process. Use Redis-backed limits before running multiple processes.
- Request logs contain route, HTTP status, duration and request ID. Keep request bodies, credential headers and uploaded data out of logs.
- Phase 2 still requires verification, recovery, OAuth, account lifecycle and role-management work. Phase 3 and 4 will add file and AI security controls before exposing those features.
