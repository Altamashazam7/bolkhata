import { isPositiveAmount } from './amounts.js'

export function buildLedger(customers, transactions, defaults = {}) {
  const ledger = { ...defaults }
  const customerNames = new Set()

  for (const customer of customers) {
    customerNames.add(customer.name)
    ledger[customer.name] = 0
  }

  for (const transaction of transactions) {
    if (!customerNames.has(transaction.contact)) continue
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

    ledger[transaction.contact] = Math.round(
      (ledger[transaction.contact] + delta + Number.EPSILON) * 100,
    ) / 100
  }

  return ledger
}
