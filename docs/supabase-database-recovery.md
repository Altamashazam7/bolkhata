# Supabase Database Backup and Recovery Runbook

## Safety status

This runbook prepares a logical export and isolated restore. It does not authorize or perform a production export, restore, grant change, or migration. Do not use production customer data until the destination and procedure have been approved.

Current known blockers:

- The project is on the Free plan; managed recoverable backups and PITR are not available.
- The production project has no verified backup or tested restore.
- Production PostgreSQL is 17.12. Host WSL `pg_dump`, `pg_restore`, and `psql` are 18.7. The existing image `public.ecr.aws/supabase/postgres:17.12.0.002` contains PostgreSQL 17.12 tools, but version-only wrappers are not a backup execution proof.
- The backup script's host tools are only used for version checks and restore-tool checks; remote database export is delegated to Supabase CLI 3.7.0. Supabase CLI's actual remote pg_dump implementation and bundled/container/host binary selection must be independently verified for the chosen connection method. The script cannot prove which PostgreSQL major the CLI used.
- `supabase/config.toml` is absent. The linked project ref is stored by the CLI, but record the target explicitly when exporting.
- The project has Auth users and `supabase_vault` is installed. Auth and Vault dumps are sensitive and are not a substitute for a restore-tested Supabase project clone.
- The script requires an explicitly approved encrypted destination. No destination is configured here.
- A valid CLI access token and project-read permissions are required for `db query`; database-password and access-token requirements are separate.

## Synthetic execution-path findings

The following was verified without a production target:

- A synthetic custom PostgreSQL URL was accepted by CLI 3.7.0 and an actual dump completed against a disposable PostgreSQL 17.12 container.
- A synthetic PostgreSQL 17.12 dump and clean restore, using `--no-owner --no-privileges`, succeeded and restored 2 synthetic customers, 2 synthetic transactions, and 2 synthetic messages.
- gocryptfs 2.6.1 synthetic initialize, mount, write, unmount, remount, decryption and checksum checks passed.
- Synthetic containers and temporary dumps/passphrases were removed.

Not verified: remote Supabase CLI's internal pg_dump binary/container selection and PostgreSQL major for a hosted project ref. Do not infer 17.12 from host 17.12 images or a successful 18.7 host dump. Rehearse and trace the exact CLI/project-ref path before claiming production export readiness.

## Logical export

`scripts/backup-supabase.sh` creates a protected bundle outside the Git repository. It requires:

1. An existing, owner-approved encrypted output directory.
2. The exact source project ref repeated for confirmation.
3. A password file outside the repository, owned by the current user, with mode `0600` or stricter.
4. PostgreSQL 17 `pg_dump` and `pg_restore`, a working Docker daemon, Python 3, and Supabase CLI 3.7.0-compatible tooling.
5. Explicit acknowledgment that this CLI accepts the database password as a short-lived command-line argument. Use a dedicated single-user export host; do not run it in a shared shell.

The script suppresses CLI output to avoid credential leakage, fails on command errors, refuses repository-relative destinations, refuses an existing output bundle, and removes only its own incomplete bundle. It records aggregate source counts, PostgreSQL version, extension names/versions, tool versions, and SHA-256 checksums. It refuses to proceed if Storage buckets or objects exist because this script does not copy Storage files or bucket settings.

The remote dump path is:

1. `supabase db dump --remote=<ref> --password <database-password> --file ...` for roles, public schema/data, Auth schema/data, Vault schema/data, and migration-history schema/data.
2. `supabase db query --remote=<ref> --read-only --output-format json --file ...` for aggregate baseline metadata.

The database password is used as a CLI process argument for dump commands and may be visible to privileged same-host process inspection. The baseline query does not receive `--password`; it uses the CLI access-token/project API/session path. Keep dump and query credentials/profiles separate and do not print either. The script suppresses normal CLI stdout/stderr, but cannot sanitize a shell process table or an already enabled Supabase debug log.

