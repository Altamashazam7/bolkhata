export function getMaskedCustomerPhone(phone) {
  if (typeof phone !== 'string') return ''
  const digits = phone.replace(/\D/gu, '')
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : ''
}

export function resolveCustomerSelection(message, selectedCustomer, customers = []) {
  const availableCustomers = Array.isArray(customers) ? customers : []
  const selectedId = typeof selectedCustomer === 'string'
    ? selectedCustomer
    : selectedCustomer?.id

  if (selectedId) {
    const matchedCustomer = availableCustomers.find((customer) => customer?.id === selectedId)
    if (matchedCustomer) {
      const candidates = Array.isArray(message?.customerMatches)
        ? message.customerMatches
        : []
      if (candidates.length > 0 &&
        !candidates.some((candidate) => candidate?.contact?.id === matchedCustomer.id)) {
        return null
      }
      return matchedCustomer
    }
    return null
  }
  return null
}
