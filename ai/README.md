# Optional CareerForge AI service

The existing API, web and mobile flows remain the default. The new FastAPI service has no database credentials. The Express API authenticates the user, selects active documents and saved matches, enforces ownership and quotas, validates responses and saves plans. The new controls are on the **web** Job Match and Interview Lab pages. The Flutter client continues to use the original contracts.

## Start locally without a model

Use Python 3.12. Run the following from the repository root. Supply the same randomly generated secret to both processes in private environment variables. Keep it out of source control and out of Vite.

```sh
python3.12 -m venv ai/.venv
. ai/.venv/bin/activate
pip install -r ai/requirements.txt
export CF_AI_SECRET="$(python -c 'import secrets; print(secrets.token_hex(32))')"
export CF_AI_URL=http://127.0.0.1:8901 CF_PLANS=1 CF_HYBRID=1
export VITE_CF_PLANS=1
python -m uvicorn app:app --app-dir ai --host 127.0.0.1 --port 8901 &
curl -fsS -H "Authorization: Bearer $CF_AI_SECRET" "$CF_AI_URL/health"
```

Wait until health responds. Start the usual API and web dev commands with the exported environment, following the root quick start. In Job Match, open a saved match and choose **Create practice plan**. Knowledge Lab now ranks passages with BM25, query variants and reciprocal rank fusion. With the original Atlas configuration it also merges vector candidates. Without Atlas it only has lexical candidates. The retrieved source IDs stay under API control. A ranker timeout falls back to the original retrieval path. The original citation and revision checks still run.

For a container, run `docker build -t careerforge-lab ai` and `docker run --rm -p 127.0.0.1:8901:8901 -e CF_AI_SECRET careerforge-lab`. The image includes core dependencies only. Run beside the API on loopback or use a private TLS endpoint. Keep the service off the public internet. For AWS, use a private task or colocated instance and inject configuration via a secret store. No cloud resources are provisioned automatically.

## Switches

All flags below default to off. Use 1 to enable each one. Restart affected processes and rebuild web assets when Vite flags change.

| Process | Variable | Behavior |
|---|---|---|
| API and ingestion worker | CF_SEMANTIC_CHUNKS | Segment new documents by sentence embedding similarity. Reimport old documents to change their chunks. The original splitter remains the fallback. |
| API | CF_HYBRID, CF_COMPRESS | Rank up to 2,400 owner-filtered chunks and optionally keep a verbatim excerpt. Only the top five verified passages reach the answer stage. |
| API | CF_REWRITE | Ask the configured chat model for a standalone query using up to three earlier questions with matching document selection. |
| API | CF_VERIFY_CLAIMS | A second model call checks each answer claim against cited passages. An unsupported claim causes abstention. This is a model judgment, not a truth guarantee. |
| API | CF_GATEWAY | Route structured generation through Python. Original OpenAI embedding settings still control Atlas and job similarity. |
| API and web | CF_PLANS, VITE_CF_PLANS | Run the LangGraph practice workflow on existing match evidence. No provider required. |
| API | CF_AGENTS | Use structured model calls to prioritize observed gaps, design exercises and build a practice rubric. Requires CF_PLANS and Python providers. Consumes one or three quota units. |
| API and web | CF_RESEARCH, VITE_CF_RESEARCH | Enable optional company lookup. A separate checkbox authorizes sending the company name to Wikipedia. The plan is checkpointed in the owner's MongoDB match first. A retry resumes from that checkpoint. Lookups can be ambiguous. Verify the linked source. |
| API and web | CF_HINTS, VITE_CF_HINTS | Stream a short hint from the first configured model for an active interview. One quota unit. Knowledge Lab still waits for citation checks before streaming. |
| Python | CF_GRAPH | One-hop graph expansion using shared capitalized terms in scoped passages. This lightweight graph can introduce noise. Evaluate before enabling. |
| Python | CF_TRACE | Export structured generation metadata with Langfuse. Configure LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_BASE_URL. No prompts or answers are passed to the tracing call. |

