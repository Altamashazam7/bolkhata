import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyConversationTransactionAction,
  confirmConversationHistoryClear,
  getConversationCustomerId,
  getCustomerConversationMessages,
  getCustomerSwitchOptions,
} from '../src/conversationHistory.js'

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

test('keeps unassigned legacy history in only the default customer timeline', () => {
  assert.deepEqual(
    getCustomerConversationMessages(messages, 'customer-one', 'customer-one'),
    [messages[0], messages[1], messages[3]],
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
      balance: { contact: 'Ramesh', amount: 100 },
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
      ledger: { Ramesh: -75, Rahul: 100 },
      customers: [{ name: 'Ramesh' }, { name: 'Rahul' }],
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
    getConversationCustomerId({ contact: 'Rahul' }, 'Ramesh', customers),
    'customer-two',
  )
  assert.equal(
    getConversationCustomerId({ balance: { contact: 'Rahul' } }, 'Ramesh', customers),
    'customer-two',
  )
})

test('uses the active customer when a message does not identify one', () => {
  assert.equal(
    getConversationCustomerId({}, 'Ramesh', [{ id: 'customer-one', name: 'Ramesh' }]),
    'customer-one',
  )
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

test('requires explicit confirmation before clearing all conversation history', () => {
  let prompt
  assert.equal(confirmConversationHistoryClear((message) => {
    prompt = message
    return false
  }), false)
  assert.match(prompt, /will not delete ledger transactions/)
  assert.equal(confirmConversationHistoryClear(() => true), true)
})
