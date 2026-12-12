export function resolveCustomerSelection(message, selectedCustomer, customers) {
  const selectedId = typeof selectedCustomer === 'string'
    ? selectedCustomer
    : selectedCustomer?.id
  const selectedName = typeof selectedCustomer === 'string'
    ? null
    : selectedCustomer?.name

  const candidateIds = new Set(
    (message?.customerMatches ?? [])
      .map(({ contact }) => contact?.id)
      .filter(Boolean),
  )
  const candidateNames = new Set(
    (message?.customerMatches ?? [])
      .map(({ contact }) => contact?.name)
      .filter(Boolean),
  )

  if (selectedId) {
    const selectedCustomer = customers.find((customer) => customer.id === selectedId)
    if (selectedCustomer) return selectedCustomer
    if (candidateIds.size > 0 && !candidateIds.has(selectedId)) return null
    return null
  }

  if (!selectedName || (candidateNames.size > 0 && !candidateNames.has(selectedName))) {
    return null
  }
  return customers.find((customer) => customer.name === selectedName) ?? null
}
