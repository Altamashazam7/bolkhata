import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAmount, parseMessage } from '../src/messageParser.js'
import { resolveCustomerSelection } from '../src/customerSelection.js'
import {
  getConversationCustomerId,
  getCustomerConversationMessages,
  getUnassignedMessageFeedback,
} from '../src/conversationHistory.js'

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
  const customers = [
    { id: 'ramesh-id', name: 'Ramesh' },
    { id: 'sharma-id', name: 'Sharma ji' },
    { id: 'geeta-id', name: 'Geeta didi' },
  ]
  const idLedger = { 'ramesh-id': 300, 'sharma-id': 1500, 'geeta-id': 0 }
  const expected = {
    kind: 'reply',
    text: 'Ramesh ka ₹300 baaki hai.',
    customerId: 'ramesh-id',
    balance: { customerId: 'ramesh-id', contact: 'Ramesh', amount: 300 },
  }

  assert.deepEqual(parseMessage('रमेश का कितना बाकी है', idLedger, [], customers), expected)
  assert.deepEqual(parseMessage('Ramesh ka kitna baaki hai', idLedger, [], customers), expected)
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
})

test('parses natural shopkeeper loan phrases and Indian comma grouping', () => {
  const cases = [
    ['Ramesh 300 udhar', 300],
    ['Ramesh ko 150 ka saman diya', 150],
    ['Ramesh ne 1,00,000 udhar liya', 100000],
  ]

  for (const [phrase, amount] of cases) {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'loan',
    }, phrase)
  }
})

test('uses the active customer for shorthand entries without a name', () => {
  const activeCustomer = { id: 'kiran-store-id', name: 'Kiran Store' }
  const activeEntry = parseMessage(
    '200 udhaar',
    ledger,
    [],
    [{ id: 'ramesh-id', name: 'Ramesh' }, activeCustomer],
    activeCustomer.name,
    activeCustomer.id,
  )
  assert.equal(activeEntry.customerId, activeCustomer.id)
  assert.equal(
    getConversationCustomerId(
      activeEntry,
      [
        { id: 'kiran-store-first', name: 'Kiran Store' },
        activeCustomer,
      ],
      activeCustomer.id,
    ),
    activeCustomer.id,
  )

  assert.deepEqual(
    parseMessage('200 udhaar', ledger, [], [{ name: 'Ramesh' }, { name: 'Kiran Store' }], 'Kiran Store'),
    {
      kind: 'confirmation',
      contact: 'Kiran Store',
      amount: 200,
      transactionType: 'loan',
    },
  )
  assert.deepEqual(
    parseMessage('150 jama', ledger, [], [{ name: 'Ramesh' }, { name: 'Kiran Store' }], 'Kiran Store'),
    {
      kind: 'confirmation',
      contact: 'Kiran Store',
      amount: 150,
      transactionType: 'repayment',
    },
  )
})

test('uses the active chat for Roman and Hindi loan and repayment shorthand', () => {
  const activeCustomer = { id: 'ramesh-id', name: 'Ramesh Sharma' }
  const customers = [activeCustomer, { id: 'sita-id', name: 'सीता देवी' }]
  const cases = [
    ['500 udhar', 500, 'loan'],
    ['200 jama', 200, 'repayment'],
    ['500 उधार', 500, 'loan'],
    ['200 जमा', 200, 'repayment'],
    ['उधार 500', 500, 'loan'],
    ['जमा 200', 200, 'repayment'],
  ]

  for (const [text, amount, transactionType] of cases) {
    assert.deepEqual(
      parseMessage(text, {}, [], customers, activeCustomer.name, activeCustomer.id),
      {
        kind: 'confirmation',
        contact: activeCustomer.name,
        amount,
        transactionType,
      },
      text,
    )
  }
})

