import { normalizeName } from './contactMatching.js'

const MAX_CUSTOMER_RESULTS = 8

function normalizePhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '')
  return digits.length > 10 && digits.startsWith('91') ? digits.slice(2) : digits
}

export function searchCustomersByPriority(customers, query) {
  const normalizedQuery = normalizeName(String(query ?? ''))
  const phoneQuery = normalizePhone(query)
  if (!normalizedQuery && phoneQuery.length < 3) return []

  return customers
    .map((customer, index) => {
      const name = normalizeName(customer.name)
      const aliases = (customer.aliases ?? customer.customer_aliases ?? [])
        .map((alias) => normalizeName(alias.alias ?? alias))
      const phoneMatch = phoneQuery.length >= 3 &&
        normalizePhone(customer.phone).includes(phoneQuery)
      const aliasMatch = normalizedQuery &&
        aliases.some((alias) => alias.includes(normalizedQuery))

      let priority = Number.POSITIVE_INFINITY
      if (normalizedQuery && name === normalizedQuery) priority = 0
      else if (aliasMatch) priority = 1
      else if (phoneMatch) priority = 2
      else if (normalizedQuery && name.includes(normalizedQuery)) priority = 3

      return { customer, index, priority }
    })
    .filter((result) => Number.isFinite(result.priority))
    .sort((left, right) => left.priority - right.priority || left.index - right.index)
    .slice(0, MAX_CUSTOMER_RESULTS)
    .map(({ customer, priority }) => ({ customer, priority }))
}

export function mergeMessageContext(messages, contextMessages) {
  const byId = new Map(messages.map((message) => [message.id, message]))
  for (const message of contextMessages) {
    if (!byId.has(message.id)) byId.set(message.id, message)
  }

  const allMessages = [...byId.values()]
  const messagesWithoutSequence = allMessages.filter(
    (message) => !Number.isFinite(Number(message.sequence)),
  )
  const sequencedMessages = allMessages
    .filter((message) => Number.isFinite(Number(message.sequence)))
    .sort((left, right) => Number(left.sequence) - Number(right.sequence))

  return [...messagesWithoutSequence, ...sequencedMessages]
}

export function getMessageSearchSnippet(text, maxLength = 140) {
  const snippet = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (snippet.length <= maxLength) return snippet
  return `${snippet.slice(0, maxLength - 1).trimEnd()}…`
}
