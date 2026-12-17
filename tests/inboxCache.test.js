import assert from 'node:assert/strict'
import test from 'node:test'
import {
  INBOX_CACHE_VERSION,
  clearInboxCache,
  createInboxCacheSnapshot,
  inspectInboxCache,
  isInboxCacheDowngrade,
  readBootInboxCache,
  readInboxCache,
  replaceInboxCache,
  writeInboxCache,
} from '../src/inboxCache.js'

function createStorage() {
  const entries = new Map()
  return {
    entries,
    get length() {
      return entries.size
    },
    key(index) {
      return [...entries.keys()][index] ?? null
    },
    getItem(key) {
      return entries.get(key) ?? null
    },
    setItem(key, value) {
      entries.set(key, value)
    },
    removeItem(key) {
      entries.delete(key)
    },
  }
}

function createSnapshot(userId, overrides = {}) {
  return createInboxCacheSnapshot({
    userId,
    customers: [{ id: `${userId}-customer`, name: 'Ramesh', aliases: [] }],
    balances: { [`${userId}-customer`]: 500 },
    activity: { [`${userId}-customer`]: { text: 'Recent activity', time: '10:00 AM' } },
    summary: { todayCollection: 250 },
    updatedAt: '2026-12-16T10:00:00.000Z',
    ...overrides,
  })
}

test('creates and reads a versioned customer inbox snapshot', () => {
  const storage = createStorage()
  const snapshot = createSnapshot('account-a')

  assert.equal(snapshot.version, INBOX_CACHE_VERSION)
  assert.equal(writeInboxCache(snapshot, storage), true)
  assert.deepEqual(readInboxCache('account-a', storage), snapshot)
})

test('cached inbox retains searchable customer metadata, balances, and activity for offline reads', () => {
  const storage = createStorage()
  const snapshot = createSnapshot('account-a')
  writeInboxCache(snapshot, storage)

  const cachedInbox = readInboxCache('account-a', storage)
  assert.equal(cachedInbox.customers[0].name, 'Ramesh')
  assert.deepEqual(cachedInbox.customers[0].aliases, [])
  assert.equal(cachedInbox.balances['account-a-customer'], 500)
  assert.deepEqual(cachedInbox.activity['account-a-customer'], {
    text: 'Recent activity',
    time: '10:00 AM',
  })
})

test('restores a single cached account at boot before authentication completes', () => {
  const storage = createStorage()
  const snapshot = createSnapshot('account-a')
  writeInboxCache(snapshot, storage)
  storage.removeItem('bolkhata:inbox:active-account')

  assert.deepEqual(readBootInboxCache(storage), snapshot)
  assert.equal(storage.getItem('bolkhata:inbox:active-account'), 'account-a')
})

test('classifies missing, empty, populated, and stale cache states', () => {
  const storage = createStorage()
  assert.equal(inspectInboxCache('account-a', storage).state, 'no-cache')

  const emptySnapshot = createSnapshot('account-a', {
    customers: [],
    balances: {},
    activity: {},
    summary: { todayCollection: 0 },
  })
  storage.setItem(
    `bolkhata:inbox:v${INBOX_CACHE_VERSION}:account-a`,
    JSON.stringify(emptySnapshot),
  )
  assert.equal(inspectInboxCache('account-a', storage).state, 'empty')
  assert.equal(readBootInboxCache(storage), null)

  const populatedSnapshot = createSnapshot('account-b')
  storage.setItem(
    `bolkhata:inbox:v${INBOX_CACHE_VERSION}:account-b`,
    JSON.stringify(populatedSnapshot),
  )
  const populated = inspectInboxCache('account-b', storage, Date.parse('2026-12-18T00:00:00.000Z'))
  assert.equal(populated.state, 'stale')
  assert.equal(populated.population, 'populated')
  assert.equal(populated.stale, true)
})

test('rejects empty snapshots instead of persisting an empty inbox', () => {
  const storage = createStorage()
  const emptySnapshot = createSnapshot('account-a', {
    customers: [],
    balances: {},
    activity: {},
    summary: { todayCollection: 0 },
  })

  assert.equal(writeInboxCache(emptySnapshot, storage), false)
  assert.equal(inspectInboxCache('account-a', storage).state, 'no-cache')
})

test('reports corrupted snapshots and refuses to restore them', () => {
  const storage = createStorage()
  const key = `bolkhata:inbox:v${INBOX_CACHE_VERSION}:account-a`
  storage.setItem(key, '{invalid')

  assert.equal(inspectInboxCache('account-a', storage).state, 'corrupted')
  assert.equal(readBootInboxCache(storage), null)
})

