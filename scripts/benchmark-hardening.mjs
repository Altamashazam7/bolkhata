import { performance } from 'node:perf_hooks'
import {
  createTransactionRepository,
  TRANSACTION_PAGE_SIZE,
} from '../src/repositories/transactionRepositoryFactory.js'

const customerCount = 1_000
const transactionCount = 10_000
const transactions = Array.from({ length: transactionCount }, (_, index) => ({
  id: `transaction-${index}`,
  customer_id: `customer-${index % customerCount}`,
  type: index % 2 === 0 ? 'udhaar' : 'jama',
  amount: (index % 500) + 1,
  created_at: new Date(1_700_000_000_000 + index).toISOString(),
  reversed_at: null,
  deleted_at: null,
  customers: { name: `Customer ${index % customerCount}` },
}))

let pageRequests = 0
const client = {
  from() {
    const query = {
      select() { return query },
      order() { return query },
      async range(from, to) {
        pageRequests += 1
        return {
          data: transactions.slice(from, to + 1),
          error: null,
        }
      },
    }
    return query
  },
  async rpc(name, parameters) {
    if (name !== 'get_customer_balance') throw new Error(`Unexpected RPC: ${name}`)
    const customerTransactions = transactions.filter((transaction) =>
      transaction.customer_id === parameters.p_customer_id &&
      transaction.deleted_at === null &&
      transaction.reversed_at === null,
    )
    return {
      data: customerTransactions.reduce((balance, transaction) =>
        balance + (transaction.type === 'udhaar' ? transaction.amount : -transaction.amount), 0),
      error: null,
    }
  },
}

const repository = createTransactionRepository({
  client,
  authenticateUser: async (userId) => userId,
})

const startedAt = performance.now()
const loaded = await repository.getAll()
const balance = await repository.getCustomerBalance('customer-0')
const elapsedMs = performance.now() - startedAt
const expectedPages = Math.ceil(transactionCount / TRANSACTION_PAGE_SIZE)

console.log(JSON.stringify({
  customers: customerCount,
  transactions: transactionCount,
  pageSize: TRANSACTION_PAGE_SIZE,
  pageRequests,
  expectedPages,
  loadedTransactions: loaded.length,
  balance,
  elapsedMs: Number(elapsedMs.toFixed(2)),
}, null, 2))
