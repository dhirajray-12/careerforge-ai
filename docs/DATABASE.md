# Foundation database

| Collection | Fields | Indexes |
|---|---|---|
| users | ObjectId, email, name, desiredRole, passwordHash, credential version, verification time, expiring link digests, timestamps | Unique email, sparse link digest indexes |
| sessions | UUID, userId, nonceHash, credential version at login, expiresAt, revoked, timestamps | User ID and expiry TTL |
| careerresumes | Owner, revision family, revision, filename, transient raw binary, extracted text, status | Unique owner/family/revision |
| careerreports | Owner, resume version, scores, extracted sections and feedback | Owner, resume and creation time |
| careermatches | Owner, resume version, private job description, skill evidence and weighted score | Owner and creation time |
| careerinterviews | Owner, current position, optional context, question and scored turns | Owner and creation time |
| careeraiusages | Owner, UTC day, reserved calls and reported chat tokens | Unique owner and day |
| knowledgedocuments | Owner, active revision, filename, transient upload, status and optional resume link | Owner |
| knowledgechunks | Owner, document, revision, paragraph number, text, optional vector and embedding key | Unique owner/document/revision/ordinal. Optional Atlas index on vector with owner, document and embedding-key filters |
| knowledgeconversations | Owner, title, bounded turns with citations and feedback, generation lease | Owner and update time |
| careerapplications | Owner, application fields, optional resume and match references, version, status history | Owner and update time, interview and follow-up dates |
| careerresumedrafts | Owner, current draft, revision and up to 12 previous versions | Owner and update time |
| careercommunications | Owner, draft input and message, tone and favorite state | Owner and update time |
| careerroadmaps | Owner, skill assessment, weekly budget, milestones and completion dates | Owner and creation time |
| careerplannernotices | Owner, unique reminder key, due day, read time and optional email delivery state | Unique owner and key |

Session writes compare the current digest and active status atomically. An expired document can remain briefly while MongoDB's TTL process runs. All session checks include expiry in the query. A revoked session remains until expiry for replay handling. The profile endpoint selects name, email and desiredRole and returns MongoDB's document ID. User deletion and cascading retention are pending Phase 2 work.

The planned collections and ownership relationships are in [ARCHITECTURE.md](ARCHITECTURE.md).
