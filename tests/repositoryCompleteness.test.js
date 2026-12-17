import assert from 'node:assert/strict'
import test from 'node:test'
import { createTransactionRepository } from '../src/repositories/transactionRepositoryFactory.js'

function createTransactionClient({ count, rows }) {
  return {
    from() {
      const query = {
        exactCount: false,
        select(_columns, options = {}) {
          query.exactCount = options.count === 'exact'
          return query
        },
        order() {
          return query
        },
        async range(from, to) {
          return {
            data: rows.slice(from, to + 1),
            count: query.exactCount ? count : null,
            error: null,
          }
        },
      }
      return query
    },
  }
}

const transaction = {
  id: 'transaction-1',
  customer_id: 'customer-1',
  type: 'udhaar',
  amount: 100,
  created_at: '2026-12-12T08:00:00.000Z',
  reversed_at: null,
  deleted_at: null,
  customers: { name: 'Ramesh' },
}

test('rejects transaction pages shorter than the exact server count', async () => {
  const repository = createTransactionRepository({
    client: createTransactionClient({ count: 2, rows: [transaction] }),
    authenticateUser: async (userId) => userId,
  })

  await assert.rejects(repository.getAll(), /transaction response was incomplete/)
})

test('rejects transaction responses without an exact server count', async () => {
  const repository = createTransactionRepository({
    client: createTransactionClient({ count: null, rows: [transaction] }),
    authenticateUser: async (userId) => userId,
  })

  await assert.rejects(repository.getAll(), /Could not verify the complete transaction response/)
})

test('rejects duplicate transaction identities in a complete-count response', async () => {
  const duplicate = { ...transaction }
  const repository = createTransactionRepository({
    client: createTransactionClient({ count: 2, rows: [transaction, duplicate] }),
    authenticateUser: async (userId) => userId,
  })

  await assert.rejects(repository.getAll(), /transaction response contained duplicate records/)
})
