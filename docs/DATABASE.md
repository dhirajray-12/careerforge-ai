# Foundation database

| Collection | Fields | Indexes |
|---|---|---|
| users | ObjectId, email, name, desiredRole, passwordHash, timestamps | Unique email |
| sessions | UUID, userId, nonceHash, expiresAt, revoked, timestamps | User ID and expiry TTL |

Session writes compare the current digest and active status atomically. An expired document can remain briefly while MongoDB's TTL process runs. All session checks include expiry in the query. A revoked session remains until expiry for replay handling. The profile endpoint selects name, email and desiredRole and returns MongoDB's document ID. User deletion and cascading retention are pending Phase 2 work.

The planned collections and ownership relationships are in [ARCHITECTURE.md](ARCHITECTURE.md).