The script's host `pg_dump` and `pg_restore` version checks do not prove the binary used internally by Supabase CLI for remote dumps. A version-only `pg_dump` wrapper is explicitly insufficient. Before production use, run the exact CLI/project-ref export in an approved, isolated rehearsal and trace/record the PostgreSQL major used by the remote dump implementation.

Example after all prerequisites are approved and configured:

```bash
export SUPABASE_DB_PASSWORD_FILE=/secure/secret-store/bolkhata-db-password

scripts/backup-supabase.sh \
  --source-ref "$APPROVED_PROJECT_REF" \
  --confirm-source-ref "$APPROVED_PROJECT_REF" \
  --output-dir /mnt/approved-encrypted-backups \
  --confirm-protected-destination \
  --authorize-production-export \
  --acknowledge-cli-password-argv
```

The command above is a template, not an instruction to run against production now. `--authorize-production-export` is required for this project's production ref, but is not a substitute for separate owner approval. Do not place the password in the command, shell history, a `.env` file, the repository, or logs. The script passes it to Supabase CLI's `--password` option; the argument may be visible to privileged same-host process inspection.

The bundle contains:

- `roles.sql` (custom role passwords are not included; reset login-role passwords after restore).
- Public schema and data, including customers, transactions, messages, aliases, audit history, functions, triggers, indexes, and RLS.
- Auth schema/data archives to preserve Auth-related records and user IDs. Treat them as highly sensitive; do not restore managed Auth schema wholesale without staging verification.
- Vault schema/data archives. These do not contain the project's Vault encryption root key.
- Migration-history schema/data, an aggregate source baseline, tool versions, notes, and `SHA256SUMS`.

The bundle is a logical database archive, not a complete Supabase project clone. It does not contain Storage object bytes, project API keys, Auth provider configuration, SMTP configuration, Edge Functions, Realtime settings, or all dashboard settings. Supabase's documented physical restore-to-new-project flow is preferred when available because it preserves Auth user data and copies the Vault key; project configuration still needs reconfiguration.

## gocryptfs preparation and recovery

The local environment had FUSE and gocryptfs 2.6.1 available. Synthetic initialize/mount/write/unmount/remount/checksum/decryption checks passed. A real destination should be outside the Git repository, owner-only, and on storage that is backed up separately from the passphrase.

gocryptfs uses a password/passphrase to decrypt the on-disk master key. Loss of the passphrase prevents normal decryption; keep an independently protected passphrase recovery copy and, if an approved gocryptfs master-key backup procedure is used, keep the master key separate from the encrypted volume and ciphertext. The master key is sensitive and must not be stored in Git or alongside only the passphrase file. Test recovery from the protected passphrase/master-key copies before production use.

Example synthetic/approved-encrypted mount, with a passphrase file outside Git:

```bash
mkdir -m 700 -p /approved/outside/repo/cipher /approved/outside/repo/plaintext
gocryptfs -init -passfile /protected/outside/repo/passphrase \
  /approved/outside/repo/cipher
gocryptfs -passfile /protected/outside/repo/passphrase \
  /approved/outside/repo/cipher /approved/outside/repo/plaintext
# Copy the completed backup bundle only while mounted.
fusermount3 -u /approved/outside/repo/plaintext
gocryptfs -passfile /protected/outside/repo/passphrase \
  /approved/outside/repo/cipher /approved/outside/repo/plaintext
```

The script cannot prove filesystem encryption. Independently verify that the destination is encrypted and that unmounting makes plaintext unavailable.

The backup script additionally requires `--output-dir` to be the mounted
`fuse.gocryptfs` plaintext filesystem. It does not accept an ordinary directory
or an unmounted gocryptfs mount point.

## Recovery scope

