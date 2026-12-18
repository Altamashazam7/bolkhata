-- STAGING ONLY. This is deliberately outside supabase/migrations and must not
-- be run against production or applied with `supabase db push`.
-- Verify the connected project ref and take a staging ACL snapshot first.
-- Run with psql ON_ERROR_STOP enabled; all changes are transactional.

DO $staging_guard$
BEGIN
  IF current_setting('app.bolkhata_environment', true) IS DISTINCT FROM 'staging' THEN
    RAISE EXCEPTION 'Set app.bolkhata_environment=staging only after verifying the isolated target.';
  END IF;
END
$staging_guard$;

BEGIN;

-- Remove unnecessary elevated table privileges from current public tables.
REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;

-- The client archives customers rather than deleting them. Alias and shop
-- profile deletion are not used by the application.
REVOKE DELETE
  ON TABLE public.customers, public.customer_aliases, public.shop_profile
  FROM authenticated;

-- Ledger and audit writes must continue through their ownership-checking RPCs.
REVOKE INSERT, UPDATE, DELETE
  ON TABLE public.transactions, public.transaction_actions, public.customer_match_audit
  FROM authenticated;

-- Public tables created by either observed object-creating role must receive
-- explicit grants, rather than broad defaults to API roles.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class AS relation
    JOIN pg_namespace AS schema ON schema.oid = relation.relnamespace
    WHERE schema.nspname = 'public'
      AND relation.relkind IN ('r', 'p')
      AND (
        has_table_privilege('anon', relation.oid, 'MAINTAIN')
        OR has_table_privilege('anon', relation.oid, 'REFERENCES')
        OR has_table_privilege('anon', relation.oid, 'TRIGGER')
        OR has_table_privilege('anon', relation.oid, 'TRUNCATE')
        OR has_table_privilege('authenticated', relation.oid, 'MAINTAIN')
        OR has_table_privilege('authenticated', relation.oid, 'REFERENCES')
        OR has_table_privilege('authenticated', relation.oid, 'TRIGGER')
        OR has_table_privilege('authenticated', relation.oid, 'TRUNCATE')
      )
  ) THEN
    RAISE EXCEPTION 'Excess table privileges remain; transaction rolled back.';
  END IF;
END
$verify$;

COMMIT;
