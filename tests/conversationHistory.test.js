import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  applyConversationTransactionAction,
  confirmConversationHistoryClear,
  getConversationCustomerId,
  getCustomerConversationMessages,
  getCustomerScrollTop,
  getCustomerSwitchOptions,
  getPreservedScrollTop,
  isConversationNearBottom,
  getUnassignedMessageFeedback,
  saveCustomerScrollPosition,
} from '../src/conversationHistory.js'
import { parseMessage } from '../src/messageParser.js'

const messages = [
  { id: 'one-a', customerId: 'customer-one' },
  { id: 'one-b', customerId: 'customer-one' },
  { id: 'two-a', customerId: 'customer-two' },
  { id: 'legacy' },
]

test('returns only messages assigned to the selected customer', () => {
  assert.deepEqual(
    getCustomerConversationMessages(messages, 'customer-two', 'customer-one'),
    [messages[2]],
  )
})

test('does not assign unassigned legacy history to a customer timeline', () => {
  assert.deepEqual(
    getCustomerConversationMessages(messages, 'customer-one', 'customer-one'),
    [messages[0], messages[1]],
  )
  assert.deepEqual(
    getCustomerConversationMessages(messages, 'customer-two', 'customer-one'),
    [messages[2]],
  )
})

test('keeps transaction confirmation cards aligned with edit, reverse, delete, and undo actions', () => {
  const original = [
    {
      id: 'message-one',
      kind: 'confirmation',
      transactionId: 'transaction-one',
      amount: 100,
      transactionType: 'loan',
      status: 'confirmed',
      undoExpiresAt: 123,
    },
    {
      id: 'message-two',
      kind: 'confirmation',
      transactionId: 'transaction-two',
      amount: 50,
      transactionType: 'repayment',
      status: 'confirmed',
      undoExpiresAt: 456,
    },
  ]

  const edited = applyConversationTransactionAction(original, 'transaction-one', 'edit', {
    amount: 175,
    transactionType: 'repayment',
  })
  assert.equal(edited[0].amount, 175)
  assert.equal(edited[0].transactionType, 'repayment')
  assert.equal(edited[0].status, 'confirmed')
  assert.equal(edited[1], original[1])

  for (const [action, expectedStatus] of [
    ['reverse', 'reversed'],
    ['delete', 'deleted'],
    ['undo', 'undone'],
  ]) {
    const updated = applyConversationTransactionAction(original, 'transaction-one', action)
    assert.equal(updated[0].status, expectedStatus, action)
    assert.equal(updated[0].undoExpiresAt, null, action)
    assert.equal(updated[1], original[1], action)
  }

  assert.equal(original[0].amount, 100)
  assert.equal(original[0].status, 'confirmed')
})

test('updates daily summary cards when their transaction is edited or removed', () => {
  const original = [{
    id: 'summary-message',
    kind: 'reply',
    todaySummary: {
      entries: [{
        id: 'transaction-one',
        amount: 100,
        transactionType: 'loan',
        contact: 'Ramesh',
      }],
      loanTotal: 100,
      repaymentTotal: 0,
    },
  }]

  const edited = applyConversationTransactionAction(
    original,
    'transaction-one',
    'edit',
    { amount: 175, transactionType: 'repayment' },
  )
  assert.equal(edited[0].todaySummary.entries[0].amount, 175)
  assert.equal(edited[0].todaySummary.entries[0].transactionType, 'repayment')
  assert.equal(edited[0].todaySummary.loanTotal, 0)
  assert.equal(edited[0].todaySummary.repaymentTotal, 175)

  for (const action of ['reverse', 'delete', 'undo']) {
    const updated = applyConversationTransactionAction(original, 'transaction-one', action)
    assert.equal(updated[0].todaySummary.entries.length, 0)
    assert.equal(updated[0].todaySummary.loanTotal, 0)
    assert.equal(updated[0].todaySummary.repaymentTotal, 0)
  }
})

test('recalculates balance and all-outstanding chat cards after mutations', () => {
  const original = [
    {
      id: 'balance-message',
      kind: 'reply',
      balance: { customerId: 'ramesh-id', contact: 'Ramesh', amount: 100 },
    },
    {
      id: 'outstanding-message',
      kind: 'reply',
      allSummary: { outstanding: 225 },
    },
  ]
  const updated = applyConversationTransactionAction(
    original,
    'transaction-one',
    'edit',
    { amount: 175, transactionType: 'repayment' },
    {
      ledger: { 'ramesh-id': -75, 'rahul-id': 100 },
      customers: [{ id: 'ramesh-id', name: 'Ramesh' }, { id: 'rahul-id', name: 'Rahul' }],
    },
  )

  assert.equal(updated[0].balance.amount, -75)
  assert.equal(updated[1].allSummary.outstanding, 100)
})

test('assigns a parsed customer or balance-query contact to its conversation', () => {
  const customers = [
    { id: 'customer-one', name: 'Ramesh' },
    { id: 'customer-two', name: 'Rahul' },
  ]

  assert.equal(
    getConversationCustomerId({ customerId: 'customer-two' }, customers, 'customer-one'),
    'customer-two',
  )
  assert.equal(
    getConversationCustomerId({ balance: { customerId: 'customer-two' }, customerId: 'customer-two' }, customers, 'customer-one'),
    'customer-two',
  )
})

