import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  clearCustomerDraft,
  getCustomerDraft,
  getCustomerDraftKey,
  readCustomerDrafts,
  saveCustomerDraft,
  writeCustomerDrafts,
} from '../src/customerDrafts.js'

function createStorage() {
  const entries = new Map()
  return {
    getItem(key) {
      return entries.get(key) ?? null
    },
    setItem(key, value) {
      entries.set(key, value)
    },
  }
}

test('drafts restore after switching away from and back to a customer', () => {
  const rameshKey = getCustomerDraftKey('account-1', 'ramesh')
  const ramizKey = getCustomerDraftKey('account-1', 'ramiz')
  const drafts = saveCustomerDraft({}, rameshKey, '500 udhar for rice and oil')

  assert.equal(getCustomerDraft(drafts, ramizKey), '')
  assert.equal(getCustomerDraft(drafts, rameshKey), '500 udhar for rice and oil')
})

test('drafts are isolated by account even when customer IDs match', () => {
  const firstAccountKey = getCustomerDraftKey('account-1', 'customer-1')
  const secondAccountKey = getCustomerDraftKey('account-2', 'customer-1')
  const drafts = saveCustomerDraft({}, firstAccountKey, 'first account draft')

  assert.equal(getCustomerDraft(drafts, secondAccountKey), '')
  assert.equal(getCustomerDraft(drafts, firstAccountKey), 'first account draft')
})

test('drafts persist across reloads without crossing account or customer boundaries', () => {
  const storage = createStorage()
  const rameshKey = getCustomerDraftKey('account-1', 'ramesh')
  const ramizKey = getCustomerDraftKey('account-1', 'ramiz')
  const otherAccountKey = getCustomerDraftKey('account-2', 'ramesh')
  const drafts = saveCustomerDraft(
    saveCustomerDraft({}, rameshKey, '850 udhar'),
    otherAccountKey,
    'private draft for account 2',
  )

  assert.equal(writeCustomerDrafts(drafts, storage), true)
  const restoredDrafts = readCustomerDrafts(storage)

  assert.equal(getCustomerDraft(restoredDrafts, rameshKey), '850 udhar')
  assert.equal(getCustomerDraft(restoredDrafts, ramizKey), '')
  assert.equal(getCustomerDraft(restoredDrafts, otherAccountKey), 'private draft for account 2')
})

test('clearing a sent draft preserves all other customer and account drafts', () => {
  const sentKey = getCustomerDraftKey('account-1', 'ramesh')
  const otherCustomerKey = getCustomerDraftKey('account-1', 'ramiz')
  const otherAccountKey = getCustomerDraftKey('account-2', 'ramesh')
  const drafts = saveCustomerDraft(
    saveCustomerDraft(
      saveCustomerDraft({}, sentKey, 'sent text'),
      otherCustomerKey,
      'keep for Ramiz',
    ),
    otherAccountKey,
    'keep for other account',
  )

  const remainingDrafts = clearCustomerDraft(drafts, sentKey)

  assert.equal(getCustomerDraft(remainingDrafts, sentKey), '')
  assert.equal(getCustomerDraft(remainingDrafts, otherCustomerKey), 'keep for Ramiz')
  assert.equal(getCustomerDraft(remainingDrafts, otherAccountKey), 'keep for other account')
})

test('the composer reads the active account/customer draft and send clears its captured key', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')

  assert.match(
    appSource,
    /getCustomerDraftKey\(authenticatedUserId, activeCustomer\?\.id\)/,
  )
  assert.match(appSource, /setDraft=\{updateCurrentDraft\}/)
  assert.match(appSource, /const draftKeyToClear = currentDraftKey/)
  assert.match(appSource, /clearDraft\(draftKeyToClear\)/)
})
