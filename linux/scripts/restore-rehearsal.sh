#!/usr/bin/env bash
set -euo pipefail
umask 077

[[ $# == 4 ]] || {
  echo "Usage: restore-rehearsal.sh ARCHIVE SOURCE_DB SCRATCH_MONGORESTORE_CONFIG AGE_IDENTITY" >&2
  exit 2
}
[[ -s $1 && $2 =~ ^[a-zA-Z0-9_-]{1,48}$ && -r $3 && -r $4 ]] || exit 2
target="cf_restore_$(date -u +%Y%m%d%H%M%S)_$(openssl rand -hex 4)"
staged=$(mktemp)
trap 'rm -f -- "$staged"' EXIT
# Authenticate the complete encrypted archive before writing any collections.
age --decrypt --identity "$4" "$1" > "$staged"
mongorestore --config="$3" --archive="$staged" --gzip --stopOnError \
  --nsInclude="$2.*" --nsFrom="$2.*" --nsTo="$target.*"
echo "Rehearsal namespace: $target"
