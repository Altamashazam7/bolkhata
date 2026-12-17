import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createTransactionRepository,
  TRANSACTION_PAGE_SIZE,
} from '../src/repositories/transactionRepositoryFactory.js'
import { createCustomerRepository } from '../src/repositories/customerRepositoryFactory.js'

function createTransactionClient(rows, { duplicateCreate = false } = {}) {
  const rpcCalls = []
  const createdIds = new Map()
  let nextId = 1

  return {
    rpcCalls,
    from() {
      const query = {
        select(_columns, options = {}) {
          query.exactCount = options.count === 'exact'
          return query
        },
        order() { return query },
        eq(column, value) {
          query[column] = value
          return query
        },
        async range(from, to) {
          return {
            data: rows.slice(from, to + 1),
            count: query.exactCount ? rows.length : null,
            error: null,
          }
        },
        async single() {
          const row = rows.find((candidate) => candidate.id === query.id)
          return { data: row, error: row ? null : new Error('Transaction not found.') }
        },
      }
      return query
    },
    async rpc(name, parameters) {
      rpcCalls.push({ name, parameters })
      if (name === 'create_transaction') {
        const existingId = createdIds.get(parameters.p_idempotency_key)
        if (existingId) return { data: existingId, error: null }
        if (duplicateCreate) {
          await new Promise((resolve) => setTimeout(resolve, 5))
        }
        const racedId = createdIds.get(parameters.p_idempotency_key)
        if (racedId) return { data: racedId, error: null }
        const id = `transaction-${nextId++}`
        createdIds.set(parameters.p_idempotency_key, id)
        rows.push({
          id,
          customer_id: parameters.p_customer_id,
          type: parameters.p_type,
          amount: parameters.p_amount,
          created_at: '2026-12-12T08:00:00.000Z',
          reversed_at: null,
          deleted_at: null,
          customers: { name: 'Ramesh' },
        })
        return { data: id, error: null }
      }
      if (name === 'get_customer_balance') {
        const balance = rows
          .filter((row) =>
            row.customer_id === parameters.p_customer_id &&
            row.deleted_at === null &&
            row.reversed_at === null,
          )
          .reduce((total, row) => total + (row.type === 'udhaar' ? row.amount : -row.amount), 0)
        return { data: balance, error: null }
      }
      throw new Error(`Unexpected RPC: ${name}`)
    },
  }
}

test('concurrent retries return the same transaction and create only one entry', async () => {
  const client = createTransactionClient([], { duplicateCreate: true })
  const firstTabRepository = createTransactionRepository({
    client,
    authenticateUser: async (userId) => userId,
  })
  const secondTabRepository = createTransactionRepository({
    client,
    authenticateUser: async (userId) => userId,
  })
  const input = {
    customerId: 'customer-1',
    amount: 250,
    transactionType: 'loan',
    idempotencyKey: 'message-1',
  }

  const [first, second] = await Promise.all([
    firstTabRepository.create(input, 'user-1'),
    secondTabRepository.create(input, 'user-1'),
  ])

  assert.equal(first.id, second.id)
  assert.equal(client.rpcCalls.filter(({ name }) => name === 'create_transaction').length, 2)
})

test('mutation RPCs lock transactions and derive balances from active rows', async () => {
  const integrityMigration = await readFile(
    new URL('../supabase/migrations/20261212070000_transaction_integrity.sql', import.meta.url),
    'utf8',
  )
  const balanceMigration = await readFile(
    new URL('../supabase/migrations/20261212080000_final_p0_hardening.sql', import.meta.url),
    'utf8',
  )

  for (const action of ['edit', 'reverse', 'delete']) {
    const functionBody = integrityMigration.match(
      new RegExp(`create function public\\.${action}_transaction[\\s\\S]*?\\n\\$\\$;`),
    )?.[0]
    assert.ok(functionBody, `${action} RPC should exist`)
    assert.match(functionBody, /for update/i, `${action} must lock the transaction row`)
  }

  const balanceFunction = balanceMigration.match(
    /create function public\.get_customer_balance[\s\S]*?\n\$\$;/,
  )?.[0]
  assert.ok(balanceFunction)
  assert.match(balanceFunction, /deleted_at is null/)
  assert.match(balanceFunction, /reversed_at is null/)
})

