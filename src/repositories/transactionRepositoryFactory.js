import { isPositiveAmount } from '../amounts.js'

const transactionSelection = 'id, customer_id, type, amount, created_at, reversed_at, deleted_at, customers(name)'
export const TRANSACTION_PAGE_SIZE = 500

function mapTransaction(row) {
  const amount = Number(row.amount)
  const transactionType =
    row.type === 'udhaar' ? 'loan' :
      row.type === 'jama' ? 'repayment' :
        null

  if (!row.customer_id || !transactionType || !row.customers?.name || !isPositiveAmount(amount)) {
    throw new Error('Received an invalid transaction record from Supabase.')
  }

  return {
    id: row.id,
    customerId: row.customer_id,
    contact: row.customers.name,
    amount,
    transactionType,
    createdAt: new Date(row.created_at).getTime(),
    reversedAt: row.reversed_at ? new Date(row.reversed_at).getTime() : null,
    deletedAt: row.deleted_at ? new Date(row.deleted_at).getTime() : null,
  }
}

async function getMappedTransaction(client, id) {
  const { data, error } = await client
    .from('transactions')
    .select(transactionSelection)
    .eq('id', id)
    .single()

  if (error) throw error
  return mapTransaction(data)
}

export function createTransactionRepository({
  client,
  authenticateUser,
}) {
  async function getMappedTransactionById(id) {
    return getMappedTransaction(client, id)
  }

  return {
    async getPage({ offset = 0, limit = TRANSACTION_PAGE_SIZE } = {}) {
      if (!Number.isInteger(offset) || offset < 0) {
        throw new RangeError('Transaction page offset must be a non-negative integer.')
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > TRANSACTION_PAGE_SIZE) {
        throw new RangeError(`Transaction page size must be between 1 and ${TRANSACTION_PAGE_SIZE}.`)
      }

      const from = offset
      const to = offset + limit - 1
      const { data, error, count } = await client
        .from('transactions')
        .select(transactionSelection, { count: 'exact' })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)

      if (error) throw error
      if (!Number.isInteger(count) || count < 0) {
        throw new Error('Could not verify the complete transaction response.')
      }
      const expectedPageLength = Math.min(limit, Math.max(0, count - offset))
      if (!Array.isArray(data) || data.length !== expectedPageLength) {
        throw new Error('The transaction response was incomplete.')
      }

      return {
        transactions: data.map(mapTransaction),
        nextOffset: offset + data.length,
        totalCount: count,
        hasMore: offset + data.length < count,
      }
    },

    async getAll() {
      const transactions = []
      const transactionIds = new Set()
      let offset = 0
      let hasMore = true
      let expectedCount = null

      while (hasMore) {
        const page = await this.getPage({ offset, limit: TRANSACTION_PAGE_SIZE })
        if (expectedCount !== null && page.totalCount !== expectedCount) {
          throw new Error('The transaction response changed during synchronisation.')
        }
        expectedCount = page.totalCount
        for (const transaction of page.transactions) {
          if (transactionIds.has(transaction.id)) {
            throw new Error('The transaction response contained duplicate records.')
          }
          transactionIds.add(transaction.id)
        }
        transactions.push(...page.transactions)
        offset = page.nextOffset
        hasMore = page.hasMore
      }

      if (transactions.length !== expectedCount) {
        throw new Error('The transaction response was incomplete.')
      }
      return transactions
    },

    async getCustomerBalance(customerId) {
      const { data, error } = await client.rpc('get_customer_balance', {
        p_customer_id: customerId,
      })

      if (error) throw error
      const balance = Number(data)
      if (!Number.isFinite(balance)) {
        throw new Error('The server returned an invalid customer balance.')
      }
      return balance
    },

    async create({ customerId, amount, transactionType, idempotencyKey }, expectedUserId) {
      if (!isPositiveAmount(amount)) {
        throw new RangeError('Transaction amount must be greater than zero.')
      }
      if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() ||
        idempotencyKey.length > 64) {
        throw new RangeError('A valid transaction idempotency key is required.')
      }

      const type =
        transactionType === 'loan' ? 'udhaar' :
          transactionType === 'repayment' ? 'jama' :
            null

      if (!type) throw new Error(`Unsupported transaction type: ${transactionType}`)

      await authenticateUser(expectedUserId)
      const { data, error } = await client.rpc('create_transaction', {
        p_customer_id: customerId,
        p_type: type,
        p_amount: amount,
        p_idempotency_key: idempotencyKey,
      })

      if (error) throw error
      if (!data) throw new Error('Transaction create did not return a record.')
      return getMappedTransactionById(data)
    },

    async edit(id, { customerId, amount, transactionType }, expectedUserId) {
      await authenticateUser(expectedUserId)
      const type =
        transactionType === 'loan' ? 'udhaar' :
          transactionType === 'repayment' ? 'jama' :
            null
      if (!type) throw new Error(`Unsupported transaction type: ${transactionType}`)
      if (!isPositiveAmount(amount)) {
        throw new RangeError('Transaction amount must be greater than zero.')
      }

      const { data, error } = await client.rpc('edit_transaction', {
        p_transaction_id: id,
        p_customer_id: customerId,
        p_type: type,
        p_amount: amount,
      })
      if (error) throw error
      if (!data) throw new Error('Transaction edit did not return a record.')
      return getMappedTransactionById(id)
    },

    async reverse(id, expectedUserId) {
      await authenticateUser(expectedUserId)
      const { data, error } = await client.rpc('reverse_transaction', {
        p_transaction_id: id,
      })
      if (error) throw error
      if (!data) throw new Error('Transaction reverse did not return a record.')
      return getMappedTransactionById(id)
    },

    async delete(id, expectedUserId) {
      await authenticateUser(expectedUserId)
      const { data, error } = await client.rpc('delete_transaction', {
        p_transaction_id: id,
      })
      if (error) throw error
      if (!data) throw new Error('Transaction delete did not return a record.')
      return getMappedTransactionById(id)
    },

    async undo(id, expectedUserId) {
      await authenticateUser(expectedUserId)
      const { data, error } = await client.rpc('undo_transaction', {
        p_transaction_id: id,
      })
      if (error) throw error
      if (!data) throw new Error('Transaction undo did not return a record.')
      return getMappedTransactionById(id)
    },
  }
}