The logical archive prepared by the script covers the application tables,
customer identity, transactions, messages and audit/history tables in the
selected public/application schemas, subject to the exact dump flags and any
hosted-schema restrictions imposed by the selected CLI. Roles, Auth
schema/data, Vault schema/data and `supabase_migrations` schema/data are
attempted separately. RLS policies, functions and triggers are intended to be
included in the relevant schema dumps, but completeness requires a restore
rehearsal and comparison.

Not covered or not guaranteed:

- Supabase Auth is not a complete project restore; provider configuration,
  SMTP settings, MFA/configuration state and service keys require separate
  approved procedures.
- Vault logical content is not usable without the matching project encryption
  root key and must not be treated as independently recoverable.
- Storage object bytes, bucket settings, Edge Functions, Realtime, API keys,
  dashboard/project configuration and migration/deployment settings are
  excluded.
- Extensions, extension objects and migration history require version and
  privilege-aware restore verification; a logical dump is not proof of a
  complete extension environment.
- Database roles, RLS and application objects may be incomplete or require
  managed-platform restore context.
- The bundle is not a full disaster-recovery system until its contents,
  credentials and project configuration have been restored and application
  behavior validated end to end.

## Direct PostgreSQL 17 logical backup

`scripts/backup-postgres17.sh` uses the actual `pg_dump` and `pg_dumpall`
executables from `public.ecr.aws/supabase/postgres:17.12.0.002`. It does not
invoke Supabase CLI or depend on CLI-selected/containerized dump tooling.

The tool requires an owner-approved absolute gocryptfs plaintext mount. Docker
uses a regular temporary staging directory; completed files are copied into
the mounted destination and checksummed there. Password material is mounted
into the container read-only and is not passed as a database password
command-line argument.

Standard dumps:

- `pg_dumpall --roles-only --no-role-passwords --no-comments`: role definitions.
- Full custom-format `pg_dump`: database objects/data accessible to the role,
  including many functions, triggers, RLS objects and sequences where
  privileges permit.
- Public custom-format dump and public plain schema/data dumps.
- `supabase_migrations` custom/plain dumps when that schema exists.

The script does not attempt to reproduce managed platform objects that require
superuser/platform privileges, and does not claim Auth, Vault, Storage,
project settings or dashboard configuration. Standard `pg_dump` limitations:

- Password-bearing role attributes and managed-role passwords are not safely
  portable; reset/reconcile them separately.
- Supabase managed schemas and platform-owned objects may be omitted or fail
  by privilege.
- Extensions and extension-owned objects require matching target extension
  installation and compatible versions; dumps do not install platform
  packages or reproduce external keys.
- Vault ciphertext cannot be decrypted or migrated without the matching
  project root key.
- Auth, Storage object bytes and project/provider settings require separate
  procedures.

### Supabase connection method

An approved direct database hostname or IPv4 session-pooler endpoint may be
used, subject to the account/network owner's approval. Prefer a session-mode
pooler endpoint (for management tools) rather than transaction-mode pooling:
pg_dump expects a stable session and can require session features. TLS should
normally use `require` or `verify-full`; `verify-full` additionally needs the
approved CA and resolvable hostname. Docker Desktop networking and Linux
`--network host` differ: test DNS from the container, and account for IPv6
fallback and `SCRAM`/TLS behavior. No production hostname/ref or credentials
were queried or executed in this preparation.

For non-loopback targets, the direct backup script requires
`--sslmode verify-full` and an explicitly supplied owner-only CA file
(`--sslrootcert`). `verify-full` checks both certificate trust and hostname.
The CA is mounted read-only inside the PostgreSQL 17 image. Do not rely on an
implicit host trust store or silently fall back to `require`. Invalid,
expired or hostname-mismatched certificates must fail the export.

### Owner-controlled gocryptfs initialization (interactive)

Do not use or copy the existing `/home/altamash/bolkhata-backups/cipher`
configuration for production. Its synthetic passphrase was discarded. Preserve
that directory until the owner confirms that no recovery depends on it.

Prepare a separate clean destination only in an owner-approved location:

