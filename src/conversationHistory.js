export function getCustomerConversationMessages(messages, customerId, legacyCustomerId) {
  if (!customerId) return []

  return messages.filter((message) =>
    message.customerId === customerId ||
    (message.customerId == null && customerId === legacyCustomerId),
  )
}

export function getConversationCustomerId(parsedMessage, activeContact, customers) {
  const contact = parsedMessage.contact ?? parsedMessage.balance?.contact ?? activeContact
  return customers.find((customer) => customer.name === contact)?.id ?? null
}

export function getCustomerSwitchOptions(customers, activeCustomerId) {
  return customers.map(({ id, name }) => ({
    id,
    name,
    isActive: id === activeCustomerId,
  }))
}

export function confirmConversationHistoryClear(confirmDialog) {
  return confirmDialog(
    'Clear all conversation history for this account? This will not delete ledger transactions.',
  )
}
