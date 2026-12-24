#!/bin/sh
# Run from the repository root after npm ci and installing ai/requirements.txt.
set -eu
: "${TEST_MONGODB_URI:?Use a disposable MongoDB}"
: "${TEST_REDIS_URL:?Use a disposable Redis}"
export CF_AI_SECRET="$(python -c 'import secrets; print(secrets.token_hex(32))')"
export CF_AI_URL=http://127.0.0.1:8901 CF_PLANS=1 CF_TEST_LAB=1 CF_HYBRID=1
unset CF_PROVIDERS CF_ENCODER CF_RERANKER CF_MODERATION_KEY CF_GRAPH CF_TRACE CF_GATEWAY CF_AGENTS CF_RESEARCH CF_VERIFY_CLAIMS CF_REWRITE CF_SEMANTIC_CHUNKS
python -m pytest -q ai
python ai/evaluate.py
python -m uvicorn app:app --app-dir ai --port 8901 --no-access-log &
pid=$!
trap 'kill "$pid" || true' EXIT
curl -fsS --retry 15 --retry-connrefused --retry-delay 1 -H "Authorization: Bearer $CF_AI_SECRET" "$CF_AI_URL/health"
python ai/smoke_load.py
npm test -- --maxWorkers=2