test('parses transactions for full Devanagari and mixed-script customer names', () => {
  const customers = [
    { id: 'ramesh-id', name: 'Ramesh Sharma' },
    { id: 'sita-id', name: 'सीता देवी' },
    { id: 'mohan-id', name: 'मोहन लाल' },
    { id: 'deepak-id', name: 'Deepak' },
  ]
  const cases = [
    ['रमेश शर्मा 500 उधार', 'Ramesh Sharma', 500, 'loan'],
    ['Sita देवी 200 जमा', 'सीता देवी', 200, 'repayment'],
    ['मोहन लाल 100 उधार', 'मोहन लाल', 100, 'loan'],
    ['Deepak 30 jama', 'Deepak', 30, 'repayment'],
  ]

  for (const [text, contact, amount, transactionType] of cases) {
    assert.deepEqual(
      parseMessage(text, {}, [], customers),
      { kind: 'confirmation', contact, amount, transactionType },
      text,
    )
  }
})

test('parses the requested Hindi and Hinglish transaction names by customer ID', () => {
  const customers = [
    { id: 'geeta-id', name: 'Geeta' },
    { id: 'ramesh-id', name: 'Ramesh' },
  ]
  const cases = [
    ['गीता 500 उधार', 'Geeta', 500, 'loan', 'geeta-id'],
    ['गीता 500 udhar', 'Geeta', 500, 'loan', 'geeta-id'],
    ['Geeta 500 उधार', 'Geeta', 500, 'loan', 'geeta-id'],
    ['Geeta 500 udhar', 'Geeta', 500, 'loan', 'geeta-id'],
    ['रमेश 200 जमा', 'Ramesh', 200, 'repayment', 'ramesh-id'],
    ['Ramesh 200 jama', 'Ramesh', 200, 'repayment', 'ramesh-id'],
  ]

  for (const [command, contact, amount, transactionType, customerId] of cases) {
    const parsed = parseMessage(command, {}, [], customers, 'Ramesh', 'ramesh-id')
    assert.deepEqual(parsed, { kind: 'confirmation', contact, amount, transactionType }, command)
    assert.equal(parsed.matchAudit.matchedCustomerId, customerId, command)
  }
})

test('ambiguous Hindi transliterations require an explicit ID before confirmation', () => {
  const customers = [
    { id: 'geeta-id', name: 'Geeta' },
    { id: 'gita-id', name: 'Gita' },
  ]
  const parsed = parseMessage('गीता 500 उधार', {}, [], customers)

  assert.equal(parsed.kind, 'customer-picker')
  assert.deepEqual(
    parsed.customerMatches.map(({ contact }) => contact.id).sort(),
    ['geeta-id', 'gita-id'],
  )
  assert.equal(getConversationCustomerId(parsed, customers), null)
  assert.equal(resolveCustomerSelection(parsed, 'gita-id', customers)?.id, 'gita-id')
  assert.equal(resolveCustomerSelection(parsed, 'other-id', customers), null)
})

test('resolves a unique Hindi first name but asks for selection on surname collisions', () => {
  const customers = [
    { id: 'ramesh-sharma', name: 'Ramesh Sharma' },
    { id: 'ramesh-kumar', name: 'Ramesh Kumar' },
    { id: 'sharma-lal', name: 'Sharma Lal' },
  ]
  const uniqueCustomers = [customers[0]]
  const unique = parseMessage('रमेश 200 जमा', {}, [], uniqueCustomers)
  assert.equal(unique.kind, 'confirmation')
  assert.equal(unique.contact, 'Ramesh Sharma')
  assert.equal(unique.matchAudit.matchedCustomerId, 'ramesh-sharma')

  const ambiguous = parseMessage('शर्मा 100 उधार', {}, [], customers)
  assert.equal(ambiguous.kind, 'customer-picker')
  assert.deepEqual(
    ambiguous.customerMatches.map(({ contact }) => contact.id).sort(),
    ['ramesh-sharma', 'sharma-lal'],
  )
  assert.equal(getConversationCustomerId(ambiguous, customers), null)
})

