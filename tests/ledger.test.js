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
