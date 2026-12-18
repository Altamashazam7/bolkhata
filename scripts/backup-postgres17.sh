#!/usr/bin/env bash
set -Eeuo pipefail
set +x
umask 077

fail() {
  printf 'backup-postgres17: %s\n' "$1" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Usage:
  scripts/backup-postgres17.sh \
    --host HOST --port PORT --database DATABASE --username USER \
    --password-file ABSOLUTE_OWNER_ONLY_FILE \
    --output-dir ABSOLUTE_MOUNTED_GOCRYPTFS_DIRECTORY \
    --owner-approved-destination ABSOLUTE_MOUNTED_GOCRYPTFS_DIRECTORY \
    --confirm-protected-destination \
    [--sslrootcert ABSOLUTE_CA_FILE]

Optional:
  --image IMAGE (default: public.ecr.aws/supabase/postgres:17.12.0.002)
  --sslmode MODE (default: require)

This tool performs direct PostgreSQL 17 pg_dump/pg_dumpall from the
verified PostgreSQL 17.12 image. It does not invoke Supabase CLI.
EOF
}

HOST=""
PORT="5432"
DATABASE=""
USERNAME=""
PASSWORD_FILE=""
OUTPUT_DIR=""
OWNER_APPROVED_DESTINATION=""
DESTINATION_APPROVED=0
IMAGE="${POSTGRES17_BACKUP_IMAGE:-public.ecr.aws/supabase/postgres:17.12.0.002}"
SSLMODE="${PGSSLMODE:-require}"
SSLROOTCERT=""

