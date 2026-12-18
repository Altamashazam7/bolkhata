# Supabase Database Backup and Recovery Runbook

## Safety status

This runbook prepares a logical export and isolated restore. It does not authorize or perform a production export, restore, grant change, or migration. Do not use production customer data until the destination and procedure have been approved.

Current known blockers:

- The project is on the Free plan; managed recoverable backups and PITR are not available.
- The production project has no verified backup or tested restore.
- PostgreSQL is 17.12. The current WSL `pg_dump` and `pg_restore` are version 18.7; install/use PostgreSQL 17 clients before running the script.
- `supabase/config.toml` is absent. The linked project ref is stored by the CLI, but record the target explicitly when exporting.
- The project has Auth users and `supabase_vault` is installed. Auth and Vault dumps are sensitive and are not a substitute for a restore-tested Supabase project clone.
- The script requires an explicitly approved encrypted destination. No destination is configured here.

## Logical export

`scripts/backup-supabase.sh` creates a protected bundle outside the Git repository. It requires:

1. An existing, owner-approved encrypted output directory.
2. The exact source project ref repeated for confirmation.
3. A password file outside the repository, owned by the current user, with mode `0600` or stricter.
4. PostgreSQL 17 `pg_dump` and `pg_restore`, a working Docker daemon, Python 3, and Supabase CLI 3.7.0-compatible tooling.
5. Explicit acknowledgment that this CLI accepts the database password as a short-lived command-line argument. Use a dedicated single-user export host; do not run it in a shared shell.

The script suppresses CLI output to avoid credential leakage, fails on command errors, refuses repository-relative destinations, refuses an existing output bundle, and removes only its own incomplete bundle. It records aggregate source counts, PostgreSQL version, extension names/versions, tool versions, and SHA-256 checksums. It refuses to proceed if Storage buckets or objects exist because this script does not copy Storage files or bucket settings.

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