```bash
mkdir -m 700 -p /approved/outside/repository/bolkhata-backups/cipher \
  /approved/outside/repository/bolkhata-backups/plaintext
gocryptfs -init /approved/outside/repository/bolkhata-backups/cipher
gocryptfs /approved/outside/repository/bolkhata-backups/cipher \
  /approved/outside/repository/bolkhata-backups/plaintext
```

Enter the passphrase interactively at both prompts. Do not pass it on argv
or store it in scripts, shell history, Git or the ciphertext directory.
Store gocryptfs's displayed master-key recovery material independently
offline and encrypted. Test recovery before production use. If the passphrase
or independent recovery material is unavailable, fail safely and do not use
the destination.

Unmount and remount with:

```bash
fusermount3 -u /approved/outside/repository/bolkhata-backups/plaintext
gocryptfs /approved/outside/repository/bolkhata-backups/cipher \
  /approved/outside/repository/bolkhata-backups/plaintext
```

## Destination protection

Keep the bundle on an encrypted volume or in an approved encrypted backup service with:

- Access limited to named operators and MFA-protected accounts.
- Encryption keys stored separately from the bundle.
- Versioning/immutability and a documented retention period.
- No Git, ordinary workspace, shared temporary directory, or unencrypted attachment storage.

The script can validate that the destination is outside the repository and create owner-only files; it cannot prove that the destination is encrypted. The confirmation flag is an operator attestation, not an encryption check.

## Isolated restore

Never restore into the production project. Record and independently verify an explicit staging project ref/database destination that differs from production. Create a separately billed/approved staging project or an approved isolated PostgreSQL/Supabase environment. Do not point Vercel or the production app at it.

Before restore:

1. Use PostgreSQL 17-compatible tools and a PostgreSQL 17 target.
2. Confirm the extension manifest. The known source extensions include `pg_stat_statements`, `pgcrypto`, `supabase_vault`, and `uuid-ossp`; enable supported extensions in the target before restoring dependent objects.
3. Use staging-only database credentials, Auth keys, redirect URLs, SMTP settings, and application environment variables. Do not reuse production credentials.
4. Inspect the archive and test restore order on a disposable staging copy. Supabase-managed `auth`, `storage`, and `vault` schemas are not ordinary application schemas. Do not blindly apply their schema dumps over a new project's managed objects.
5. Restore database roles/schema/data and `supabase_migrations` history only using a rehearsed Supabase/PostgreSQL procedure. Set new passwords for custom login roles. A logical Vault restore is not recoverable unless the correct encryption root key is available through an approved protected process.
6. If Storage buckets/objects are introduced, first arrange a separate Storage metadata/settings and object-bytes export. The backup script intentionally stops rather than claim those files are covered.

### Synthetic PostgreSQL 17 Docker restore procedure

This procedure was used only with synthetic data:

```bash
docker run -d --name bolkhata-recovery-test \
  -e POSTGRES_PASSWORD='<synthetic-only>' \
  -e POSTGRES_DB=postgres \
  -p 55433:5432 \
  public.ecr.aws/supabase/postgres:17.12.0.002

# Create the dump from an isolated source using PostgreSQL 17 tools.
docker exec source-container pg_dump \
  -U postgres -d postgres --format=custom --schema=public \
  --no-owner --no-privileges > synthetic.dump

docker exec bolkhata-recovery-test \
  createdb -U postgres postgres_restore_synth

docker exec -i bolkhata-recovery-test pg_restore \
  -U postgres -d postgres_restore_synth --clean --if-exists \
  < synthetic.dump
```

The `--no-owner --no-privileges` options were used for the synthetic plain public-schema rehearsal and are not a production restore recipe: production dumps may require owner/ACL handling, roles, extensions, managed Supabase schemas, and migration history. A full dump containing Supabase defaults may fail with permission errors such as changing `supabase_admin` default privileges unless the target and restore role have the required supported context. Do not bypass those failures by blanket privilege changes.

