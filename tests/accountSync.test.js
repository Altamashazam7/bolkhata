import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createAccountSyncChannel } from '../src/accountSync.js'
import { buildLedger } from '../src/ledger.js'

test('refreshes other tabs for the same account without notifying another account', async (t) => {
  if (typeof globalThis.BroadcastChannel !== 'function') {
    t.skip('BroadcastChannel is unavailable in this test runtime.')
    return
  }

  let firstTabRefreshes = 0
  let sameAccountRefreshes = 0
  let otherAccountRefreshes = 0
  let resolveSameAccountRefresh
  const sameAccountRefresh = new Promise((resolve) => {
    resolveSameAccountRefresh = resolve
  })
  const firstTab = createAccountSyncChannel('user-1', () => { firstTabRefreshes += 1 })
  const sameAccountTab = createAccountSyncChannel('user-1', () => {
    sameAccountRefreshes += 1
    resolveSameAccountRefresh()
  })
  const otherAccountTab = createAccountSyncChannel('user-2', () => { otherAccountRefreshes += 1 })

  let timeout
  if (!firstTab || !sameAccountTab || !otherAccountTab) {
    firstTab?.close()
    sameAccountTab?.close()
    otherAccountTab?.close()
    return
  }

  try {
    firstTab.announceUpdate()
    await Promise.race([
      sameAccountRefresh,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Timed out waiting for the account update.')), 1000)
      }),
    ])

    assert.equal(firstTabRefreshes, 0)
    assert.equal(sameAccountRefreshes, 1)
    assert.equal(otherAccountRefreshes, 0)
  } finally {
    clearTimeout(timeout)
    firstTab.close()
    sameAccountTab.close()
    otherAccountTab.close()
  }
})

test('uses storage events to refresh same-account tabs when BroadcastChannel is unavailable', () => {
  const listeners = new Set()
  const createEnvironment = () => {
    const environment = {
      addEventListener(type, listener) {
        if (type === 'storage') listeners.add({ environment, listener })
      },
      removeEventListener(type, listener) {
        if (type === 'storage') {
          for (const entry of listeners) {
            if (entry.environment === environment && entry.listener === listener) {
              listeners.delete(entry)
            }
          }
        }
      },
      localStorage: {
        setItem(key, value) {
          for (const entry of listeners) {
            if (entry.environment !== environment) entry.listener({ key, newValue: value })
          }
        },
      },
    }
    return environment
  }
  const firstEnvironment = createEnvironment()
  const secondEnvironment = createEnvironment()
  const otherAccountEnvironment = createEnvironment()
  let firstRefreshes = 0
  let secondRefreshes = 0
  let otherAccountRefreshes = 0
  const firstTab = createAccountSyncChannel('user-1', () => { firstRefreshes += 1 }, firstEnvironment)
  const secondTab = createAccountSyncChannel('user-1', () => { secondRefreshes += 1 }, secondEnvironment)
  const otherAccountTab = createAccountSyncChannel(
    'user-2',
    () => { otherAccountRefreshes += 1 },
    otherAccountEnvironment,
  )

  try {
    firstTab.announceUpdate()
    assert.equal(firstRefreshes, 0)
    assert.equal(secondRefreshes, 1)
    assert.equal(otherAccountRefreshes, 0)
  } finally {
    firstTab.close()
    secondTab.close()
    otherAccountTab.close()
  }
})

