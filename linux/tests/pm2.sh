#!/usr/bin/env bash
set -euo pipefail
umask 077

repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
temporary=$(mktemp -d)
export CAREERFORGE_ROOT="$temporary/root"
export PM2_HOME="$CAREERFORGE_ROOT/shared/pm2"
npm install --no-save --prefix "$temporary" pm2@7.1.4
pm2="$temporary/node_modules/.bin/pm2"
trap '
  "$pm2" kill >/dev/null 2>&1 || true
  rm -rf -- "$temporary"
' EXIT

release="$CAREERFORGE_ROOT/releases/fixture"
mkdir -p "$release/linux/pm2" "$CAREERFORGE_ROOT/shared/logs"
cp -- "$repo/linux/pm2/ecosystem.config.cjs" "$release/linux/pm2/"
ln -s "$repo/backend" "$release/backend"
ln -s "$release" "$CAREERFORGE_ROOT/current"
{
  printf 'FRONTEND_URL=https://careerforge.test\n'
  printf 'MONGODB_URI=%s\nREDIS_URL=%s\n' "$TEST_MONGODB_URI" "$TEST_REDIS_URL"
  printf 'JWT_ACCESS_SECRET=%s\nJWT_REFRESH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)"
} > "$CAREERFORGE_ROOT/shared/.env"
"$pm2" start "$release/linux/pm2/ecosystem.config.cjs"
bash "$repo/linux/scripts/healthcheck.sh"
"$pm2" jlist | node -e '
  const assert = require("node:assert/strict");
  const processes = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  assert.deepEqual(processes.map((entry) => [entry.name, entry.pm2_env.status]).sort(),
    [["careerforge-api", "online"], ["careerforge-worker", "online"]]);
'
echo "Verified the PM2 ecosystem and readiness of both processes."
