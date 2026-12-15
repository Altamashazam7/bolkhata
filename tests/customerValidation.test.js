import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  hasDuplicateCustomerName,
  hasDuplicateCustomerPhone,
} from '../src/customerValidation.js'

test('duplicate customer names are warnings, not uniqueness blockers', async () => {
  const customers = [{ id: 'one', name: 'Ramesh' }]

  assert.equal(hasDuplicateCustomerName(' RAMESH ', customers), true)
  assert.equal(hasDuplicateCustomerName('Ramesh', customers, 'one'), false)

  const migration = await readFile(
    new URL('../supabase/migrations/20261212220000_customer_identity_workflow.sql', import.meta.url),
    'utf8',
  )
  assert.match(migration, /drop index if exists public\.customers_user_name_key/)
  assert.match(migration, /drop index if exists public\.customers_user_normalized_name_key/)
})

test('duplicate phone numbers are detected across supported Indian formats', () => {
  const customers = [
    { id: 'one', phone: '9876543210' },
    { id: 'two', phone: '+91 98765-43210' },
  ]

  assert.equal(hasDuplicateCustomerPhone('919876543210', customers), true)
  assert.equal(hasDuplicateCustomerPhone('9876543210', customers, 'one'), true)
  assert.equal(hasDuplicateCustomerPhone('9123456789', customers), false)
})

test('database rejects duplicate phone numbers per account', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261212220000_customer_identity_workflow.sql', import.meta.url),
    'utf8',
  )
  assert.match(migration, /prevent_duplicate_customer_phone/)
  assert.match(migration, /pg_advisory_xact_lock/)
  assert.match(migration, /customers_user_phone_key/)
})
