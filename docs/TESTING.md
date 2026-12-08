# Foundation verification

Run lint, type checks, Vitest and both web and API builds from the repository root. The foundation suite exercises malformed input, origins, account authorization, config validation, JWT expiry and purpose, and liveness and readiness behavior using injected dependencies.

Set TEST_MONGODB_URI for the account integration suite. It creates a unique database, runs registration, login, owner-scoped changes, browser and native refresh rotation and revocation, and drops only that test database. CI runs it against a MongoDB service. Tests use synthetic identities. Live Redis readiness, browser automation, native client tests and AI evaluations belong to later verification work.
