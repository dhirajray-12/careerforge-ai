#!/usr/bin/env bash
set -euo pipefail
umask 077

[[ $# == 3 ]] || { echo "Usage: backup.sh DATABASE MONGODUMP_CONFIG AGE_RECIPIENTS_FILE" >&2; exit 2; }
db=$1
[[ $db =~ ^[a-zA-Z0-9_-]{1,48}$ && -r $2 && -s $3 ]] || exit 2
root=$(realpath -e -- "${CAREERFORGE_ROOT:-/var/www/careerforge-ai}")
part=$(mktemp "$root/backups/.mongo.XXXXXXXX")
trap 'rm -f -- "$part"' EXIT
target="$root/backups/$db-$(date -u +%Y%m%dT%H%M%SZ)-${part##*.}.archive.gz.age"
mongodump --quiet --config="$2" --db="$db" --gzip --archive | age --recipients-file "$3" > "$part"
[[ -s $part ]] || exit 1
mv -T -- "$part" "$target"
printf '%s\n' "$target"