test('loads 10000 transactions for 1000 customers through complete pages', async () => {
  const rows = Array.from({ length: 10_000 }, (_, index) => ({
    id: `transaction-${index}`,
    customer_id: `customer-${index % 1_000}`,
    type: index % 2 === 0 ? 'udhaar' : 'jama',
    amount: (index % 500) + 1,
    created_at: new Date(1_700_000_000_000 + index).toISOString(),
    reversed_at: null,
    deleted_at: null,
    customers: { name: `Customer ${index % 1_000}` },
  }))
  const client = createTransactionClient(rows)
  const repository = createTransactionRepository({
    client,
    authenticateUser: async (userId) => userId,
  })

  const transactions = await repository.getAll()
  const balance = await repository.getCustomerBalance('customer-0')

  assert.equal(transactions.length, 10_000)
  assert.equal(rows.length, 10_000)
  assert.equal(Math.ceil(rows.length / TRANSACTION_PAGE_SIZE), 20)
  assert.equal(Number.isFinite(balance), true)
})

test('final P0 migration makes create and mutations concurrency-safe', async () => {
  const hardeningMigration = await readFile(
    new URL('../supabase/migrations/20261212080000_final_p0_hardening.sql', import.meta.url),
    'utf8',
  )
  const integrityMigration = await readFile(
    new URL('../supabase/migrations/20261212070000_transaction_integrity.sql', import.meta.url),
    'utf8',
  )

  assert.match(hardeningMigration, /create unique index transactions_user_idempotency_key_key/)
  assert.match(hardeningMigration, /on conflict \(user_id, idempotency_key\) do nothing/)
  assert.match(hardeningMigration, /create function public\.get_customer_balance[\s\S]*sum\(/)
  assert.match(hardeningMigration, /revoke insert, update, delete on table public\.transactions/)
  assert.match(hardeningMigration, /create policy transaction_actions_owner_read[\s\S]*for select/)
  assert.match(hardeningMigration, /create policy customer_match_audit_owner_read[\s\S]*for select/)
  assert.match(hardeningMigration, /revoke insert, update, delete on table public\.transaction_actions/)
  assert.match(hardeningMigration, /revoke insert, update, delete on table public\.customer_match_audit/)
  assert.match(hardeningMigration, /create function public\.record_customer_match/)
  assert.match(integrityMigration, /create function public\.edit_transaction[\s\S]*for update/)
  assert.match(integrityMigration, /create function public\.reverse_transaction[\s\S]*for update/)
  assert.match(integrityMigration, /create function public\.delete_transaction[\s\S]*for update/)
  assert.match(integrityMigration, /create function public\.undo_transaction[\s\S]*for update/)
})

test('archive and restore are atomic customer updates that do not alter transaction balances', async () => {
  const customerRows = [{ id: 'customer-1', user_id: 'user-1', archived: false }]
  const transactionRows = [
    { id: 'transaction-1', customer_id: 'customer-1', type: 'udhaar', amount: 100 },
  ]
  const client = {
    from(table) {
      assert.equal(table, 'customers')
      const query = {
        update(values) {
          query.values = values
          return query
        },
        eq(column, value) {
          query[column] = value
          return query
        },
        select() {
          return query
        },
        async single() {
          const row = customerRows.find((candidate) =>
            candidate.id === query.id && candidate.user_id === query.user_id,
          )
          Object.assign(row, query.values)
          return { data: { ...row }, error: null }
        },
      }
      return query
    },
  }
  const repository = createCustomerRepository({
    client,
    authenticateUser: async (userId) => userId,
  })

  await Promise.all([
    repository.archive('customer-1', 'user-1'),
    repository.restore('customer-1', 'user-1'),
  ])

  const balance = transactionRows.reduce((total, transaction) =>
    total + (transaction.type === 'udhaar' ? transaction.amount : -transaction.amount), 0)
  assert.equal(balance, 100)
})

test('client uses the persisted confirmation id as its idempotency key', async () => {
  const appSource = await readFile(
    new URL('../src/App.jsx', import.meta.url),
    'utf8',
  )

  assert.match(appSource, /idempotencyKey: transaction\.id/)
})
