#!/usr/bin/env bash
set -euo pipefail
umask 077

linux=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
temporary=$(mktemp -d)
trap 'rm -rf -- "$temporary"' EXIT
export CAREERFORGE_ROOT="$temporary/root"
export TEST_MONGODB_URI=${TEST_MONGODB_URI:-mongodb://127.0.0.1:27017}
CF_TEST_SOURCE="cf_backup_fixture_$(openssl rand -hex 5)"
export CF_TEST_SOURCE
mkdir -p "$CAREERFORGE_ROOT/backups"
printf 'uri: "%s"\n' "$TEST_MONGODB_URI" > "$temporary/tools.yml"
age-keygen --output "$temporary/key.txt" 2>/dev/null
age-keygen -y "$temporary/key.txt" > "$temporary/recipients.txt"

node --input-type=module -e '
  import mongoose from "mongoose";
  const client = await new mongoose.mongo.MongoClient(process.env.TEST_MONGODB_URI).connect();
  try {
    await client.db(process.env.CF_TEST_SOURCE).collection("fixture").insertOne({ marker: "CareerForge recovery" });
  } finally { await client.close(); }
'
archive=$(bash "$linux/scripts/backup.sh" "$CF_TEST_SOURCE" "$temporary/tools.yml" "$temporary/recipients.txt")
result=$(bash "$linux/scripts/restore-rehearsal.sh" "$archive" "$CF_TEST_SOURCE" "$temporary/tools.yml" "$temporary/key.txt")
export CF_TEST_RESTORED=${result##*: }
[[ $CF_TEST_RESTORED =~ ^cf_restore_[0-9]{14}_[a-f0-9]{8}$ ]] || exit 1
node --input-type=module -e '
  import assert from "node:assert/strict";
  import mongoose from "mongoose";
  const client = await new mongoose.mongo.MongoClient(process.env.TEST_MONGODB_URI).connect();
  try {
    const source = client.db(process.env.CF_TEST_SOURCE);
    const restored = client.db(process.env.CF_TEST_RESTORED);
    assert.equal((await source.collection("fixture").findOne()).marker, "CareerForge recovery");
    assert.equal((await restored.collection("fixture").findOne()).marker, "CareerForge recovery");
    await restored.dropDatabase();
    await source.dropDatabase();
  } finally { await client.close(); }
'
echo "Verified encrypted backup and scratch namespace restore."
