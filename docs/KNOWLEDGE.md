# Knowledge Lab

Open **Knowledge Lab**, add a private PDF, DOCX, TXT or Markdown file, and wait for **Ready**. Import a saved resume version through the library if you want it to appear as a source. Start a conversation and ask about all ready documents or the selected document. Open a citation to read the indexed passage.

## Local and Atlas setup

The default preview uses keyword retrieval and extracts excerpts directly from the selected source. It only returns excerpts with relevant matches. Set the existing server-side chat settings to generate answers with LangChain and OpenAI. The API validates the structured output before publishing the answer. It returns an insufficient-evidence response when the model gives no usable citation.

To enable Atlas vector retrieval, configure `MONGODB_URI` for an Atlas database that supports Vector Search, `AI_OPENAI_EMBEDDING_MODEL`, `KNOWLEDGE_VECTOR_INDEX` and `KNOWLEDGE_VECTOR_DIMENSIONS`. Run `npm run knowledge:index -w backend` with credentials allowed to manage search indexes. Wait for the index to become ready before adding documents. The index covers `knowledgechunks.vector` and filter fields `owner`, `document` and `embeddingKey`. The API accepts queried chunks only when their revision matches the active MongoDB document metadata.

Atlas indexes are eventually consistent. New passages may briefly be unavailable after indexing. Use a new index name for a changed dimension and replace or reimport existing documents to produce new vectors. A running Atlas configuration reports retrieval errors through the stream. [Atlas Vector Search queries](https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/) · [Node.js index management](https://www.mongodb.com/docs/drivers/node/current/indexes/)

Set `REDIS_URL` to enable the BullMQ worker. Without Redis, extraction runs inline in development. The upload API returns 202 for queued work and 201 for an inline upload. Pending status can be polled. Files and extraction are capped at 4 MiB and 24,000 extracted characters. PDF extraction requires selectable text. TXT and Markdown require UTF-8.

## Answers, privacy and retention

Each source lookup checks the authenticated owner. Uploaded text serves only as evidence. The model has no tools or document-management authority. Citation identifiers are restricted to retrieved passages. A second revision check before committing the answer prevents a deleted or replaced source from appearing in a newly saved response. The UI renders a restricted Markdown subset and exposes sources through authorized passage endpoints.

Atlas mode sends text chunks and queries to the configured embedding provider. AI answer mode sends the question and retrieved excerpts. Contact redaction applies to embeddings. Documents may contain other personal details, so upload only materials you are authorized to process.

Document removal deletes indexed passages. A linked resume import is removed when the underlying resume version is deleted. Earlier conversations can retain excerpts or generated summaries, and their references to removed revisions become unavailable. Delete the conversation to remove its saved answers. Account deletion removes the entire library and conversation history. Account export includes the indexed text and saved answers. Original upload bytes are removed after extraction.

The SSE subscription receives `status`, `delta`, `done`, and `error` events. The provider completes a structured draft before the API streams validated output. **Stop** aborts the request. A turn already committed before disconnect remains in history. A repeated request ID replays the completed turn rather than appending a duplicate. Regeneration replaces the latest answer and clears its feedback. The library holds up to 40 documents, and each of up to 35 conversations retains up to 40 recent turns.

## Verification

The automated fixtures cover passage ranking, insufficient evidence, prompt-injection boundaries for supplied citations, model-key and owner filters, replacement and deletion, replay, concurrency and user export. `TEST_MONGODB_URI` enables storage-backed tests. `TEST_REDIS_URL` enables indexing worker tests. A separate live Atlas and provider smoke test requires configured services and credentials. Profile fields, saved matches, interview reports and learning roadmaps can be brought in as documents until dedicated source connectors are available.
