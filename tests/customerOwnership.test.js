import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createCustomerRepository } from '../src/repositories/customerRepositoryFactory.js'

function createOwnerScopedClient(rowsByTable, { reportedCounts = {}, pageLimits = {} } = {}) {
  const filters = []

  return {
    filters,
    from(table) {
      const query = {
        filters: [],
        select(_columns, options = {}) {
          query.exactCount = options.count === 'exact'
          return query
        },
        eq(column, value) {
          query.filters.push([column, value])
          return query
        },
        order() {
          return query
        },
        async range(from, to) {
          filters.push({ table, filters: query.filters })
          const userId = query.filters.find(([column]) => column === 'user_id')?.[1]
          const rows = (rowsByTable[table] ?? []).filter((row) => row.user_id === userId)
          return {
            data: rows.slice(from, Math.min(to + 1, from + (pageLimits[table] ?? Infinity))),
            count: query.exactCount
              ? Object.hasOwn(reportedCounts, table) ? reportedCounts[table] : rows.length
              : null,
            error: null,
          }
        },
      }
      return query
    },
  }
}

test('customer matching loads customers and aliases only for the authenticated owner', async () => {
  const client = createOwnerScopedClient({
    customers: [
      { id: 'customer-a', user_id: 'user-a', name: 'Mahfooz' },
      { id: 'customer-b', user_id: 'user-b', name: 'Mahfooz' },
    ],
    customer_aliases: [
      {
        id: 'alias-a',
        user_id: 'user-a',
        customer_id: 'customer-a',
        alias: 'महफूज',
      },
      {
        id: 'alias-b',
        user_id: 'user-b',
        customer_id: 'customer-b',
        alias: 'মাহফুজ',
      },
    ],
  })
  const repository = createCustomerRepository({
    client,
    authenticateUser: async (expectedUserId) => expectedUserId,
  })

  const userACustomers = await repository.getAll('user-a')
  const userBCustomers = await repository.getAll('user-b')

  assert.deepEqual(userACustomers.map(({ id }) => id), ['customer-a'])
  assert.deepEqual(userACustomers[0].aliases.map(({ alias }) => alias), ['महफूज'])
  assert.deepEqual(userBCustomers.map(({ id }) => id), ['customer-b'])
  assert.deepEqual(userBCustomers[0].aliases.map(({ alias }) => alias), ['মাহফুজ'])
  assert.deepEqual(
    client.filters.map(({ table, filters }) => ({
      table,
      userFilter: filters.find(([column]) => column === 'user_id'),
    })),
    [
      { table: 'customers', userFilter: ['user_id', 'user-a'] },
      { table: 'customer_aliases', userFilter: ['user_id', 'user-a'] },
      { table: 'customers', userFilter: ['user_id', 'user-b'] },
      { table: 'customer_aliases', userFilter: ['user_id', 'user-b'] },
    ],
  )
})

test('rejects a customer response whose exact count exceeds returned rows', async () => {
  const client = createOwnerScopedClient(
    { customers: [{ id: 'customer-a', user_id: 'user-a', name: 'Ramesh' }] },
    { reportedCounts: { customers: 2 } },
  )
  const repository = createCustomerRepository({
    client,
    authenticateUser: async (expectedUserId) => expectedUserId,
  })

  await assert.rejects(repository.getAll('user-a'), /customer response was incomplete/)
})

test('identity migration and RLS enforce per-user aliases and audit ownership', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261211093000_customer_identity.sql', import.meta.url),
    'utf8',
  )

  assert.match(migration, /create unique index customer_aliases_user_alias_key[\s\S]*\(user_id, normalized_alias\)/)
  assert.match(migration, /create table public\.customer_aliases[\s\S]*user_id uuid/)
  assert.match(migration, /create table public\.customer_match_audit[\s\S]*user_id uuid/)
  assert.match(migration, /create policy customer_aliases_owner_access[\s\S]*user_id = \(select auth\.uid\(\)\)[\s\S]*with check \(user_id = \(select auth\.uid\(\)\)\)/)
  assert.match(migration, /create policy customer_match_audit_owner_access[\s\S]*user_id = \(select auth\.uid\(\)\)[\s\S]*with check \(user_id = \(select auth\.uid\(\)\)\)/)
  assert.match(migration, /alter table public\.customer_aliases enable row level security/)
  assert.match(migration, /alter table public\.customer_match_audit enable row level security/)
})

test('identity repository scopes alias writes and uses a server-controlled audit function', async () => {
  const repositorySource = await readFile(
    new URL('../src/repositories/customerIdentityRepositoryFactory.js', import.meta.url),
    'utf8',
  )

  assert.match(repositorySource, /\.from\('customer_aliases'\)[\s\S]*\.eq\('user_id', userId\)/)
  assert.match(repositorySource, /\.update\(values\)[\s\S]*\.eq\('user_id', userId\)/)
  assert.match(repositorySource, /\.rpc\('record_customer_match'/)
  assert.doesNotMatch(repositorySource, /\.from\('customer_match_audit'\)[\s\S]*\.insert/)
})

test('restores archived customers only within the authenticated owner', async () => {
  const rows = [
    { id: 'customer-a', user_id: 'user-a', name: 'Ramesh', archived: true },
    { id: 'customer-b', user_id: 'user-b', name: 'Ramesh', archived: true },
  ]
  const updates = []
  const client = {
    from(table) {
      assert.equal(table, 'customers')
      const query = {
        update(values) {
          updates.push(values)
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
          const row = rows.find((candidate) =>
            candidate.id === query.id && candidate.user_id === query.user_id,
          )
          if (!row) throw new Error('Customer not found.')
          return { data: { ...row, ...updates.at(-1) }, error: null }
        },
      }
      return query
    },
  }
  const repository = createCustomerRepository({
    client,
    authenticateUser: async (expectedUserId) => expectedUserId,
  })

  const restored = await repository.restore('customer-a', 'user-a')

  assert.equal(restored.archived, false)
  assert.deepEqual(updates, [{ archived: false }])
})
