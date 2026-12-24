#!/usr/bin/env bash
set -euo pipefail
# Wait for the private database services before starting the API.
node --input-type=module -e '
import mongoose from "./backend/node_modules/mongoose/index.js";
' 2>/dev/null || true
for i in $(seq 1 12); do
  PORT=5000 node backend/dist/server.js &
  api=$!
  for j in $(seq 1 55); do
    if ! kill -0 "$api" 2>/dev/null; then break; fi
    if node -e "fetch('http://127.0.0.1:5000/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
      ready=1
      break
    fi
    sleep 1
  done
  if [ "${ready:-0}" = 1 ]; then break; fi
  kill "$api" 2>/dev/null || true
  wait "$api" 2>/dev/null || true
  sleep 3
done
if [ "${ready:-0}" != 1 ]; then exit 1; fi
python -m uvicorn app:app --app-dir ai --host 127.0.0.1 --port 8901 &
ai=$!
nginx -g 'daemon off;' &
proxy=$!
trap 'kill "$api" "$ai" "$proxy" 2>/dev/null || true; wait || true' EXIT
trap 'exit 0' TERM INT
wait -n "$api" "$ai" "$proxy"
exit 1