## Restore validation

Record a fresh source baseline at the approved backup time; counts captured earlier can change and are not a substitute. Compare it with the staging restore:

- Row counts for customers, transactions, messages, aliases, transaction actions, and customer-match audit.
- Auth user count and preservation of user IDs referenced by `user_id` foreign keys.
- Customer and transaction ID sets, compared inside the protected environment; do not print IDs into logs.
- Extension versions, functions, triggers, indexes, RLS-enabled tables, policy definitions, and migration versions.
- RLS tests using two separate staging accounts, including denial of cross-account reads/writes and customer-match RPC ownership checks.
- Representative customer balances using the existing authenticated `get_customer_balance` RPC. Compare values for the same customer IDs; do not recompute the ledger with a new formula.
- Create, edit, reverse, delete, undo, and idempotency behavior using synthetic staging data only.
- Confirm no transaction is created before confirmation and `Nahi` cancels without a transaction or balance change.
- Auth sign-in and password-reset flows with staging configuration. Decide how to invalidate/reissue sessions; do not carry production API keys or SMTP credentials into staging.
- Verify archive checksums with `sha256sum --check SHA256SUMS`.

Recovery is **PASS** only after the restore and these checks succeed. A successful export and checksum alone are not a recovery test.

## Six-migration staging rehearsal

Apply the pending files only to the isolated, restored staging database, in timestamp order:

1. [`20261212220000_customer_identity_workflow.sql`](../supabase/migrations/20261212220000_customer_identity_workflow.sql) — drops two customer-name indexes, adds phone lookup index and a normalized-phone duplicate trigger. No backfill. Check phone edge cases, trigger behavior, index/trigger locks, and uniqueness during the temporary name-index gap.
2. [`20261212230000_customer_id_ledger.sql`](../supabase/migrations/20261212230000_customer_id_ledger.sql) — creates an owner-readable conflict table and backfills `messages.customer_id` from transaction links, source-message links, explicit owner-valid IDs, and unique names. It does not update transactions or customers. Use synthetic fixtures for each path, invalid IDs, ambiguity, and cross-owner candidates; record message changes and conflict counts.
3. [`20261215000000_duplicate_customer_name_ids.sql`](../supabase/migrations/20261215000000_duplicate_customer_name_ids.sql) — changes customer/alias uniqueness and truncates/rebuilds the derived risk table. Confirm the report rebuild is repeatable and contains only owner-scoped findings. Do not treat the `TRUNCATE` as harmless without a before/after report.
4. [`20261216000000_unique_customer_names.sql`](../supabase/migrations/20261216000000_unique_customer_names.sql) — aborts if duplicate normalized customer names remain, then recreates the unique name index. Test both clean and duplicate fixtures and concurrent-write/lock behavior.
5. [`20261216194500_unified_message_search.sql`](../supabase/migrations/20261216194500_unified_message_search.sql) — installs `pg_trgm` and creates a GIN expression index on message text. Verify extension placement, index validity, and search behavior.
6. [`20261218041700_customer_match_audit_partial_names.sql`](../supabase/migrations/20261218041700_customer_match_audit_partial_names.sql) — permits `partial_name`, retains prior method values, and replaces the RPC with owner and confidence checks. Verify existing audit rows, RLS, authenticated-only RPC execution, cross-owner rejection, and no transaction/balance changes.

Capture before/after schema and integrity results for each migration. The `12/15` risk-table rebuild depends on the conflict table from `12/23`; do not reorder the chain. No production migration command is authorized by this runbook.

## Privilege audit status

Read-only production catalog queries found direct grants of `TRUNCATE`, `TRIGGER`, and `REFERENCES` to `authenticated` on all seven public application tables; `authenticated` also has effective `MAINTAIN` on all seven. The direct grants are from `postgres`; `authenticated` has no inherited roles and no `CREATE` privilege on schema `public`. RLS is enabled but not forced. `anon` has no effective privileges on the current application tables.

