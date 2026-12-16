import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  DUPLICATE_CUSTOMER_NAME_MESSAGE,
  hasDuplicateCustomerName,
  hasDuplicateCustomerPhone,
} from '../src/customerValidation.js'

test('duplicate customer names are blocked and the warning suggests distinct names', async () => {
  const customers = [{ id: 'one', name: 'Ramesh' }]

  assert.equal(hasDuplicateCustomerName(' RAMESH ', customers), true)
  assert.equal(hasDuplicateCustomerName('Ramesh', customers, 'one'), false)
  assert.match(DUPLICATE_CUSTOMER_NAME_MESSAGE, /names must be unique/i)
  assert.match(DUPLICATE_CUSTOMER_NAME_MESSAGE, /Ramesh Kumar/)
  assert.match(DUPLICATE_CUSTOMER_NAME_MESSAGE, /Ramesh Milk Wala/)
  assert.match(DUPLICATE_CUSTOMER_NAME_MESSAGE, /Ramesh Teacher/)

  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(appSource, /if \(!isArchive && duplicateName\)/)
  assert.match(appSource, /disabled=\{saving \|\| duplicateName \|\| ledgerSyncing \|\| offline\}/)
  assert.doesNotMatch(appSource, /You can still add them|choose by customer ID in the customer picker/i)
})

test('database enforces unique customer names and refuses unresolved legacy duplicates', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261216000000_unique_customer_names.sql', import.meta.url),
    'utf8',
  )
  assert.match(migration, /group by user_id, lower\(btrim\(name\)\)[\s\S]*having count\(\*\) > 1/)
  assert.match(migration, /Cannot enforce unique customer names/)
  assert.match(migration, /create unique index if not exists customers_user_name_key/)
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
