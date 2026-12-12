export function isTransactionActive(transaction) {
  return !transaction.deletedAt && !transaction.deleted_at &&
    !transaction.reversedAt && !transaction.reversed_at
}

export function applyTransactionMutation(transactions, mutation) {
  const now = new Date().toISOString()
  return transactions.map((transaction) => {
    if (transaction.id !== mutation.id) return transaction
    if (mutation.action === 'edit') {
      return { ...transaction, ...mutation.changes }
    }
    if (mutation.action === 'reverse') {
      return { ...transaction, reversedAt: now }
    }
    if (mutation.action === 'delete') {
      return { ...transaction, deletedAt: now }
    }
    throw new Error(`Unsupported transaction action: ${mutation.action}`)
  })
}

export function getOutstandingTotal(customers, ledger) {
  return customers.reduce((total, customer) => {
    const balance = Number(ledger[customer.name] ?? 0)
    return total + (balance > 0 ? balance : 0)
  }, 0)
}
