import { isPositiveAmount } from './amounts.js'

export function buildLedger(customers, transactions) {
  const ledger = {}
  const customerIds = new Set()

  for (const customer of customers) {
    if (!customer.id) {
      throw new Error('Cannot build a ledger without a customer ID.')
    }
    customerIds.add(customer.id)
    ledger[customer.id] = 0
  }

  for (const transaction of transactions) {
    if (!transaction.customerId || !customerIds.has(transaction.customerId)) {
      throw new Error('Cannot build a ledger from a transaction with an unknown customer ID.')
    }
    if (transaction.deletedAt || transaction.deleted_at ||
      transaction.reversedAt || transaction.reversed_at) continue
    if (!isPositiveAmount(transaction.amount)) {
      throw new Error('Cannot build a ledger from an invalid transaction amount.')
    }

    const delta = transaction.transactionType === 'loan'
      ? transaction.amount
      : transaction.transactionType === 'repayment'
        ? -transaction.amount
        : null
    if (delta === null) throw new Error('Cannot build a ledger from an unsupported transaction type.')

    ledger[transaction.customerId] = Math.round(
      (ledger[transaction.customerId] + delta + Number.EPSILON) * 100,
    ) / 100
  }

  return ledger
}