test('both tabs converge after all requested concurrent ledger operation pairs', async (t) => {
  const scenarios = [
    {
      name: 'Create + Create',
      transactions: [],
      operations: [
        (state) => state.create('one', 10, 'loan'),
        (state) => state.create('two', 15, 'loan'),
      ],
      expectedBalance: 25,
    },
    {
      name: 'Create + Jama',
      transactions: [],
      operations: [
        (state) => state.create('one', 20, 'loan'),
        (state) => state.create('two', 8, 'repayment'),
      ],
      expectedBalance: 12,
    },
    {
      name: 'Edit + Edit',
      transactions: [
        { id: 'one', amount: 10, transactionType: 'loan' },
        { id: 'two', amount: 2, transactionType: 'repayment' },
      ],
      operations: [
        (state) => state.edit('one', 12),
        (state) => state.edit('two', 5),
      ],
      expectedBalance: 7,
    },
    {
      name: 'Reverse + Jama',
      transactions: [{ id: 'one', amount: 20, transactionType: 'loan' }],
      operations: [
        (state) => state.reverse('one'),
        (state) => state.create('two', 6, 'repayment'),
      ],
      expectedBalance: -6,
    },
    {
      name: 'Delete + Undo',
      transactions: [
        { id: 'one', amount: 10, transactionType: 'loan' },
        { id: 'two', amount: 20, transactionType: 'loan' },
      ],
      operations: [
        (state) => state.delete('one'),
        (state) => state.undo('two'),
      ],
      expectedBalance: 0,
    },
    {
      name: 'Archive + Create',
      transactions: [],
      operations: [
        (state) => { state.customer.archived = true },
        (state) => state.create('one', 7, 'loan'),
      ],
      expectedBalance: 7,
    },
    {
      name: 'Restore + Create',
      transactions: [],
      archived: true,
      operations: [
        (state) => { state.customer.archived = false },
        (state) => state.create('one', 11, 'loan'),
      ],
      expectedBalance: 11,
    },
  ]

  for (const [index, scenario] of scenarios.entries()) {
    await t.test(scenario.name, async () => {
      const customer = { id: 'customer-1', name: 'Amit', archived: scenario.archived ?? false }
      const transactions = scenario.transactions.map((transaction) => ({
        ...transaction,
        customerId: customer.id,
        contact: customer.name,
        createdAt: 1,
        deletedAt: null,
        reversedAt: null,
      }))
      const balances = [0, 0]
      const channels = new Set()
      class TestBroadcastChannel {
        constructor(name) {
          this.name = name
          this.listeners = new Set()
          channels.add(this)
        }

        addEventListener(type, listener) {
          if (type === 'message') this.listeners.add(listener)
        }

        postMessage(data) {
          for (const peer of channels) {
            if (peer === this || peer.name !== this.name) continue
            queueMicrotask(() => {
              for (const listener of peer.listeners) listener({ data })
            })
          }
        }

        close() {
          channels.delete(this)
        }
      }
      const environment = { BroadcastChannel: TestBroadcastChannel }
      const refresh = (tab) => {
        balances[tab] = buildLedger([customer], transactions).Amit
      }
      const userId = `scenario-${index}`
      const tabs = [0, 1].map((tab) =>
        createAccountSyncChannel(userId, () => refresh(tab), environment),
      )
      const state = {
        customer,
        create(id, amount, transactionType) {
          transactions.push({
            id,
            customerId: customer.id,
            contact: customer.name,
            amount,
            transactionType,
            createdAt: 1,
            deletedAt: null,
            reversedAt: null,
          })
        },
        edit(id, amount) {
          const transaction = transactions.find((entry) => entry.id === id)
          transaction.amount = amount
        },
        reverse(id) {
          transactions.find((entry) => entry.id === id).reversedAt = 2
        },
        delete(id) {
          transactions.find((entry) => entry.id === id).deletedAt = 2
        },
        undo(id) {
          transactions.find((entry) => entry.id === id).deletedAt = 2
        },
      }

      try {
        refresh(0)
        refresh(1)
        await Promise.all(scenario.operations.map(async (operation, tab) => {
          await new Promise((resolve) => setTimeout(resolve, tab))
          operation(state)
          refresh(tab)
          tabs[tab].announceUpdate()
        }))
        await new Promise((resolve) => setTimeout(resolve, 5))

        assert.equal(balances[0], scenario.expectedBalance)
        assert.equal(balances[1], scenario.expectedBalance)
        assert.equal(new Set(transactions.map(({ id }) => id)).size, transactions.length)
      } finally {
        tabs.forEach((channel) => channel.close())
        channels.clear()
      }
    })

  }
})

test('App refreshes locally and broadcasts after committed account mutations', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(
    appSource,
    /const announceAccountDataChange = useCallback\(\(\) => \{\s*requestAccountRefresh\(\)\s*accountSyncChannel\.current\?\.announceUpdate\(\)/,
  )
  assert.match(appSource, /setLedgerSyncing\(true\)\s*setDataReload\(\(current\) => current \+ 1\)/)
  assert.match(appSource, /ledgerSyncing \? 'Updating…' : formatBalance\(ledger\[customer\.name\] \?\? 0\)/)
  assert.match(appSource, /ledgerSyncing \? 'Updating…' : formatRupees\(getOutstandingTotal/)

  for (const handler of [
    'saveCustomer',
    'archiveSelectedCustomer',
    'restoreSelectedCustomer',
    'confirmEntry',
    'undoEntry',
    'handleTransactionAction',
  ]) {
    const handlerStart = appSource.indexOf(`function ${handler}(`)
    assert.notEqual(handlerStart, -1, `${handler} should exist`)
    const nextHandler = appSource.indexOf('\n  async function ', handlerStart + 1)
    const handlerSource = appSource.slice(handlerStart, nextHandler === -1 ? undefined : nextHandler)
    assert.match(handlerSource, /announceAccountDataChange\(\)/, `${handler} should refresh both tabs`)
  }
})