test('prevents a smaller incoming snapshot from downgrading populated cache', () => {
  const storage = createStorage()
  const original = createSnapshot('account-a', {
    customers: [
      { id: 'one', name: 'Ramesh', aliases: [] },
      { id: 'two', name: 'Sita', aliases: [] },
    ],
    balances: { one: 500, two: 200 },
    activity: {
      one: { text: 'Recent activity', time: '10:00 AM' },
      two: { text: 'Earlier activity', time: '9:00 AM' },
    },
  })
  writeInboxCache(original, storage)

  const smaller = createSnapshot('account-a')
  assert.equal(isInboxCacheDowngrade(original, smaller), true)
  assert.equal(writeInboxCache(smaller, storage), false)
  assert.deepEqual(readInboxCache('account-a', storage), original)
})

test('authoritative complete snapshots apply deletions and confirmed empty accounts', () => {
  const storage = createStorage()
  const original = createSnapshot('account-a', {
    customers: [
      { id: 'one', name: 'Ramesh', aliases: [] },
      { id: 'two', name: 'Mohan', aliases: [] },
    ],
    balances: { one: 500, two: 200 },
    activity: {
      one: { text: 'Recent activity', time: '10:00 AM' },
      two: { text: 'Earlier activity', time: '9:00 AM' },
    },
  })
  writeInboxCache(original, storage)

  const deleted = createSnapshot('account-a')
  assert.equal(replaceInboxCache(deleted, storage), true)
  assert.deepEqual(readInboxCache('account-a', storage), deleted)

  const empty = createSnapshot('account-a', {
    customers: [],
    balances: {},
    activity: {},
    summary: { todayCollection: 0 },
  })
  assert.equal(replaceInboxCache(empty, storage), true)
  assert.deepEqual(readInboxCache('account-a', storage), empty)
  assert.equal(inspectInboxCache('account-a', storage).state, 'empty')
})

test('does not guess between cached accounts when no active account is recorded', () => {
  const storage = createStorage()
  writeInboxCache(createSnapshot('account-a'), storage)
  writeInboxCache(createSnapshot('account-b'), storage)
  storage.removeItem('bolkhata:inbox:active-account')

  assert.equal(readBootInboxCache(storage), null)
})

test('does not select another account when the active account cache is unavailable', () => {
  const storage = createStorage()
  storage.setItem('bolkhata:inbox:active-account', 'account-a')
  writeInboxCache(createSnapshot('account-b'), storage)
  storage.setItem('bolkhata:inbox:active-account', 'account-a')

  assert.equal(readBootInboxCache(storage), null)
  assert.equal(storage.getItem('bolkhata:inbox:active-account'), null)
})

test('isolates cached inbox data by account and clears it on logout', () => {
  const storage = createStorage()
  const accountA = createSnapshot('account-a')
  const accountB = createSnapshot('account-b')

  writeInboxCache(accountA, storage)
  writeInboxCache(accountB, storage)
  storage.setItem('bolkhata:inbox:v1:account-a', JSON.stringify({ old: true }))

  assert.equal(readInboxCache('account-a', storage).customers[0].id, 'account-a-customer')
  assert.equal(readInboxCache('account-b', storage).customers[0].id, 'account-b-customer')
  assert.equal(clearInboxCache('account-a', storage), true)
  assert.equal(readInboxCache('account-a', storage), null)
  assert.equal(storage.getItem('bolkhata:inbox:v1:account-a'), null)
  assert.notEqual(readInboxCache('account-b', storage), null)
  assert.deepEqual(readBootInboxCache(storage), accountB)
  assert.equal(clearInboxCache('account-b', storage), true)
  assert.equal(storage.getItem('bolkhata:inbox:active-account'), null)
})

test('invalidates an unsupported cache version', () => {
  const storage = createStorage()
  const snapshot = createSnapshot('account-a')
  const key = [...storage.entries.keys()][0] ??
    `bolkhata:inbox:v${INBOX_CACHE_VERSION}:account-a`
  storage.setItem(key, JSON.stringify({ ...snapshot, version: INBOX_CACHE_VERSION - 1 }))

  assert.equal(readInboxCache('account-a', storage), null)
  assert.equal(storage.getItem(key), null)
})

test('rejects malformed or cross-account cache entries', () => {
  const storage = createStorage()
  const snapshot = createSnapshot('account-a')
  const key = `bolkhata:inbox:v${INBOX_CACHE_VERSION}:account-a`
  storage.setItem(key, JSON.stringify({ ...snapshot, userId: 'account-b' }))

  assert.equal(readInboxCache('account-a', storage), null)
  assert.equal(storage.getItem(key), null)
})
