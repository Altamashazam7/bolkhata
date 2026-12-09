import assert from 'node:assert/strict'
import test from 'node:test'
import { createLedgerPdf } from '../src/pdf/exportLedgerPdf.js'

test('creates a PDF with the customer, balance, date, summary, and transaction rows', () => {
  const pdf = createLedgerPdf({
    customerName: 'Ramesh Sharma',
    currentBalance: 1800,
    generatedAt: new Date('2026-12-09T08:00:00.000Z'),
    transactions: [
      {
        amount: 2000,
        createdAt: new Date('2026-01-02T18:30:00.000Z').getTime(),
        transactionType: 'loan',
      },
      {
        amount: 200,
        createdAt: new Date('2026-01-04T10:00:00.000Z').getTime(),
        transactionType: 'repayment',
      },
    ],
  })

  const content = pdf.output()

  for (const field of [
    'Customer: Ramesh Sharma',
    'Current balance: Rs. 1,800',
    'Generated: 09 Dec 2026',
    'Total udhaar: Rs. 2,000',
    'Total jama: Rs. 200',
    'Transactions: 2',
    '03 Jan 2026 | Udhaar | Rs. 2,000',
    '04 Jan 2026 | Jama | Rs. 200',
  ]) {
    assert.ok(content.includes(field), `PDF should include "${field}"`)
  }
})

test('creates a valid empty-ledger PDF summary', () => {
  const content = createLedgerPdf({
    customerName: 'Geeta',
    currentBalance: 0,
    generatedAt: new Date('2026-12-09T08:00:00.000Z'),
    transactions: [],
  }).output()

  assert.ok(content.includes('Transactions: 0'))
  assert.ok(content.includes('No transactions recorded.'))
})