The `public` schema default ACLs for both `postgres` and `supabase_admin` grant `TRUNCATE`, `TRIGGER`, `REFERENCES`, and PostgreSQL 17's `MAINTAIN` to `anon` and `authenticated`. Those default grants are not effective on the current tables for `anon`, but can affect future tables unless explicitly corrected.

### Current app needs and staging-only remediation

The repositories require `SELECT`, `INSERT`, and `UPDATE` on `customers`; `SELECT`, `INSERT`, and `UPDATE` on `customer_aliases`; and `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on `messages` (message clearing uses `DELETE`). `shop_profile` requires `SELECT`, `INSERT`, and `UPDATE` for reads and upserts. Transactions are read directly but created/edited/reversed/deleted/undone through owner-checking RPCs. Transaction-action and customer-match audit rows are read directly and written through their RPC paths. The `messages.sequence` identity sequence requires `USAGE` and `SELECT`. The app uses archive/restore rather than customer deletion, and does not delete aliases or shop profiles.

The reviewed fixed-operation `SECURITY DEFINER` functions use an empty `search_path` and check authenticated ownership; transaction writes and audit writes must remain through these functions. The security review found no current arbitrary-SQL API path through them. The excess grants are a least-privilege issue, not a confirmed exploitable API path, and widen the impact if a future SQL-capable path is introduced.

No privileges have been changed. The proposed SQL is deliberately kept outside `supabase/migrations/` so it cannot be applied through the normal migration push workflow:

- [`least_privilege_remediation.sql`](../supabase/staging/least_privilege_remediation.sql) revokes `MAINTAIN`, `REFERENCES`, `TRIGGER`, and `TRUNCATE` from `anon` and `authenticated` on current public tables; removes unused delete privileges and direct transaction/audit writes from `authenticated`; and clears table defaults for the two observed object-creating roles. It does not alter table data, schema, RLS, functions, or migration history.
- [`verify_least_privilege.sql`](../supabase/staging/verify_least_privilege.sql) checks required CRUD/sequence/RPC privileges, forbidden direct writes, RLS and owner-policy presence, anonymous access, and future-table defaults using catalogs only.

Apply and verify these files **only on an isolated staging restore, after the six pending migrations have been rehearsed**. First independently verify the staging project reference and save its current grants/default ACLs. The scripts also require the session setting `app.bolkhata_environment=staging` as an operator tripwire; this setting is not proof of the connected project identity. For example, after target verification, use `psql "$STAGING_DB_URL" --set=ON_ERROR_STOP=1 --command="SET app.bolkhata_environment='staging'" --file=supabase/staging/least_privilege_remediation.sql`, then run the verifier the same way with `verify_least_privilege.sql`. The remediation script is transactional; any statement error must abort the run, and the post-transaction verifier must pass. Do not run these files against production. The script does not reset defaults for other object-creating roles; if the verifier or a fresh catalog review finds additional grantors/default scopes, stop and review them separately rather than broadening this SQL.

After the catalog verifier passes, run the staging app regression with two synthetic Auth accounts: sign in, verify customer reads and create/update/archive/restore, alias confirmation, message CRUD, and shop-profile upsert for each owner; verify transaction CRUD operations and customer-match auditing through RPCs; and verify cross-account reads/writes and cross-owner RPC calls are rejected. Direct transaction and audit writes, customer/alias/profile deletion, and all anonymous table/RPC access should fail. Confirm ledger balances and transaction counts before/after, and verify that failed cross-owner operations made no changes. These application-level checks have **not** been run because no isolated staging project is available.

Rollback is staging-only: use the saved pre-change ACL snapshot to restore the prior explicit table grants and role-scoped defaults if the regression fails. Do not use blanket `GRANT ALL` as rollback. Restoring grants cannot reverse access exercised during the interval; retain staging logs and discard/rebuild the staging copy if integrity is uncertain.
