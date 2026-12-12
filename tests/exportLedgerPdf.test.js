import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { formatBalance } from '../src/amounts.js'
import { createLedgerPdf, exportLedgerPdf } from '../src/pdf/exportLedgerPdf.js'

const originalFetch = globalThis.fetch
globalThis.fetch = async (url) => new Response(readFileSync(fileURLToPath(url)))
after(() => {
  globalThis.fetch = originalFetch
})

test('creates a PDF with the customer, balance, date, summary, and transaction rows', async () => {
  const pdf = await createLedgerPdf({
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
    'Generated: 09 Dec 2026',
    'Total udhaar: Rs. 2,000',
    'Total jama: Rs. 200',
    'Transactions: 2',
    '03 Jan 2026 | Udhaar | Rs. 2,000',
    '04 Jan 2026 | Jama | Rs. 200',
  ]) {
    assert.ok(content.includes(field), `PDF should include "${field}"`)
  }
  assert.ok(content.includes('20b9'), 'PDF balance should map the rupee glyph')
})

test('creates a valid empty-ledger PDF summary', async () => {
  const content = (await createLedgerPdf({
    customerName: 'Geeta',
    currentBalance: 0,
    generatedAt: new Date('2026-12-09T08:00:00.000Z'),
    transactions: [],
  })).output()

  assert.ok(content.includes('Transactions: 0'))
  assert.ok(content.includes('No transactions recorded.'))
})

test('labels a negative exported balance as an advance', async () => {
  const content = (await createLedgerPdf({
    customerName: 'Amit',
    currentBalance: -50,
    generatedAt: new Date('2026-12-09T08:00:00.000Z'),
    transactions: [],
  })).output()

  assert.ok(content.toLowerCase().includes('20b9'))
  assert.equal(content.includes('Rs. -50'), false)
  assert.equal(formatBalance(-50), 'Advance ₹50')
})

test('export triggers a download with the customer ledger and current advance balance', async () => {
  let savedFilename
  let savedContent
  await exportLedgerPdf({
    customerName: 'Amit',
    currentBalance: -50,
    generatedAt: new Date('2026-12-09T08:00:00.000Z'),
    transactions: [],
  }, (pdf, filename) => {
    savedFilename = filename
    savedContent = pdf.output()
  })

  assert.equal(savedFilename, 'Amit-ledger.pdf')
  assert.ok(savedContent.toLowerCase().includes('20b9'))
  assert.equal(savedContent.includes('Rs. -50'), false)
})

test('embeds a Unicode font for Devanagari customer names', async () => {
  const content = (await createLedgerPdf({
    customerName: 'रमेश',
    currentBalance: 0,
    transactions: [],
  })).output()

  assert.ok(content.includes('NotoSansDevanagari'))
  assert.ok(content.includes('ToUnicode'))
  assert.ok(content.toLowerCase().includes('0930'))
})

test('downloaded Hindi ledgers retain embedded Devanagari text', async () => {
  let downloadedContent
  await exportLedgerPdf({
    customerName: 'रमेश',
    currentBalance: -50,
    transactions: [],
  }, (pdf) => {
    downloadedContent = pdf.output()
  })

  assert.ok(downloadedContent.includes('NotoSansDevanagari'))
  assert.ok(downloadedContent.includes('ToUnicode'))
  assert.ok(downloadedContent.toLowerCase().includes('0930'))
  assert.equal(formatBalance(-50), 'Advance ₹50')
})

test('embeds a Unicode font for Bengali customer names', async () => {
  const content = (await createLedgerPdf({
    customerName: 'রাহুল',
    currentBalance: 0,
    transactions: [],
  })).output()

  assert.ok(content.includes('NotoSansBengali'))
  assert.ok(content.includes('ToUnicode'))
  assert.ok(content.toLowerCase().includes('09b0'))
})