while (($#)); do
  case "$1" in
    --host) (($# >= 2)) || fail "--host requires a value"; HOST="$2"; shift 2 ;;
    --port) (($# >= 2)) || fail "--port requires a value"; PORT="$2"; shift 2 ;;
    --database) (($# >= 2)) || fail "--database requires a value"; DATABASE="$2"; shift 2 ;;
    --username) (($# >= 2)) || fail "--username requires a value"; USERNAME="$2"; shift 2 ;;
    --password-file) (($# >= 2)) || fail "--password-file requires a value"; PASSWORD_FILE="$2"; shift 2 ;;
    --output-dir) (($# >= 2)) || fail "--output-dir requires a value"; OUTPUT_DIR="$2"; shift 2 ;;
    --owner-approved-destination) (($# >= 2)) || fail "--owner-approved-destination requires a value"; OWNER_APPROVED_DESTINATION="$2"; shift 2 ;;
    --confirm-protected-destination) DESTINATION_APPROVED=1; shift ;;
    --image) (($# >= 2)) || fail "--image requires a value"; IMAGE="$2"; shift 2 ;;
    --sslmode) (($# >= 2)) || fail "--sslmode requires a value"; SSLMODE="$2"; shift 2 ;;
    --sslrootcert) (($# >= 2)) || fail "--sslrootcert requires a value"; SSLROOTCERT="$2"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) fail "unknown option: $1" ;;
  esac
done

[[ -n "$HOST" && -n "$DATABASE" && -n "$USERNAME" ]] ||
  fail "host, database and username are required"
[[ "$PORT" =~ ^[0-9]+$ ]] || fail "port must be numeric"
[[ "$SSLMODE" =~ ^(disable|allow|prefer|require|verify-ca|verify-full)$ ]] ||
  fail "unsupported sslmode"
case "$HOST" in
  localhost|127.*|::1)
    ;;
  *)
  [[ "$SSLMODE" == "verify-full" ]] ||
    fail "production/non-loopback connections require sslmode verify-full"
  ;;
esac
if [[ "$SSLMODE" =~ ^(verify-ca|verify-full)$ ]]; then
  [[ -n "$SSLROOTCERT" && "$SSLROOTCERT" == /* && -f "$SSLROOTCERT" && ! -L "$SSLROOTCERT" ]] ||
  fail "sslmode $SSLMODE requires an absolute, regular, non-symlink --sslrootcert file"
  [[ "$(stat -c '%u' -- "$SSLROOTCERT")" == "$(id -u)" ]] ||
  fail "TLS CA file must be owned by the current user"
  (( (8#$(stat -c '%a' -- "$SSLROOTCERT") & 077) == 0 )) ||
  fail "TLS CA file must not grant group or other permissions"
  SSLROOTCERT="$(realpath -e -- "$SSLROOTCERT")"
fi
[[ -n "$OUTPUT_DIR" && "$OUTPUT_DIR" == /* ]] ||
  fail "--output-dir must be absolute"
((DESTINATION_APPROVED == 1)) ||
  fail "--confirm-protected-destination is required"
[[ -n "$OWNER_APPROVED_DESTINATION" && "$OWNER_APPROVED_DESTINATION" == "$OUTPUT_DIR" ]] ||
  fail "--owner-approved-destination must exactly match --output-dir"
[[ -d "$OUTPUT_DIR" ]] || fail "--output-dir must already exist"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
REPO_ROOT="$(git -C "$SCRIPT_DIR/.." rev-parse --show-toplevel 2>/dev/null)" ||
  fail "could not determine repository root"
REPO_ROOT="$(realpath -e -- "$REPO_ROOT")"
OUTPUT_DIR="$(realpath -e -- "$OUTPUT_DIR")"
case "$OUTPUT_DIR" in
  "$REPO_ROOT"|"$REPO_ROOT"/*)
    fail "backup output must be outside the Git repository"
    ;;
esac

for tool in docker findmnt realpath stat sha256sum date mkdir chmod mktemp cp; do
  command -v "$tool" >/dev/null 2>&1 || fail "required tool not found: $tool"
done

mount_type="$(findmnt -T "$OUTPUT_DIR" -n -o FSTYPE 2>/dev/null)" ||
  fail "could not verify --output-dir mount"
[[ "$mount_type" == "fuse.gocryptfs" ]] ||
  fail "--output-dir must be a mounted gocryptfs destination"
[[ "$(stat -c '%u' -- "$OUTPUT_DIR")" == "$(id -u)" ]] ||
  fail "output directory must be owned by the current user"
(( (8#$(stat -c '%a' -- "$OUTPUT_DIR") & 077) == 0 )) ||
  fail "output directory must not grant group or other permissions"

[[ -n "$PASSWORD_FILE" && "$PASSWORD_FILE" == /* && -f "$PASSWORD_FILE" && ! -L "$PASSWORD_FILE" ]] ||
  fail "password file must be absolute, regular and non-symlink"
PASSWORD_FILE="$(realpath -e -- "$PASSWORD_FILE")"
case "$PASSWORD_FILE" in
  "$REPO_ROOT"|"$REPO_ROOT"/*)
    fail "password file must be outside the Git repository"
    ;;
esac
[[ "$(stat -c '%u' -- "$PASSWORD_FILE")" == "$(id -u)" ]] ||
  fail "password file must be owned by the current user"
(( (8#$(stat -c '%a' -- "$PASSWORD_FILE") & 077) == 0 )) ||
  fail "password file must not grant group or other permissions"
[[ -s "$PASSWORD_FILE" && "$(wc -l <"$PASSWORD_FILE")" -ge 1 ]] ||
  fail "password file is empty"

docker image inspect "$IMAGE" >/dev/null 2>&1 ||
  fail "PostgreSQL 17 image is unavailable locally: $IMAGE"
docker run --rm "$IMAGE" pg_dump --version
docker run --rm "$IMAGE" pg_dumpall --version

RUN_ID="$(date -u '+%Y%m%dT%H%M%SZ')-$$"
RUN_DIR="$OUTPUT_DIR/bolkhata-postgres17-$RUN_ID"
[[ ! -e "$RUN_DIR" ]] || fail "refusing to overwrite existing output"
mkdir -m 700 -- "$RUN_DIR" || fail "could not create output directory"
CREATED_DIR=1
COMPLETE=0

cleanup() {
  status=$?
  trap - EXIT
  if ((status != 0 && CREATED_DIR == 1 && COMPLETE == 0)); then
    case "$RUN_DIR" in
      "$OUTPUT_DIR"/bolkhata-postgres17-*)
        rm -rf -- "$RUN_DIR"
        ;;
    esac
  fi
  exit "$status"
}
trap cleanup EXIT

docker_run=(docker run --rm --network host
  -e PGHOST="$HOST"
  -e PGPORT="$PORT"
  -e PGDATABASE="$DATABASE"
  -e PGUSER="$USERNAME"
  -e PGSSLMODE="$SSLMODE"
  -v "$PASSWORD_FILE:/run/secrets/db-password:ro")
if [[ -n "$SSLROOTCERT" ]]; then
  docker_run+=(-e PGSSLROOTCERT=/run/tls/root.crt -v "$SSLROOTCERT:/run/tls/root.crt:ro")
fi

"${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec pg_dumpall "$@"' pg_dumpall \
  --roles-only --no-role-passwords --no-comments >"$RUN_DIR/roles.sql" ||
  fail "direct PostgreSQL 17 roles dump failed"
"${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec pg_dump "$@"' pg_dump \
  --format=custom >"$RUN_DIR/database.full.dump" ||
  fail "direct PostgreSQL 17 full dump failed"
"${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec pg_dump "$@"' pg_dump \
  --format=custom --schema=public >"$RUN_DIR/public.dump" ||
  fail "direct PostgreSQL 17 public dump failed"
"${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec pg_dump "$@"' pg_dump \
  --format=plain --schema-only --schema=public >"$RUN_DIR/public-schema.sql" ||
  fail "direct PostgreSQL 17 public schema dump failed"
"${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec pg_dump "$@"' pg_dump \
  --format=plain --data-only --schema=public >"$RUN_DIR/public-data.sql" ||
  fail "direct PostgreSQL 17 public data dump failed"

migration_present="$("${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; psql -tAc "select 1 from pg_namespace where nspname = '"'"'supabase_migrations'"'"'"' 2>/dev/null | tr -d '[:space:]')" ||
  fail "could not query migration-history schema"
if [[ "$migration_present" == "1" ]]; then
  "${docker_run[@]}" "$IMAGE" bash -c 'export PGPASSWORD="$(cat /run/secrets/db-password)"; exec pg_dump "$@"' pg_dump \
    --format=custom --schema=supabase_migrations >"$RUN_DIR/migration-history.dump" ||
    fail "direct PostgreSQL 17 migration-history dump failed"
fi

for file in "$RUN_DIR"/*; do
  [[ -s "$file" ]] || fail "direct dump produced an empty file: $(basename -- "$file")"
  chmod 600 -- "$file"
done

(
  cd -- "$RUN_DIR"
  sha256sum ./* >SHA256SUMS
  sha256sum --check SHA256SUMS >/dev/null
)
chmod 600 -- "$RUN_DIR/SHA256SUMS"

COMPLETE=1
printf 'Direct PostgreSQL 17 backup bundle created: %s\n' "$RUN_DIR"