For local semantic chunking and reranking, install `sentence-transformers` separately. Set CF_ENCODER and CF_RERANKER to locally provisioned SentenceTransformer and CrossEncoder model directories. Model loading is local only. Cold starts may exceed the deadline, so warm up before directing traffic to the service.

## Model access and privacy

Set CF_PROVIDERS in the **Python** process to a JSON array of up to three approved OpenAI-compatible chat completion endpoints. For example, for a local server that supports function calling, supply the actual model identifier in place of local-model.

```json
[{"url":"http://127.0.0.1:11434/v1/chat/completions","model":"local-model","input_per_million":0,"output_per_million":0}]
```

For hosted models, use HTTPS with a key_env property naming an environment variable. Set input_per_million and output_per_million in USD using your current contract. Missing prices produce an unknown cost. Structured requests force a submit_result tool with JSON Schema. The API validates results again with Zod. Each provider gets at most two attempts for transient errors. Three consecutive failures open a 30-second per-process circuit. The overall deadline can expire before every provider is tried. Failover sends input to another provider, so list only vendors authorized to process that data. If all fail, the service reports an error. There is no silent switch to an unapproved vendor.

CF_MODERATION_KEY enables OpenAI moderation of structured inputs and outputs and hint inputs. This sends text to OpenAI even for local models. Live hint tokens are not output-moderated. Leave hints off when output review is required. The service logs model, prompt version, latency, token and cost metadata for successful structured calls. API daily totals for the structured gateway do not include streaming, agent subcalls, failed calls or embedding costs. Use vendor reports for billing.

CF_CACHE_SECONDS enables an in-memory response cache up to 300 seconds and 128 entries. Expired entries are evicted on subsequent calls. CF_SEMANTIC_CACHE additionally requires CF_ENCODER and reuses near-identical questions only when the owner scope, prompt, provider settings and excerpts match. Leave it off for high-stakes questions. Cached text can survive until eviction or restart. Disable caching where immediate erasure is required. Logs, cache and breakers are process-local.

The supervisor is bounded. Existing résumé analysis, matching and interview scoring stay in TypeScript. The graph consumes the resulting job match and cannot submit applications, send messages or access arbitrary URLs. For local read-only MCP clients use the venv Python executable with `ai/tools_stdio.py` over stdio. The two tools rank caller-supplied passages and build practice plans. No database access is granted.

## Verification

From the repository root with Node dependencies installed, the venv active and disposable TEST_MONGODB_URI and TEST_REDIS_URL set, run `sh ai/verify.sh`. Port 8901 must be free. This runs Python tests, 200 synthetic retrieval checks, 100 simultaneous local ranking requests and the TypeScript suite with hybrid retrieval and plans enabled. Also run `npm test` without the new flags. The generated retrieval set tests exact identifiers and skill combinations. It cannot establish real-world answer accuracy.

For opt-in external judgments, use a separate environment with a compatible RAGAS 0.3.x or DeepEval 3.x installation and its judge credentials. Supply only records approved for transfer in JSONL with question, answer and contexts (array of strings). Run `python ai/evaluate.py --judge ragas --approved-data PATH` or replace ragas with deepeval. The gate is mean faithfulness of at least 0.85. Judge calls may cost money.

For offline experiments install PyTorch, transformers, PEFT and accelerate separately. Use `python ai/train_adapter.py --model LOCAL_MODEL_DIR --approved-data FILE.jsonl --output ai/adapters/run1` with consented prompt and completion pairs. Optional `--qlora` requires CUDA and bitsandbytes. The script writes a new adapter only. Test it against held-out examples before serving it. No training data or weights are included.

## Rollback

Unset CF_* and VITE_CF_* options on the API, workers and web build, restart them and stop the Python service. Existing saved plans remain hidden on their matches and are removed when those matches are deleted. No collection migration is required. To revert opt-in chunking, reimport affected documents with the flag off.
