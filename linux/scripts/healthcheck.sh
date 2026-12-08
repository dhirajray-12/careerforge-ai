#!/usr/bin/env bash
set -euo pipefail

origin=${1:-http://127.0.0.1:5000}
attempts=${2:-30}
[[ $origin =~ ^https://[a-zA-Z0-9.-]+$ || $origin == http://127.0.0.1:5000 ]] || {
  echo "Use the public HTTPS origin or leave it unset for the local API." >&2
  exit 2
}
[[ $attempts =~ ^[1-9][0-9]{0,2}$ ]] || exit 2

for (( attempt=1; attempt<=attempts; attempt++ )); do
  if curl --fail --silent --max-time 4 "$origin/api/v1/health/ready" |
     node -e 'try {const body = JSON.parse(require("node:fs").readFileSync(0,"utf8")); if(body.status !== "ready") process.exitCode = 1;} catch {process.exitCode = 1;}'; then
    echo "CareerForge ready at $origin"
    exit 0
  fi
  if (( attempt < attempts )); then sleep 2; fi
done
echo "CareerForge readiness failed at $origin" >&2
exit 1
