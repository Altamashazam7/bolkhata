#!/usr/bin/env bash
set -Eeuo pipefail
set +x
umask 077

usage() {
  cat <<'EOF'
Usage:
  scripts/backup-supabase.sh \
    --source-ref PROJECT_REF \
    --confirm-source-ref PROJECT_REF \
    --output-dir ABSOLUTE_ENCRYPTED_DIRECTORY \
    --confirm-protected-destination \
    --authorize-production-export \
    --acknowledge-cli-password-argv

Required environment:
  SUPABASE_DB_PASSWORD_FILE  Owner-only file containing one database password line.

Optional environment:
  EXPECTED_POSTGRES_MAJOR    PostgreSQL client major version (default: 17).
  SUPABASE_BIN               Supabase CLI executable (default: supabase, then pinned npx).
  PG_DUMP_BIN                pg_dump executable (default: pg_dump).
  PG_RESTORE_BIN             pg_restore executable (default: pg_restore).

This exports database data. It does not configure or restore a project.
EOF
}

fail() {
  printf 'backup-supabase: %s\n' "$1" >&2
  exit 1
}

SOURCE_REF=""
CONFIRM_SOURCE_REF=""
OUTPUT_DIR=""
DESTINATION_APPROVED=0
PASSWORD_ARGV_ACK=0
PRODUCTION_EXPORT_AUTHORIZED=0

