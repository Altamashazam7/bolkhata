import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLedger } from '../src/ledger.js'

test('builds customer balances from the already-loaded transaction list', () => {
  const customers = [{ id: 'Ramesh', name: 'Ramesh' }, { id: 'Rahul', name: 'Rahul' }]
  const transactions = [
    { customerId: 'Ramesh', transactionType: 'loan', amount: 100.5 },
    { customerId: 'Ramesh', transactionType: 'repayment', amount: 20.25 },
    { customerId: 'Archived', transactionType: 'loan', amount: 500 },
  ]

  assert.throws(
    () => buildLedger(customers, transactions),
    /unknown customer ID/,
  )
})

test('rounds accumulated balances to paise precision', () => {
  const ledger = buildLedger(
    [{ id: 'Ramesh', name: 'Ramesh' }],
    [
      { customerId: 'Ramesh', transactionType: 'loan', amount: 0.1 },
      { customerId: 'Ramesh', transactionType: 'loan', amount: 0.2 },
    ],
  )

  assert.equal(ledger.Ramesh, 0.3)
})

test('includes archived customer debt in the ledger and totals', () => {
  const ledger = buildLedger(
    [
      { id: 'Ramesh', name: 'Ramesh', archived: false },
      { id: 'Rahul', name: 'Rahul', archived: true },
    ],
    [
      { customerId: 'Ramesh', transactionType: 'loan', amount: 50 },
      { customerId: 'Rahul', transactionType: 'loan', amount: 75 },
    ],
  )

  assert.deepEqual(ledger, { Ramesh: 50, Rahul: 75 })
})

test('archives a customer without debt without changing the ledger', () => {
  const ledger = buildLedger(
    [{ id: 'Ramesh', name: 'Ramesh', archived: true }],
    [],
  )

  assert.deepEqual(ledger, { Ramesh: 0 })
})

test('allows repayments to create an advance balance', () => {
  const ledger = buildLedger(
    [{ id: 'Ramesh', name: 'Ramesh' }],
    [
      { customerId: 'Ramesh', transactionType: 'loan', amount: 50.5 },
      { customerId: 'Ramesh', transactionType: 'repayment', amount: 100 },
    ],
  )

  assert.equal(ledger.Ramesh, -49.5)
})