test('resolves a confirmed alias token to its customer ID', () => {
  const customer = {
    id: 'pooja-id',
    name: 'Pooja',
    aliases: [{ alias: 'पूजा दीदी', usage_count: 2, confirmed: true }],
  }
  const parsed = parseMessage('दीदी 100 उधार', {}, [], [customer])

  assert.equal(parsed.kind, 'confirmation')
  assert.equal(parsed.contact, 'Pooja')
  assert.equal(parsed.matchAudit.matchedCustomerId, 'pooja-id')
})

test('explicit ambiguous names do not fall back to the active chat', () => {
  const activeCustomer = { id: 'ramesh-sharma', name: 'Ramesh Sharma' }
  const customers = [
    activeCustomer,
    { id: 'sharma-lal', name: 'Sharma Lal' },
  ]
  const parsed = parseMessage(
    'शर्मा 100 उधार',
    {},
    [],
    customers,
    activeCustomer.name,
    activeCustomer.id,
  )
  assert.equal(parsed.kind, 'customer-picker')
  assert.equal(getConversationCustomerId(parsed, customers), null)
})

test('conflicting alias and phone references prompt instead of selecting either customer', () => {
  const customers = [
    {
      id: 'pooja-id',
      name: 'Pooja',
      aliases: [{ alias: 'पूजा', usage_count: 0, confirmed: true }],
    },
    { id: 'mohan-id', name: 'Mohan', phone: '9876543210' },
  ]
  const parsed = parseMessage('पूजा 500 उधार 9876543210', {}, [], customers)

  assert.equal(parsed.kind, 'customer-picker')
  assert.deepEqual(
    parsed.customerMatches.map(({ contact }) => contact.id).sort(),
    ['mohan-id', 'pooja-id'],
  )
  assert.equal(getConversationCustomerId(parsed, customers), null)
})

test('parses real shopkeeper shorthand without ne-liye grammar', () => {
  const customers = [
    { name: 'Kiran' },
    { name: 'Kiran Store' },
    { name: 'Sita' },
    { name: 'Ramesh' },
  ]
  const shorthandLedger = {
    Kiran: 0,
    'Kiran Store': 0,
    Sita: 0,
    Ramesh: 0,
  }

  assert.deepEqual(
    parseMessage('Kiran 200 udhaar', shorthandLedger, [], customers),
    { kind: 'confirmation', contact: 'Kiran', amount: 200, transactionType: 'loan' },
  )
  assert.deepEqual(
    parseMessage('Sita 150 jama', shorthandLedger, [], customers),
    { kind: 'confirmation', contact: 'Sita', amount: 150, transactionType: 'repayment' },
  )
  assert.deepEqual(
    parseMessage('Kiran Store 100 udhaar', shorthandLedger, [], customers),
    { kind: 'confirmation', contact: 'Kiran Store', amount: 100, transactionType: 'loan' },
  )
  assert.deepEqual(
    parseMessage('Ramesh 50 jama', shorthandLedger, [], customers),
    { kind: 'confirmation', contact: 'Ramesh', amount: 50, transactionType: 'repayment' },
  )
})

test('a named customer always overrides the active chat customer', () => {
  const customers = [
    { id: 'ramesh-id', name: 'Ramesh' },
    { id: 'sita-id', name: 'Sita' },
  ]
  const parsed = parseMessage(
    'Sita 150 jama',
    { Ramesh: 300, Sita: 0 },
    [],
    customers,
    'Ramesh',
  )

  assert.equal(parsed.kind, 'confirmation')
  assert.equal(parsed.contact, 'Sita')
  assert.equal(
    getConversationCustomerId(parsed, customers, 'ramesh-id'),
    'sita-id',
  )
})