while (($#)); do
  case "$1" in
    --source-ref)
      (($# >= 2)) || fail "--source-ref requires a value"
      SOURCE_REF="$2"
      shift 2
      ;;
    --confirm-source-ref)
      (($# >= 2)) || fail "--confirm-source-ref requires a value"
      CONFIRM_SOURCE_REF="$2"
      shift 2
      ;;
    --output-dir)
      (($# >= 2)) || fail "--output-dir requires a value"
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --confirm-protected-destination)
      DESTINATION_APPROVED=1
      shift
      ;;
    --acknowledge-cli-password-argv)
      PASSWORD_ARGV_ACK=1
      shift
      ;;
    --authorize-production-export)
      PRODUCTION_EXPORT_AUTHORIZED=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      fail "unknown option: $1"
      ;;
  esac
done

[[ "$SOURCE_REF" =~ ^[a-z0-9]{20}$ ]] || fail "a 20-character project reference is required"
[[ "$CONFIRM_SOURCE_REF" == "$SOURCE_REF" ]] || fail "confirm the source by repeating its exact project reference"
if [[ "$SOURCE_REF" == "dvsbzggrzedlamzbduuq" ]]; then
  ((PRODUCTION_EXPORT_AUTHORIZED == 1)) ||
    fail "production export requires the separate --authorize-production-export confirmation"
fi
[[ -n "$OUTPUT_DIR" && "$OUTPUT_DIR" == /* ]] || fail "--output-dir must be an absolute path"
((DESTINATION_APPROVED == 1)) || fail "confirm that the output location is approved and encrypted"
((PASSWORD_ARGV_ACK == 1)) || fail "acknowledge that this CLI version briefly receives the password as an argument"
[[ -d "$OUTPUT_DIR" ]] || fail "--output-dir must already exist"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
REPO_ROOT="$(git -C "$SCRIPT_DIR/.." rev-parse --show-toplevel 2>/dev/null)" ||
  fail "could not determine the repository root"
REPO_ROOT="$(realpath -e -- "$REPO_ROOT")"
OUTPUT_DIR="$(realpath -e -- "$OUTPUT_DIR")"
case "$OUTPUT_DIR" in
  "$REPO_ROOT"|"$REPO_ROOT"/*)
    fail "backup output must be outside the Git repository"
    ;;
esac

PASSWORD_FILE="${SUPABASE_DB_PASSWORD_FILE:-}"
[[ -n "$PASSWORD_FILE" && "$PASSWORD_FILE" == /* && -f "$PASSWORD_FILE" && ! -L "$PASSWORD_FILE" ]] ||
  fail "SUPABASE_DB_PASSWORD_FILE must name an absolute, regular, non-symlink secret file"
PASSWORD_FILE="$(realpath -e -- "$PASSWORD_FILE")"
case "$PASSWORD_FILE" in
  "$REPO_ROOT"|"$REPO_ROOT"/*)
    fail "the database password file must be outside the Git repository"
    ;;
esac
PASSWORD_OWNER="$(stat -c '%u' -- "$PASSWORD_FILE")"
PASSWORD_MODE="$(stat -c '%a' -- "$PASSWORD_FILE")"
[[ "$PASSWORD_OWNER" == "$(id -u)" ]] || fail "the password file must be owned by the current user"
if (( (8#$PASSWORD_MODE & 077) != 0 )); then
  fail "the password file must not grant group or other permissions"
fi
DB_PASSWORD="$(<"$PASSWORD_FILE")"
[[ -n "$DB_PASSWORD" && "$DB_PASSWORD" != *$'\n'* ]] ||
  fail "the password file must contain one non-empty line"

EXPECTED_POSTGRES_MAJOR="${EXPECTED_POSTGRES_MAJOR:-17}"
[[ "$EXPECTED_POSTGRES_MAJOR" =~ ^[0-9]+$ ]] || fail "EXPECTED_POSTGRES_MAJOR must be numeric"
PG_DUMP_BIN="${PG_DUMP_BIN:-pg_dump}"
PG_RESTORE_BIN="${PG_RESTORE_BIN:-pg_restore}"

for tool in git realpath stat sha256sum python3 docker date sed find sort xargs chmod mkdir id cat findmnt; do
  command -v "$tool" >/dev/null 2>&1 || fail "required tool not found: $tool"
done
command -v "$PG_DUMP_BIN" >/dev/null 2>&1 || fail "required tool not found: $PG_DUMP_BIN"
command -v "$PG_RESTORE_BIN" >/dev/null 2>&1 || fail "required tool not found: $PG_RESTORE_BIN"
docker info --format '{{.ServerVersion}}' >/dev/null 2>&1 || fail "Docker daemon is unavailable"

pg_dump_version="$("$PG_DUMP_BIN" --version 2>/dev/null)" ||
  fail "could not read pg_dump version"
pg_restore_version="$("$PG_RESTORE_BIN" --version 2>/dev/null)" ||
  fail "could not read pg_restore version"
pg_dump_major="$(printf '%s\n' "$pg_dump_version" | sed -nE 's/.*PostgreSQL\) ([0-9]+)(\..*)?/\1/p')"
pg_restore_major="$(printf '%s\n' "$pg_restore_version" | sed -nE 's/.*PostgreSQL\) ([0-9]+)(\..*)?/\1/p')"
# These checks validate only the configured host tools. Supabase CLI performs
# the remote export and may use its own/containerized pg_dump implementation;
# a successful host version check or version-only wrapper is not proof of the
# PostgreSQL major used by that remote export.
[[ "$pg_dump_major" == "$EXPECTED_POSTGRES_MAJOR" ]] ||
  fail "pg_dump major version must match expected PostgreSQL $EXPECTED_POSTGRES_MAJOR"
[[ "$pg_restore_major" == "$EXPECTED_POSTGRES_MAJOR" ]] ||
  fail "pg_restore major version must match expected PostgreSQL $EXPECTED_POSTGRES_MAJOR"

mount_type="$(findmnt -T "$OUTPUT_DIR" -n -o FSTYPE 2>/dev/null)" ||
  fail "could not verify that --output-dir is mounted"
[[ "$mount_type" == "fuse.gocryptfs" ]] ||
  fail "--output-dir must be a mounted gocryptfs destination"

if [[ -n "${SUPABASE_BIN:-}" ]]; then
  SUPABASE_CMD=("$SUPABASE_BIN")
elif command -v supabase >/dev/null 2>&1; then
  SUPABASE_CMD=(supabase)
elif command -v npx >/dev/null 2>&1; then
  SUPABASE_CMD=(npx --yes supabase@3.7.0)
else
  fail "Supabase CLI not found; install it or set SUPABASE_BIN"
fi
supabase_version="$("${SUPABASE_CMD[@]}" --version 2>/dev/null)" ||
  fail "could not run the Supabase CLI"
[[ "$supabase_version" =~ ^3\. ]] || fail "Supabase CLI major version 3 is required"

RUN_ID="$(date -u '+%Y%m%dT%H%M%SZ')-$$"
RUN_DIR="$OUTPUT_DIR/bolkhata-db-backup-$SOURCE_REF-$RUN_ID"
[[ ! -e "$RUN_DIR" ]] || fail "refusing to overwrite an existing backup directory"
mkdir -m 700 -- "$RUN_DIR" || fail "could not create the backup directory"
CREATED_DIR=1
COMPLETE=0

cleanup() {
  status=$?
  trap - EXIT
  unset DB_PASSWORD
  if ((status != 0 && CREATED_DIR == 1 && COMPLETE == 0)); then
    case "$RUN_DIR" in
      "$OUTPUT_DIR"/bolkhata-db-backup-"$SOURCE_REF"-*)
        rm -rf -- "$RUN_DIR"
        ;;
      *)
        printf 'backup-supabase: refusing unexpected cleanup path\n' >&2
        ;;
    esac
    printf 'backup-supabase: incomplete protected output removed; exit status %s\n' "$status" >&2
  fi
  exit "$status"
}
trap cleanup EXIT

run_dump() {
  local label="$1"
  local filename="$2"
  shift 2
  local status=0
  # Remote dump uses CLI 3.x. The database password is necessarily an argv
  # value for this CLI mode, so this host must be dedicated/single-user.
  # Suppressed CLI output prevents routine credential/log disclosure, but
  # cannot sanitize a process table or externally enabled debug logging.
  if "${SUPABASE_CMD[@]}" db dump \
    --remote="$SOURCE_REF" \
    --password "$DB_PASSWORD" \
    --file "$RUN_DIR/$filename" \
    "$@" >/dev/null 2>&1; then
    [[ -s "$RUN_DIR/$filename" ]] || fail "$label dump returned an empty file"
    printf 'Captured %s\n' "$label"
  else
    status=$?
    fail "$label dump failed (Supabase CLI exit $status; CLI output suppressed)"
  fi
}

BASELINE_SQL="$RUN_DIR/.source-baseline.sql"
cat >"$BASELINE_SQL" <<'SQL'
select jsonb_build_object(
  'captured_at', clock_timestamp(),
  'server_version', current_setting('server_version'),
  'counts', jsonb_build_object(
    'customers', (select count(*) from public.customers),
    'transactions', (select count(*) from public.transactions),
    'messages', (select count(*) from public.messages),
    'customer_aliases', (select count(*) from public.customer_aliases),
    'customer_match_audit', (select count(*) from public.customer_match_audit),
    'transaction_actions', (select count(*) from public.transaction_actions),
    'auth_users', (select count(*) from auth.users),
    'storage_buckets', (select count(*) from storage.buckets),
    'storage_objects', (select count(*) from storage.objects),
    'applied_migration_versions', (select count(*) from supabase_migrations.schema_migrations)
  ),
  'extensions', (
    select coalesce(
      jsonb_agg(jsonb_build_object('name', extname, 'version', extversion) order by extname),
      '[]'::jsonb
    )
    from pg_extension
    where extname <> 'plpgsql'
  )
) as backup_manifest;
SQL

if "${SUPABASE_CMD[@]}" db query \
  --remote="$SOURCE_REF" \
  --read-only \
  --output-format json \
  --file "$BASELINE_SQL" >"$RUN_DIR/source-baseline.json" 2>/dev/null; then
  rm -f -- "$BASELINE_SQL"
else
  fail "read-only source baseline query failed; CLI output suppressed"
fi

storage_state="$(python3 - "$RUN_DIR/source-baseline.json" 2>/dev/null <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    payload = json.load(source)
if isinstance(payload, list):
    if len(payload) != 1:
        raise SystemExit(2)
    payload = payload[0]
manifest = payload.get("backup_manifest")
if not isinstance(manifest, dict) or not isinstance(manifest.get("counts"), dict):
    raise SystemExit(2)
counts = manifest["counts"]
if int(counts["storage_buckets"]) or int(counts["storage_objects"]):
    print("present")
else:
    print("empty")
PY
)" || fail "source baseline JSON was missing expected aggregate fields"
[[ "$storage_state" == "empty" ]] ||
  fail "Storage buckets or objects exist; this bundle does not export Storage files or settings"

run_dump "database roles" roles.sql --role-only
run_dump "public schema" public-schema.sql --schema=public
run_dump "public data" public-data.sql --data-only --schema=public --use-copy
run_dump "Auth schema archive" auth-schema.sql --schema=auth
run_dump "Auth data archive" auth-data.sql --data-only --schema=auth --use-copy
run_dump "Vault schema archive" vault-schema.sql --schema=vault
run_dump "Vault data archive" vault-data.sql --data-only --schema=vault --use-copy
run_dump "migration-history schema" migration-history-schema.sql --schema=supabase_migrations
run_dump "migration-history data" migration-history-data.sql --data-only --schema=supabase_migrations --use-copy

cat >"$RUN_DIR/RESTORE-NOTES.txt" <<'EOF'
Sensitive logical archive. Keep only in the approved encrypted destination.
This bundle is not a Supabase project clone and has not been restore-tested.
Auth and Vault SQL are archival inputs; do not apply them to managed schemas
without a compatible staging rehearsal. Vault ciphertext alone does not include
the project encryption root key. Storage export was refused unless both bucket
and object counts were zero; Storage object bytes are never in this bundle.
Custom role passwords are not included. Reconfigure project settings and keys
separately. See the repository database recovery runbook.
EOF

{
  printf 'source_project_ref=%s\n' "$SOURCE_REF"
  printf 'captured_at_utc=%s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  printf 'supabase_cli=%s\n' "$supabase_version"
  printf 'pg_dump=%s\n' "$pg_dump_version"
  printf 'pg_restore=%s\n' "$pg_restore_version"
  printf 'expected_server_major=%s\n' "$EXPECTED_POSTGRES_MAJOR"
  printf 'source_baseline=source-baseline.json\n'
} >"$RUN_DIR/BUNDLE-MANIFEST.txt"

chmod 600 -- "$RUN_DIR"/*
(
  cd -- "$RUN_DIR"
  find . -maxdepth 1 -type f ! -name SHA256SUMS -print0 |
    sort -z |
    xargs -0 sha256sum >SHA256SUMS
  sha256sum --check SHA256SUMS >/dev/null
)
chmod 600 -- "$RUN_DIR/SHA256SUMS"

COMPLETE=1
unset DB_PASSWORD
printf 'Backup bundle created: %s\n' "$RUN_DIR"
printf 'Checksums verified. Keep the bundle encrypted and test restore in isolation.\n'
