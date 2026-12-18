export function getCustomerConversationMessages(messages, customerId) {
  if (!customerId) return []
  const pendingSourceIds = new Set(
    messages
      .filter((message) => message.customerId == null && message.kind === 'customer-picker')
      .map((message) => message.sourceMessageId)
      .filter(Boolean),
  )
  return messages.filter((message) =>
    message.customerId === customerId ||
    (message.customerId == null &&
      (message.kind === 'customer-picker' || pendingSourceIds.has(message.id))),
  )
}

export function applyConversationTransactionAction(messages, transactionId, action, changes, context) {
  const statusByAction = {
    reverse: 'reversed',
    delete: 'deleted',
    undo: 'undone',
  }
  if (action !== 'edit' && !statusByAction[action]) {
    throw new Error(`Unsupported conversation transaction action: ${action}`)
  }

  return messages.map((message) => {
    let updatedMessage = message

    if (context?.ledger && message.balance?.customerId) {
      const balance = context.ledger[message.balance.customerId]
      if (typeof balance === 'number' && Number.isFinite(balance)) {
        updatedMessage = {
          ...updatedMessage,
          balance: {
            ...message.balance,
            amount: balance,
          },
        }
      }
    }

    if (context?.ledger && context?.customers && message.allSummary) {
      const outstanding = context.customers.reduce((total, customer) => {
        const balance = Number(context.ledger[customer.id] ?? 0)
        return total + (balance > 0 ? balance : 0)
      }, 0)
      updatedMessage = {
        ...updatedMessage,
        allSummary: {
          ...message.allSummary,
          outstanding,
        },
      }
    }

    if (message.kind === 'confirmation' && message.transactionId === transactionId) {
      updatedMessage = action === 'edit'
        ? {
          ...message,
          amount: changes.amount,
          transactionType: changes.transactionType ?? message.transactionType,
        }
        : {
          ...message,
          status: statusByAction[action],
          undoExpiresAt: null,
        }
    }

    if (message.todaySummary?.entries) {
      const entries = message.todaySummary.entries
        .map((transaction) => {
          if (transaction.id !== transactionId) return transaction
          if (action === 'edit') {
            return {
              ...transaction,
              amount: changes.amount,
              transactionType: changes.transactionType ?? transaction.transactionType,
            }
          }
          return null
        })
        .filter(Boolean)
      const todaySummary = {
        entries,
        loanTotal: entries.reduce(
          (total, transaction) =>
            total + (transaction.transactionType === 'loan' ? transaction.amount : 0),
          0,
        ),
        repaymentTotal: entries.reduce(
          (total, transaction) =>
            total + (transaction.transactionType === 'repayment' ? transaction.amount : 0),
          0,
        ),
      }
      updatedMessage = { ...updatedMessage, todaySummary }
    }

    return updatedMessage
  })
}

export function getConversationCustomerId(
  parsedMessage,
  customers = [],
  activeCustomerId,
) {
  const availableCustomers = Array.isArray(customers) ? customers : []
  if (!parsedMessage) {
    return availableCustomers.some((customer) => customer.id === activeCustomerId)
      ? activeCustomerId
      : null
  }
  const parsedCustomerId =
    parsedMessage?.customerId ?? parsedMessage?.matchAudit?.matchedCustomerId
  if (parsedMessage.kind === 'customer-picker') return null
  if (parsedCustomerId) {
    return availableCustomers.some((customer) => customer.id === parsedCustomerId)
      ? parsedCustomerId
      : null
  }
  if (
    parsedMessage.explicitCustomerMention ||
    parsedMessage.contact ||
    parsedMessage.balance?.contact
  ) return null
  return activeCustomerId &&
    availableCustomers.some((customer) => customer.id === activeCustomerId)
    ? activeCustomerId
    : null
}

export function getUnassignedMessageFeedback(parsedMessage, customerId) {
  if (!parsedMessage || customerId != null || parsedMessage.kind === 'customer-picker') {
    return null
  }

  const response = typeof parsedMessage.text === 'string'
    ? parsedMessage.text.trim()
    : ''
  return response
    ? `${response} No transaction was recorded.`
    : 'Could not identify a customer. No transaction was recorded.'
}

export function getCustomerSwitchOptions(customers, activeCustomerId) {
  return customers.map(({ id, name }) => ({
    id,
    name,
    isActive: id === activeCustomerId,
  }))
}

export function getCustomerScrollTop(scrollPositions, customerId, maxScrollTop) {
  const maximum = Math.max(0, maxScrollTop)
  const savedScrollTop = scrollPositions.get(customerId)
  return Number.isFinite(savedScrollTop)
    ? Math.min(Math.max(savedScrollTop, 0), maximum)
    : maximum
}

export function saveCustomerScrollPosition(
  scrollPositions,
  scrollCustomerId,
  activeCustomerId,
  scrollTop,
) {
  if (
    !activeCustomerId ||
    scrollCustomerId !== activeCustomerId ||
    !Number.isFinite(scrollTop)
  ) {
    return false
  }

  scrollPositions.set(activeCustomerId, Math.max(0, scrollTop))
  return true
}

export function isConversationNearBottom(scrollTop, scrollHeight, clientHeight, threshold = 80) {
  if (![scrollTop, scrollHeight, clientHeight].every(Number.isFinite)) return false
  return scrollHeight - clientHeight - scrollTop <= threshold
}

export function getPreservedScrollTop(previousTop, previousHeight, nextHeight) {
  if (![previousTop, previousHeight, nextHeight].every(Number.isFinite)) return 0
  return Math.max(0, previousTop + (nextHeight - previousHeight))
}

export function confirmConversationHistoryClear(confirmDialog) {
  return confirmDialog(
    'Clear all conversation history for this account? This will not delete ledger transactions.',
  )
}
