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
