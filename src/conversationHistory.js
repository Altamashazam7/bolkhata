export function getCustomerConversationMessages(messages, customerId, legacyCustomerId) {
  if (!customerId) return []

  return messages.filter((message) =>
    message.customerId === customerId ||
    (message.customerId == null && customerId === legacyCustomerId),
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

    if (context?.ledger && message.balance?.contact) {
      const balance = context.ledger[message.balance.contact]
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
        const balance = Number(context.ledger[customer.name] ?? 0)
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
