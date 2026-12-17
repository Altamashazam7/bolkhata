import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { buildLedger } from '../src/ledger.js'
import {
  getMaskedCustomerPhone,
  resolveCustomerSelection,
} from '../src/customerSelection.js'
import { matchCustomer } from '../src/contactMatching.js'

const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')

test('distinct customer names retain separate IDs and contribute to the shared total', () => {
  const customers = [
    { id: 'customer-a', name: 'Ramesh Kumar' },
    { id: 'customer-b', name: 'Ramesh Milk Wala' },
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

test('legacy duplicate-name data never resolves without an explicit customer ID', () => {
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

test('customer picker phone labels reveal only the final four digits', () => {
  assert.equal(getMaskedCustomerPhone('+91 98765-43210'), '•••• 3210')
  assert.equal(getMaskedCustomerPhone('123'), '')
  assert.equal(getMaskedCustomerPhone(null), '')
})

test('customer picker uses IDs and shows masked phone and balance without full phone data', () => {
  const picker = appSource.match(/function CustomerPickerCard\([\s\S]*?(?=\nfunction MessageBubble)/)?.[0]
  assert.ok(picker)
  assert.match(picker, /key=\{contact\.id\}/)
  assert.match(picker, /getMaskedCustomerPhone\(contact\.phone\)/)
  assert.match(picker, /customerBalances\[contact\.id\]/)
  assert.match(picker, /\{contact\.name\}/)
  assert.match(picker, /disabled=\{offline\}/)
  assert.doesNotMatch(picker, /\{contact\.phone\}/)
})

test('legacy duplicate-name data requires explicit identity review', () => {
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

test('latest migration restores unique names after checking for unresolved duplicates', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261216000000_unique_customer_names.sql', import.meta.url),
    'utf8',
  )

  assert.match(migration, /Cannot enforce unique customer names/)
  assert.match(migration, /create unique index if not exists customers_user_name_key/)
})
