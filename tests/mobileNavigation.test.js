import assert from 'node:assert/strict'
import test from 'node:test'
import {
  navigateToMobileCustomer,
  pushMobileDialog,
  readMobileDialogId,
  readMobileNavigationState,
  replaceMobileInbox,
} from '../src/mobileNavigation.js'

function createHistory(initialState = { source: 'previous-page' }) {
  const entries = [{ state: initialState }]
  let index = 0

  return {
    entries,
    get length() {
      return entries.length
    },
    get state() {
      return entries[index].state
    },
    pushState(state) {
      entries.splice(index + 1)
      entries.push({ state })
      index += 1
    },
    replaceState(state) {
      entries[index] = { state }
    },
    back() {
      index = Math.max(0, index - 1)
    },
    forward() {
      index = Math.min(entries.length - 1, index + 1)
    },
  }
}

const accountA = 'account-a'
const accountB = 'account-b'
const customerIds = new Set(['ramesh-id', 'ramiz-id'])

test('mobile customer history supports Back and Forward without duplicate entries', () => {
  const history = createHistory()
  replaceMobileInbox(history, accountA)
  const inboxLength = history.length

  navigateToMobileCustomer(history, accountA, 'ramesh-id')
  assert.equal(history.length, inboxLength + 1)
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'chat', customerId: 'ramesh-id' },
  )

  navigateToMobileCustomer(history, accountA, 'ramesh-id')
  assert.equal(history.length, inboxLength + 1)

  history.back()
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'inbox' },
  )
  history.forward()
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'chat', customerId: 'ramesh-id' },
  )
})

test('switching customers replaces the chat entry and Forward restores the selected ID', () => {
  const history = createHistory()
  replaceMobileInbox(history, accountA)
  navigateToMobileCustomer(history, accountA, 'ramesh-id')
  const lengthAfterFirstChat = history.length

  navigateToMobileCustomer(history, accountA, 'ramiz-id')
  assert.equal(history.length, lengthAfterFirstChat)
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'chat', customerId: 'ramiz-id' },
  )

  history.back()
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'inbox' },
  )
  history.forward()
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'chat', customerId: 'ramiz-id' },
  )
})

test('customer history is account-scoped and rejects unavailable customer IDs', () => {
  const history = createHistory()
  replaceMobileInbox(history, accountA)
  navigateToMobileCustomer(history, accountA, 'ramesh-id')

  assert.equal(readMobileNavigationState(history.state, accountB, customerIds), null)
  assert.equal(
    readMobileNavigationState(history.state, accountA, new Set(['ramiz-id'])),
    null,
  )

  replaceMobileInbox(history, accountB)
  assert.deepEqual(
    readMobileNavigationState(history.state, accountB, new Set()),
    { view: 'inbox' },
  )
  assert.equal(readMobileNavigationState(history.state, accountA, customerIds), null)
})

test('modal history is bounded to one layer and carries no customer details', () => {
  const history = createHistory()
  replaceMobileInbox(history, accountA)
  navigateToMobileCustomer(history, accountA, 'ramesh-id')
  const chatLength = history.length

  pushMobileDialog(history, accountA, 'dialog-token-a')
  assert.equal(history.length, chatLength + 1)
  assert.equal(readMobileDialogId(history.state, accountA), 'dialog-token-a')
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'chat', customerId: 'ramesh-id' },
  )

  pushMobileDialog(history, accountA, 'dialog-token-b')
  assert.equal(history.length, chatLength + 1)
  assert.equal(readMobileDialogId(history.state, accountA), 'dialog-token-b')
  assert.equal(JSON.stringify(history.state).includes('Ramesh'), false)

  history.back()
  assert.equal(readMobileDialogId(history.state, accountA), null)
  assert.deepEqual(
    readMobileNavigationState(history.state, accountA, customerIds),
    { view: 'chat', customerId: 'ramesh-id' },
  )
})
