#!/usr/bin/env bash
set -euo pipefail

linux=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
temporary=$(mktemp -d)
trap 'rm -rf -- "$temporary"' EXIT
export CAREERFORGE_ROOT="$temporary/root"
export CAREERFORGE_REPOSITORY="$temporary/repository"
mkdir -p "$CAREERFORGE_ROOT/releases" "$CAREERFORGE_ROOT/shared/assets" "$temporary/bin"
touch "$CAREERFORGE_ROOT/shared/.env"
git init --quiet "$CAREERFORGE_REPOSITORY"
cd "$CAREERFORGE_REPOSITORY"
git config user.name "CareerForge verification"
git config user.email "release-fixture@example.test"
printf '%s\n' '{"type":"module"}' > package.json

cat > "$temporary/bin/npm" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
if [[ $1 == run && $2 == build ]]; then
  mkdir -p frontend/dist/assets backend/dist/config
  cp label frontend/dist/index.html
  cp label "frontend/dist/assets/$(cat label).js"
  printf 'export const parseSettings = () => ({});\n' > backend/dist/config/env.js
  printf '// fixture\n' > backend/dist/server.js
fi
EOF
cat > "$temporary/bin/pm2" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
if [[ $1 == startOrReload ]]; then
  [[ ! -e "$CAREERFORGE_ROOT/current/reject" ]]
fi
EOF
cat > "$temporary/bin/curl" <<'EOF'
#!/usr/bin/env bash
printf '{"status":"ready"}'
EOF
chmod +x "$temporary/bin/"*
export PATH="$temporary/bin:$PATH"

commit() {
  printf '%s\n' "$1" > label
  git add .
  git commit --quiet -m "$1"
  git rev-parse HEAD
}

initial=$(commit initial)
candidate=$(commit candidate)
touch reject
broken=$(commit broken)
bash "$linux/scripts/deploy.sh" deploy "$initial"
bash "$linux/scripts/deploy.sh" deploy "$candidate"
[[ $(readlink "$CAREERFORGE_ROOT/current") == "$CAREERFORGE_ROOT/releases/$candidate" ]]
[[ -s "$CAREERFORGE_ROOT/shared/assets/initial.js" ]]
if bash "$linux/scripts/deploy.sh" deploy "$broken"; then
  echo "Unhealthy release unexpectedly activated." >&2
  exit 1
fi
[[ $(readlink "$CAREERFORGE_ROOT/current") == "$CAREERFORGE_ROOT/releases/$candidate" ]]
bash "$linux/scripts/deploy.sh" rollback "$initial"
[[ $(readlink "$CAREERFORGE_ROOT/current") == "$CAREERFORGE_ROOT/releases/$initial" ]]
echo "Verified release activation, failed activation recovery, manual rollback, and old asset retention."
