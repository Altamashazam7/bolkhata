import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAmount, parseMessage } from '../src/messageParser.js'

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

test('parses common English repayment phrases for a customer', () => {
  const customers = [{ name: 'Amit' }]
  const expected = {
    kind: 'confirmation',
    contact: 'Amit',
    amount: 100,
    transactionType: 'repayment',
  }

  for (const phrase of [
    'Amit paid 100',
    'Amit gave 100',
    'Amit returned 100',
    'Amit repaid 100',
    'Amit payment 100',
    'Paid 100 from Amit',
  ]) {
    assert.deepEqual(parseMessage(phrase, { Amit: 0 }, [], customers), expected, phrase)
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

test('parses integers, decimals, and comma-separated amounts', () => {
  const expectedAmounts = [
    ['Ramesh ne 100 udhaar liye', 100],
    ['Ramesh ne 100.5 udhaar liye', 100.5],
    ['Ramesh ne 100.50 udhaar liye', 100.5],
    ['Ramesh ne 1,000 udhaar liye', 1000],
    ['Ramesh ne 1,000.50 udhaar liye', 1000.5],
  ]

  for (const [phrase, amount] of expectedAmounts) {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'loan',
    }, phrase)
  }

  test('supports natural shopkeeper shorthand and comma-formatted amounts', () => {
    const cases = [
      ['Ramesh 300 udhar', 300, 'loan'],
      ['Ramesh jama 100', 100, 'repayment'],
      ['Ramesh ko 150 ka saman diya', 150, 'loan'],
      ['Ramesh ne 1,00,000 udhar liye', 100000, 'loan'],
    ]

    for (const [phrase, amount, transactionType] of cases) {
      assert.deepEqual(parseMessage(phrase, ledger, []), {
        kind: 'confirmation',
        contact: 'Ramesh',
        amount,
        transactionType,
      }, phrase)
    }
  })

  test('recognizes common all-customer summary language', () => {
    for (const phrase of ['Sabka hisaab batao', 'Total kitna baaki hai']) {
      const result = parseMessage(phrase, ledger, [])
      assert.equal(result.kind, 'reply', phrase)
      assert.ok(result.text, phrase)
    }
  })
})

test('parses negative amounts for validation but refuses to create negative entries', () => {
  assert.equal(parseAmount('Ramesh ne -100 udhaar liye'), -100)
  assert.equal(parseMessage('Ramesh ne -100 udhaar liye', ledger, []).kind, 'reply')
})

test('rejects malformed comma grouping instead of parsing a partial amount', () => {
  assert.equal(parseAmount('Ramesh ne 12,34 udhaar liye'), null)
})

test('parses Bengali and Devanagari digit forms', () => {
  assert.equal(parseAmount('রাহুল ১,০০০ টাকা জমা দিল'), 1000)
  assert.equal(parseAmount('रमेश ने १,००० उधार लिया'), 1000)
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

test('auto-selects a transliterated customer above the confidence threshold', () => {
  const parserContacts = [{ name: 'Mahfooz' }]
  const result = parseMessage(
    'महफूज ने 500 उधार लिया',
    { Mahfooz: 0 },
    [],
    parserContacts,
  )

  assert.deepEqual(result, {
    kind: 'confirmation',
    contact: 'Mahfooz',
    amount: 500,
    transactionType: 'loan',
  })
})

test('asks for a customer only when multiple high-confidence matches exist', () => {
  const result = parseMessage(
    'महफूज ने 500 उधार लिया',
    { Mahfooz: 0, Mahfuz: 0 },
    [],
    [{ name: 'Mahfooz' }, { name: 'Mahfuz' }],
  )

  assert.equal(result.kind, 'customer-picker')
  assert.deepEqual(
    result.customerMatches.map(({ contact }) => contact.name).sort(),
    ['Mahfooz', 'Mahfuz'],
  )
  assert.equal(result.originalInput, 'महफूज ने 500 उधार लिया')
})
