import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const remediationPath = fileURLToPath(
  new URL('../supabase/staging/least_privilege_remediation.sql', import.meta.url),
)
const verificationPath = fileURLToPath(
  new URL('../supabase/staging/verify_least_privilege.sql', import.meta.url),
)
const remediation = readFileSync(remediationPath, 'utf8')
const verification = readFileSync(verificationPath, 'utf8')

test('staging privilege remediation is transactional and removes only unneeded access', () => {
  assert.match(remediation, /STAGING ONLY/i)
  assert.match(remediation, /current_setting\('app\.bolkhata_environment', true\)/)
  assert.match(remediation, /BEGIN;/)
  assert.match(remediation, /COMMIT;/)
  assert.match(remediation, /REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE/i)
  assert.match(remediation, /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public/i)
  assert.match(remediation, /ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public/i)
  assert.match(remediation, /REVOKE ALL ON TABLES FROM anon, authenticated/i)
  assert.doesNotMatch(remediation, /\b(?:ALTER\s+TABLE|CREATE\s+TABLE|DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+public\.)/i)
  assert.doesNotMatch(remediation, /\bGRANT\b/i)
})

test('staging verifier guards required CRUD and RPC paths, RLS, and account-facing grants', () => {
  for (const required of [
    "('customers', 'INSERT')",
    "('customer_aliases', 'UPDATE')",
    "('messages', 'DELETE')",
    "('transactions', 'SELECT')",
    "('customer_match_audit', 'SELECT')",
    'has_sequence_privilege',
    'relrowsecurity',
    'pg_policies',
    "COALESCE(qual, '') ILIKE '%auth.uid%'",
    "COALESCE(with_check, '') ILIKE '%auth.uid%'",
    "current_setting('app.bolkhata_environment', true)",
    'public.record_customer_match(text,uuid,numeric,text)',
    'public.create_transaction(uuid,text,numeric,text)',
    "has_function_privilege('anon'",
    'pg_default_acl',
  ]) {
    assert.ok(verification.includes(required), `Missing staging assertion: ${required}`)
  }
})

test('privilege SQL stays outside the migration auto-apply directory', () => {
  assert.equal(remediationPath.includes('/migrations/'), false)
  assert.equal(verificationPath.includes('/migrations/'), false)
})
