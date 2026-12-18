-- Read-only catalog assertions for a restored staging project after applying
-- all six pending migrations and least_privilege_remediation.sql.
-- Run with psql ON_ERROR_STOP enabled. This does not read customer records.

DO $staging_guard$
BEGIN
  IF current_setting('app.bolkhata_environment', true) IS DISTINCT FROM 'staging' THEN
    RAISE EXCEPTION 'Set app.bolkhata_environment=staging only after verifying the isolated target.';
  END IF;
END
$staging_guard$;

DO $verify$
DECLARE
  expected_grant RECORD;
  expected_rpc TEXT;
  app_table RECORD;
  app_policy RECORD;
  rpc_oid REGPROCEDURE;
  message_sequence TEXT;
BEGIN
  IF NOT has_schema_privilege('authenticated', 'public', 'USAGE') THEN
    RAISE EXCEPTION 'authenticated must retain USAGE on schema public.';
  END IF;

  FOR expected_grant IN
    SELECT *
    FROM (VALUES
      ('customers', 'SELECT'),
      ('customers', 'INSERT'),
      ('customers', 'UPDATE'),
      ('customer_aliases', 'SELECT'),
      ('customer_aliases', 'INSERT'),
      ('customer_aliases', 'UPDATE'),
      ('messages', 'SELECT'),
      ('messages', 'INSERT'),
      ('messages', 'UPDATE'),
      ('messages', 'DELETE'),
      ('shop_profile', 'SELECT'),
      ('shop_profile', 'INSERT'),
      ('shop_profile', 'UPDATE'),
      ('transactions', 'SELECT'),
      ('transaction_actions', 'SELECT'),
      ('customer_match_audit', 'SELECT')
    ) AS required(table_name, privilege_name)
  LOOP
    IF NOT has_table_privilege(
      'authenticated',
      format('public.%I', expected_grant.table_name),
      expected_grant.privilege_name
    ) THEN
      RAISE EXCEPTION 'Required authenticated privilege missing: %.%',
        expected_grant.table_name, expected_grant.privilege_name;
    END IF;
  END LOOP;

  FOR expected_grant IN
    SELECT *
    FROM (VALUES
      ('customers', 'DELETE'),
      ('customer_aliases', 'DELETE'),
      ('shop_profile', 'DELETE'),
      ('transactions', 'INSERT'),
      ('transactions', 'UPDATE'),
      ('transactions', 'DELETE'),
      ('transaction_actions', 'INSERT'),
      ('transaction_actions', 'UPDATE'),
      ('transaction_actions', 'DELETE'),
      ('customer_match_audit', 'INSERT'),
      ('customer_match_audit', 'UPDATE'),
      ('customer_match_audit', 'DELETE')
    ) AS forbidden(table_name, privilege_name)
  LOOP
    IF has_table_privilege(
      'authenticated',
      format('public.%I', expected_grant.table_name),
      expected_grant.privilege_name
    ) THEN
      RAISE EXCEPTION 'Unexpected authenticated privilege remains: %.%',
        expected_grant.table_name, expected_grant.privilege_name;
    END IF;
  END LOOP;

  FOR app_table IN
    SELECT relation.oid, relation.relname
    FROM pg_class AS relation
    JOIN pg_namespace AS schema ON schema.oid = relation.relnamespace
    WHERE schema.nspname = 'public'
      AND relation.relname IN (
        'customers',
        'customer_aliases',
        'messages',
        'shop_profile',
        'transactions',
        'transaction_actions',
        'customer_match_audit'
      )
  LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = app_table.oid) THEN
      RAISE EXCEPTION 'Row-level security is not enabled on public.%.',
        app_table.relname;
    END IF;

    IF has_table_privilege('anon', app_table.oid, 'SELECT')
      OR has_table_privilege('anon', app_table.oid, 'INSERT')
      OR has_table_privilege('anon', app_table.oid, 'UPDATE')
      OR has_table_privilege('anon', app_table.oid, 'DELETE')
    THEN
      RAISE EXCEPTION 'anon has an unexpected privilege on public.%.',
        app_table.relname;
    END IF;
  END LOOP;

  IF (
    SELECT count(*)
    FROM pg_class AS relation
    JOIN pg_namespace AS schema ON schema.oid = relation.relnamespace
    WHERE schema.nspname = 'public'
      AND relation.relname IN (
        'customers',
        'customer_aliases',
        'messages',
        'shop_profile',
        'transactions',
        'transaction_actions',
        'customer_match_audit'
      )
  ) <> 7 THEN
    RAISE EXCEPTION 'One or more expected application tables are missing.';
  END IF;

  FOR app_policy IN
    SELECT *
    FROM (VALUES
        ('customers', 'customers_owner_access', 'ALL', TRUE),
        ('customer_aliases', 'customer_aliases_owner_access', 'ALL', TRUE),
        ('messages', 'messages_owner_access', 'ALL', TRUE),
        ('shop_profile', 'shop_profile_owner_access', 'ALL', TRUE),
        ('transactions', 'transactions_owner_access', 'ALL', TRUE),
        ('transaction_actions', 'transaction_actions_owner_read', 'SELECT', FALSE),
        ('customer_match_audit', 'customer_match_audit_owner_read', 'SELECT', FALSE)
      ) AS expected(table_name, policy_name, command, requires_check)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = app_policy.table_name
        AND policyname = app_policy.policy_name
          AND cmd = app_policy.command
          AND roles @> ARRAY['authenticated']::name[]
          AND COALESCE(qual, '') ILIKE '%user_id%'
          AND COALESCE(qual, '') ILIKE '%auth.uid%'
          AND (
            NOT app_policy.requires_check
            OR (
              COALESCE(with_check, '') ILIKE '%user_id%'
              AND COALESCE(with_check, '') ILIKE '%auth.uid%'
            )
          )
      )
    THEN
        RAISE EXCEPTION 'Expected owner-scoped policy missing or changed: %.%',
        app_policy.table_name, app_policy.policy_name;
    END IF;
  END LOOP;

  IF (
      SELECT count(*)
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (
          'customers',
          'customer_aliases',
          'messages',
          'shop_profile',
          'transactions',
          'transaction_actions',
          'customer_match_audit'
        )
  ) <> 7 THEN
      RAISE EXCEPTION 'Unexpected additional policies exist on application tables.';
  END IF;

  message_sequence := pg_get_serial_sequence('public.messages', 'sequence');
  IF message_sequence IS NULL
    OR NOT has_sequence_privilege('authenticated', message_sequence, 'USAGE')
    OR NOT has_sequence_privilege('authenticated', message_sequence, 'SELECT')
  THEN
    RAISE EXCEPTION 'authenticated must retain access to the messages identity sequence.';
  END IF;

  FOREACH expected_rpc IN ARRAY ARRAY[
    'public.create_transaction(uuid,text,numeric,text)',
    'public.edit_transaction(uuid,uuid,text,numeric)',
    'public.reverse_transaction(uuid)',
    'public.delete_transaction(uuid)',
    'public.undo_transaction(uuid)',
    'public.record_customer_match(text,uuid,numeric,text)',
    'public.get_customer_balance(uuid)'
  ]
  LOOP
    rpc_oid := to_regprocedure(expected_rpc);
    IF rpc_oid IS NULL
      OR NOT has_function_privilege('authenticated', rpc_oid, 'EXECUTE')
    THEN
      RAISE EXCEPTION 'Required authenticated RPC is missing or not executable: %.',
        expected_rpc;
    END IF;

    IF has_function_privilege('anon', rpc_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon must not execute authenticated RPC: %.', expected_rpc;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM pg_default_acl AS defaults
    CROSS JOIN LATERAL aclexplode(
      COALESCE(defaults.defaclacl, '{}'::aclitem[])
    ) AS grant_entry
    WHERE defaults.defaclnamespace IN (0, 'public'::regnamespace)
      AND defaults.defaclobjtype = 'r'
      AND grant_entry.grantee IN (
        0,
        'anon'::regrole,
        'authenticated'::regrole
      )
  ) THEN
    RAISE EXCEPTION 'API roles still have default privileges on future public tables.';
  END IF;
END
$verify$;
