import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLedger } from '../src/ledger.js'

test('builds customer balances from the already-loaded transaction list', () => {
  const customers = [{ name: 'Ramesh' }, { name: 'Rahul' }]
  const transactions = [
    { contact: 'Ramesh', transactionType: 'loan', amount: 100.5 },
    { contact: 'Ramesh', transactionType: 'repayment', amount: 20.25 },
    { contact: 'Archived', transactionType: 'loan', amount: 500 },
  ]

  assert.deepEqual(buildLedger(customers, transactions, { Demo: 0 }), {
    Demo: 0,
    Ramesh: 80.25,
    Rahul: 0,
  })
})

test('rounds accumulated balances to paise precision', () => {
  const ledger = buildLedger(
    [{ name: 'Ramesh' }],
    [
      { contact: 'Ramesh', transactionType: 'loan', amount: 0.1 },
      { contact: 'Ramesh', transactionType: 'loan', amount: 0.2 },
    ],
  )

  assert.equal(ledger.Ramesh, 0.3)
})

test('includes archived customer debt in the ledger and totals', () => {
  const ledger = buildLedger(
    [
      { name: 'Ramesh', archived: false },
      { name: 'Rahul', archived: true },
    ],
    [
      { contact: 'Ramesh', transactionType: 'loan', amount: 50 },
      { contact: 'Rahul', transactionType: 'loan', amount: 75 },
    ],
  )

  assert.deepEqual(ledger, { Ramesh: 50, Rahul: 75 })
})

test('archives a customer without debt without changing the ledger', () => {
  const ledger = buildLedger(
    [{ name: 'Ramesh', archived: true }],
    [],
  )

  assert.deepEqual(ledger, { Ramesh: 0 })
})

test('allows repayments to create an advance balance', () => {
  const ledger = buildLedger(
    [{ name: 'Ramesh' }],
    [
      { contact: 'Ramesh', transactionType: 'loan', amount: 50.5 },
      { contact: 'Ramesh', transactionType: 'repayment', amount: 100 },
    ],
  )

  assert.equal(ledger.Ramesh, -49.5)
})
