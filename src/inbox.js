import { formatRupees } from './messageParser.js'

export function getInboxBalancePresentation(balance) {
  if (balance > 0) {
    return { label: `${formatRupees(balance)} Due`, tone: 'owed' }
  }
  if (balance < 0) {
    return { label: `${formatRupees(Math.abs(balance))} Advance`, tone: 'advance' }
  }
  return { label: `${formatRupees(0)} Settled`, tone: 'settled' }
}

export function getInboxBalanceState(balance) {
  if (balance > 0) return 'Due'
  if (balance < 0) return 'Advance'
  return 'Settled'
}

export function filterInboxCustomers(customers, balances, filter) {
  if (filter === 'All') return [...customers]
  return customers.filter((customer) =>
    getInboxBalanceState(balances[customer.id] ?? 0) === filter,
  )
}

export function sortInboxCustomers(customers, balances) {
  const priority = { Due: 0, Advance: 1, Settled: 2 }
  return customers
    .map((customer, index) => ({ customer, index }))
    .sort((left, right) => {
      const leftBalance = balances[left.customer.id] ?? 0
      const rightBalance = balances[right.customer.id] ?? 0
      const leftState = getInboxBalanceState(leftBalance)
      const rightState = getInboxBalanceState(rightBalance)
      const stateOrder = priority[leftState] - priority[rightState]

      if (stateOrder !== 0) return stateOrder
      if (leftState === 'Due' && leftBalance !== rightBalance) {
        return rightBalance - leftBalance
      }
      return left.index - right.index
    })
    .map(({ customer }) => customer)
}

export function getCustomerLastActivity(messages, customerId) {
  const lastMessage = messages.reduce(
    (latest, message) => message.customerId === customerId ? message : latest,
    null,
  )

  if (!lastMessage) return { text: 'No activity', time: '—' }

  const text = typeof lastMessage.text === 'string' ? lastMessage.text.trim() : ''
  const activity = text ||
    (lastMessage.kind === 'confirmation' && Number.isFinite(lastMessage.amount)
      ? `${formatRupees(lastMessage.amount)} ${lastMessage.transactionType === 'loan' ? 'udhar' : 'jama'}`
      : 'Activity recorded')

  return {
    text: activity,
    time: typeof lastMessage.time === 'string' && lastMessage.time
      ? lastMessage.time
      : '—',
  }
}
