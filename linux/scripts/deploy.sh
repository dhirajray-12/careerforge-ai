#!/usr/bin/env bash
set -euo pipefail
umask 022

fail() { echo "$*" >&2; exit 1; }
[[ $# == 2 ]] || fail "Usage: deploy.sh deploy|rollback GIT_REVISION"
mode=$1
[[ $mode == deploy || $mode == rollback ]] || fail "Unknown operation: $mode"
(( EUID != 0 )) || fail "Run deployment as the application user."
scripts=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(realpath -e -- "${CAREERFORGE_ROOT:-/var/www/careerforge-ai}")
export CAREERFORGE_ROOT="$root"
export PM2_HOME="$root/shared/pm2"
repository=${CAREERFORGE_REPOSITORY:-$(git -C "$scripts" rev-parse --show-toplevel)}
release_id=$(git -C "$repository" rev-parse --verify --end-of-options "$2^{commit}")
[[ $release_id =~ ^[a-f0-9]{40}$ ]] || fail "Expected a full Git commit ID."
release="$root/releases/$release_id"
[[ $(node -p 'process.versions.node.split(".")[0]') == 24 ]] || fail "Node.js 24 is required."
[[ -r "$root/shared/.env" ]] || fail "Missing shared/.env."

exec 9>"$root/shared/deploy.lock"
flock -n 9 || fail "Another deployment is running."

previous=""
if [[ -L "$root/current" ]]; then
  previous=$(realpath -e -- "$root/current")
  [[ $previous == "$root"/releases/* && -f "$previous/.complete" ]] || fail "Invalid current release."
elif [[ -e "$root/current" ]]; then
  fail "The current path must be a release symlink."
fi

stage=""
link=""
trap '
  [[ -z $link ]] || rm -f -- "$link"
  [[ -z $stage ]] || rm -rf -- "$stage"
' EXIT

if [[ ! -f "$release/.complete" ]]; then
  [[ $mode == deploy && ! -e $release ]] || fail "Release unavailable or incomplete: $release_id"
  stage=$(mktemp -d "$root/releases/.build.XXXXXXXX")
  git -C "$repository" archive --format=tar "$release_id" | tar -xf - -C "$stage"
  (
    cd "$stage"
    npm ci --include=dev
    VITE_API_BASE_URL=/api/v1 npm run build
    test -s frontend/dist/index.html
    test -s backend/dist/server.js
    npm prune --omit=dev
    touch .complete
  )
  chmod 0755 "$stage"
  mv -T -- "$stage" "$release"
  stage=""
fi
(
  cd "$release"
  NODE_ENV=production PORT=5000 PROCESS_ROLE=api PROCESS_RELEASE="$release_id" \
    node --env-file="$root/shared/.env" --input-type=module -e \
    'import { parseSettings } from "./backend/dist/config/env.js"; parseSettings(process.env);'
)
# Keep content-hashed chunks available for browser tabs opened before a release.
rsync --archive --ignore-existing -- "$release/frontend/dist/assets/" "$root/shared/assets/"

switch_to() {
  link="$root/.current.$BASHPID"
  ln -s -- "$1" "$link" && mv -Tf -- "$link" "$root/current" || return 1
  link=""
}

activate() {
  switch_to "$1" &&
    pm2 startOrReload "$1/linux/pm2/ecosystem.config.cjs" --update-env &&
    bash "$scripts/healthcheck.sh" &&
    pm2 save
}

if activate "$release"; then
  echo "Active CareerForge release: $release_id"
  exit 0
fi

echo "Activation failed for $release_id." >&2
if [[ -n $previous ]]; then
  activate "$previous" || fail "Automatic recovery failed. Inspect PM2 and the shared logs."
  fail "Restored the previous healthy release."
fi
if [[ $(readlink -- "$root/current" 2>/dev/null || true) == "$release" ]]; then
  rm -- "$root/current"
fi
pm2 delete careerforge-api careerforge-worker || true
fail "Initial activation failed. Inspect PM2 and the shared logs."
