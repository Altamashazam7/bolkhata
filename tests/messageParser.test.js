import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMessage } from '../src/messageParser.js'

const ledger = { Ramesh: 300, 'Sharma ji': 1500, 'Geeta didi': 0 }

test('parses Hindi loan phrase like its Roman spelling', () => {
  const expected = {
    kind: 'confirmation',
    contact: 'Ramesh',
    amount: 500,
    transactionType: 'loan',
  }

  assert.deepEqual(parseMessage('रमेश ने 500 उधार लिए', ledger, []), expected)
  assert.deepEqual(parseMessage('Ramesh ne 500 udhaar liye', ledger, []), expected)
})

test('parses Hindi repayment phrase like its Roman spelling', () => {
  const expected = {
    kind: 'confirmation',
    contact: 'Sharma ji',
    amount: 1200,
    transactionType: 'repayment',
  }

  assert.deepEqual(parseMessage('शर्मा जी ने 1200 जमा किए', ledger, []), expected)
  assert.deepEqual(parseMessage('Sharma ji ne 1200 jama kiya', ledger, []), expected)
})

test('parses common Hinglish repayment and lending variants', () => {
  const repaymentPhrases = [
    'Ramesh ne 500 jama karaya',
    'Ramesh ne 500 jama karwaya',
    'Ramesh ne 500 jama kar diya',
    'Ramesh se 500 jama hua',
  ]
  const lendingPhrases = [
    'Ramesh ne 500 udhaar karaya',
    'Ramesh ne 500 udhaar karwaya',
  ]

  for (const phrase of repaymentPhrases) {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount: 500,
      transactionType: 'repayment',
    }, phrase)
  }

  for (const phrase of lendingPhrases) {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount: 500,
      transactionType: 'loan',
    }, phrase)
  }
})

test('parses Hindi balance question like its Roman spelling', () => {
  const expected = {
    kind: 'reply',
    text: 'Ramesh ka ₹300 baaki hai.',
    balance: { contact: 'Ramesh', amount: 300 },
  }

  assert.deepEqual(parseMessage('रमेश का कितना बाकी है', ledger, []), expected)
  assert.deepEqual(parseMessage('Ramesh ka kitna baaki hai', ledger, []), expected)
})

test('parses entries for dynamically loaded customers', () => {
  assert.deepEqual(
    parseMessage(
      'Nisha Sharma ne 500 udhaar liye',
      { 'Nisha Sharma': 0 },
      [],
      [{ name: 'Nisha Sharma' }],
    ),
    {
      kind: 'confirmation',
      contact: 'Nisha Sharma',
      amount: 500,
      transactionType: 'loan',
    },
  )
})

test('parses integer and decimal amounts with optional negative signs', () => {
  const expectedAmounts = [
    ['Ramesh ne 100 udhaar liye', 100],
    ['Ramesh ne 100.5 udhaar liye', 100.5],
    ['Ramesh ne 100.50 udhaar liye', 100.5],
    ['Ramesh ne -100 udhaar liye', -100],
  ]

  for (const [phrase, amount] of expectedAmounts) {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'loan',
    }, phrase)
  }
})

test('parses Hindi and Roman voice transcripts for a new single-name customer', () => {
  const liveCustomers = [{ id: 'customer-amit', name: 'Amit', archived: false }]
  const parserContacts = liveCustomers
    .filter((customer) => !customer.archived)
    .map((customer) => ({ ...customer, aliases: [] }))
  const expected = {
    kind: 'confirmation',
    contact: 'Amit',
    amount: 1000,
    transactionType: 'loan',
  }

  for (const command of [
    'Amit ne 1000 udhaar liya',
    'अमित ने 1000 उधार लिया',
  ]) {
    assert.deepEqual(parseMessage(command, { Amit: 0 }, [], parserContacts), expected)
  }
})

test('daily summary commands always return the summary card data', () => {
  const commands = [
    'आज का हिसाब',
    'Aaj ka hisaab',
    'aaj ka hisab',
    "today's summary",
  ]

  for (const command of commands) {
    const result = parseMessage(command, ledger, [])
    assert.equal(result.kind, 'reply', command)
    assert.deepEqual(result.todaySummary, {
      entries: [],
      loanTotal: 0,
      repaymentTotal: 0,
    }, command)
  }
})