test('English, Hindi, and mixed-language names override the active chat', () => {
  const customers = [
    { id: 'ramesh-id', name: 'Ramesh' },
    { id: 'sita-id', name: 'Sita' },
    { id: 'mohan-id', name: 'Mohan' },
  ]
  const cases = [
    ['Sita 150 jama', 'Sita', 'sita-id'],
    ['सीता ने 100 जमा किया', 'Sita', 'sita-id'],
    ['Sita ने 100 jama किया', 'Sita', 'sita-id'],
  ]

  for (const [command, contact, customerId] of cases) {
    const parsed = parseMessage(
      command,
      { 'ramesh-id': 300, 'sita-id': 0, 'mohan-id': 200 },
      [],
      customers,
      'Ramesh',
      'ramesh-id',
    )
    assert.equal(parsed.contact, contact, command)
    assert.equal(parsed.customerId, customerId, command)
    assert.equal(
      getConversationCustomerId(parsed, customers, 'ramesh-id'),
      customerId,
      command,
    )
  }

  const balance = parseMessage(
    'Mohan ka kitna baki hai',
    { 'ramesh-id': 300, 'sita-id': 0, 'mohan-id': 200 },
    [],
    customers,
    'Ramesh',
    'ramesh-id',
  )
  assert.equal(balance.balance.customerId, 'mohan-id')
  assert.equal(balance.balance.amount, 200)
})

test('an unmatched explicit name never falls back to the active customer', () => {
  const parsed = parseMessage(
    'Nayan 150 jama',
    { 'ramesh-id': 300 },
    [],
    [{ id: 'ramesh-id', name: 'Ramesh' }],
    'Ramesh',
    'ramesh-id',
  )

  assert.notEqual(parsed.kind, 'confirmation')
  assert.equal(parsed.explicitCustomerMention, true)
  assert.equal(parsed.createCustomerSuggestion.suggestedName, 'nayan')
  assert.equal(
    getConversationCustomerId(parsed, [{ id: 'ramesh-id', name: 'Ramesh' }], 'ramesh-id'),
    null,
  )
})

test('an unmatched Hindi customer name never falls back to the active customer', () => {
  const customers = [{ id: 'ramesh-id', name: 'Ramesh' }]
  const parsed = parseMessage(
    'सीता ने 100 जमा किया',
    { 'ramesh-id': 300 },
    [],
    customers,
    'Ramesh',
    'ramesh-id',
  )

  assert.notEqual(parsed.kind, 'confirmation')
  assert.equal(parsed.explicitCustomerMention, true)
  assert.equal(
    getConversationCustomerId(parsed, customers, 'ramesh-id'),
    null,
  )
})

test('legacy duplicate-name ambiguity requires an explicit customer choice', () => {
  const customers = [
    { id: 'ramesh-one', name: 'Ramesh' },
    { id: 'ramesh-two', name: 'Ramesh' },
  ]
  const parsed = parseMessage('Ramesh 150 jama', {}, [], customers, 'Ramesh')

  assert.equal(parsed.kind, 'customer-picker')
  assert.equal(getConversationCustomerId(parsed, customers, 'ramesh-one'), null)
  assert.equal(getUnassignedMessageFeedback(parsed, null), null)
  assert.deepEqual(
    parsed.customerMatches.map(({ contact }) => contact.id).sort(),
    ['ramesh-one', 'ramesh-two'],
  )
  const sourceMessage = { id: 'source', customerId: null, role: 'user' }
  const pickerMessage = {
    ...parsed,
    id: 'picker',
    customerId: null,
    sourceMessageId: 'source',
  }
  assert.deepEqual(
    getCustomerConversationMessages([sourceMessage, pickerMessage], 'ramesh-one'),
    [sourceMessage, pickerMessage],
  )
})

test('reports the total outstanding for all customers', () => {
  const allCustomersLedger = { Ramesh: 2500, Rahul: 125, Geeta: -50 }
  const result = parseMessage('Sabka hisaab batao', allCustomersLedger, [])

  assert.equal(result.kind, 'reply')
  assert.equal(result.text, 'Sabka total baaki ₹2,625 hai.')
  assert.deepEqual(result.allSummary, { outstanding: 2625 })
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