test('uses parsed customer ID instead of the active chat customer', () => {
  const customers = [
    { id: 'ramesh-id', name: 'Ramesh' },
    { id: 'sita-id', name: 'Sita' },
  ]
  assert.equal(
    getConversationCustomerId({
      customerId: 'sita-id',
      matchAudit: { matchedCustomerId: 'sita-id' },
    }, customers, 'ramesh-id'),
    'sita-id',
  )
  assert.equal(
    getConversationCustomerId({}, customers, 'sita-id'),
    'sita-id',
  )
})

test('uses the active customer when a message does not identify one', () => {
  assert.equal(
    getConversationCustomerId({}, [{ id: 'customer-one', name: 'Ramesh' }], 'customer-one'),
    'customer-one',
  )
  assert.equal(
    getConversationCustomerId(
      { contact: 'Ramesh' },
      [
        { id: 'ramesh-one', name: 'Ramesh' },
        { id: 'ramesh-two', name: 'Ramesh' },
      ],
      'ramesh-two',
    ),
    null,
  )
})

test('does not trust stale or mismatched parsed customer ids', () => {
  const customers = [
    { id: 'ramesh-id', name: 'Ramesh' },
    { id: 'sita-id', name: 'Sita' },
  ]
  assert.equal(
    getConversationCustomerId(
      { customerId: 'stale-id', customerMatches: [] },
      customers,
      'ramesh-id',
    ),
    null,
  )
  assert.equal(
    getConversationCustomerId(
      { customerId: 'stale-id' },
      customers,
      'ramesh-id',
    ),
    null,
  )
})

test('keeps unresolved commands unassigned and surfaces feedback instead of dropping them', async () => {
  const customers = [{ id: 'ramesh-id', name: 'Ramesh' }]
  for (const command of ['Nayan 150 jama', 'सीता ने 100 जमा किया']) {
    const parsed = parseMessage(
      command,
      { 'ramesh-id': 300 },
      [],
      customers,
      'Ramesh',
      'ramesh-id',
    )
    const customerId = getConversationCustomerId(parsed, customers, 'ramesh-id')

    assert.notEqual(parsed.kind, 'confirmation')
    assert.equal(customerId, null)
    assert.match(
      getUnassignedMessageFeedback(parsed, customerId),
      /No transaction was recorded\./,
    )
  }

  const picker = {
    kind: 'customer-picker',
    sourceMessageId: 'user-message',
    customerId: null,
  }
  const messages = [
    { id: 'user-message', customerId: null, role: 'user' },
    picker,
  ]
  assert.equal(getUnassignedMessageFeedback(picker, null), null)
  assert.deepEqual(
    getCustomerConversationMessages(messages, 'ramesh-id'),
    messages,
  )

  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(appSource, /getUnassignedMessageFeedback\(parsed, customerId\)/)
  assert.match(appSource, /if \(unassignedFeedback\) showNotice\(unassignedFeedback, 'error'\)/)
})

test('provides customer-switch options with the current customer marked', () => {
  assert.deepEqual(
    getCustomerSwitchOptions([
      { id: 'customer-one', name: 'Ramesh' },
      { id: 'customer-two', name: 'Rahul' },
    ], 'customer-two'),
    [
      { id: 'customer-one', name: 'Ramesh', isActive: false },
      { id: 'customer-two', name: 'Rahul', isActive: true },
    ],
  )
})

test('restores a customer scroll position and defaults unseen conversations to the latest message', () => {
  const positions = new Map([
    ['customer-one', 180],
    ['customer-two', 1200],
  ])

  assert.equal(getCustomerScrollTop(positions, 'customer-one', 500), 180)
  assert.equal(getCustomerScrollTop(positions, 'customer-two', 500), 500)
  assert.equal(getCustomerScrollTop(positions, 'customer-new', 500), 500)
  assert.equal(getCustomerScrollTop(new Map([['customer-one', -10]]), 'customer-one', 500), 0)
})

test('does not save a stale scroll event for the newly selected customer', () => {
  const positions = new Map()

  assert.equal(saveCustomerScrollPosition(positions, 'customer-one', 'customer-two', 0), false)
  assert.equal(positions.has('customer-two'), false)
  assert.equal(getCustomerScrollTop(positions, 'customer-two', 500), 500)
})

test('stores positions only for the active conversation and restores them within its scroll range', () => {
  const positions = new Map()

  assert.equal(saveCustomerScrollPosition(positions, 'customer-one', 'customer-one', 180), true)
  assert.equal(getCustomerScrollTop(positions, 'customer-one', 500), 180)
  assert.equal(getCustomerScrollTop(positions, 'customer-one', 100), 100)
  assert.equal(getCustomerScrollTop(new Map(), 'customer-new', -10), 0)
})

test('conversation scroll helpers distinguish bottom-following from history reading', () => {
  assert.equal(isConversationNearBottom(920, 1000, 100), true)
  assert.equal(isConversationNearBottom(800, 1000, 100), false)
  assert.equal(getPreservedScrollTop(240, 1000, 1400), 640)
  assert.equal(getPreservedScrollTop(240, 1000, 800), 40)
})

test('requires explicit confirmation before clearing all conversation history', () => {
  let prompt
  assert.equal(confirmConversationHistoryClear((message) => {
    prompt = message
    return false
  }), false)
  assert.match(prompt, /will not delete ledger transactions/)
  assert.equal(confirmConversationHistoryClear(() => true), true)
})
