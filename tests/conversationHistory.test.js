import assert from 'node:assert/strict'
import test from 'node:test'
import {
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
