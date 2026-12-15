import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { buildLedger } from '../src/ledger.js'
import { resolveCustomerSelection } from '../src/customerSelection.js'
import { matchCustomer } from '../src/contactMatching.js'

test('duplicate names remain separate customer IDs and retain a shared total', () => {
  const customers = [
    { id: 'customer-a', name: 'Ramesh' },
    { id: 'customer-b', name: 'Ramesh' },
  ]
  const transactions = [
    { customerId: 'customer-a', transactionType: 'loan', amount: 500 },
    { customerId: 'customer-b', transactionType: 'loan', amount: 200 },
  ]

  const ledger = buildLedger(customers, transactions)

  assert.equal(ledger['customer-a'], 500)
  assert.equal(ledger['customer-b'], 200)
  assert.equal(
    Object.values(ledger).reduce((total, balance) => total + balance, 0),
    700,
  )
})

test('customer picker never resolves a duplicate name without an explicit customer ID', () => {
  const customers = [
    { id: 'customer-a', name: 'Ramesh' },
    { id: 'customer-b', name: 'Ramesh' },
  ]
  const message = {
    customerMatches: [
      { contact: customers[0], confidence: 100 },
      { contact: customers[1], confidence: 100 },
    ],
  }

  assert.equal(resolveCustomerSelection(message, 'customer-a', customers), customers[0])
  assert.equal(resolveCustomerSelection(message, 'customer-b', customers), customers[1])
  assert.equal(resolveCustomerSelection(message, 'Ramesh', customers), null)
  assert.equal(resolveCustomerSelection(message, null, customers), null)
})

test('chat matching asks for customer selection when duplicate names are exact matches', () => {
  const match = matchCustomer('Ramesh ne 500 udhaar liye', [
    { id: 'customer-a', name: 'Ramesh' },
    { id: 'customer-b', name: 'Ramesh' },
  ])

  assert.equal(match.status, 'ambiguous')
  assert.equal(match.candidates.length, 2)
  assert.deepEqual(
    match.candidates.map(({ contact }) => contact.id).sort(),
    ['customer-a', 'customer-b'],
  )
})

test('migration drops duplicate-name uniqueness and creates migration risk reporting', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261215000000_duplicate_customer_name_ids.sql', import.meta.url),
    'utf8',
  )

  assert.match(migration, /drop index if exists public\.customers_user_name_key/)
  assert.match(migration, /drop index if exists public\.customers_user_normalized_name_key/)
  assert.match(migration, /customer_aliases_user_customer_alias_key/)
  assert.match(migration, /duplicate_customer_name/)
  assert.match(migration, /ambiguous_message_name/)
  assert.match(migration, /unknown_message_name/)
})
