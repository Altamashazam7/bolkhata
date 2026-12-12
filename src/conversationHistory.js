export function getCustomerConversationMessages(messages, customerId, legacyCustomerId) {
  if (!customerId) return []

  return messages.filter((message) =>
    message.customerId === customerId ||
    (message.customerId == null && customerId === legacyCustomerId),
  )
}

export function applyConversationTransactionAction(messages, transactionId, action, changes) {
  const statusByAction = {
    reverse: 'reversed',
    delete: 'deleted',
    undo: 'undone',
  }
  if (action !== 'edit' && !statusByAction[action]) {
    throw new Error(`Unsupported conversation transaction action: ${action}`)
  }

  return messages.map((message) => {
    if (message.kind !== 'confirmation' || message.transactionId !== transactionId) {
      return message
    }

    if (action === 'edit') {
      return {
        ...message,
        amount: changes.amount,
        transactionType: changes.transactionType ?? message.transactionType,
      }
    }

    return {
      ...message,
      status: statusByAction[action],
      undoExpiresAt: null,
    }
  })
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
