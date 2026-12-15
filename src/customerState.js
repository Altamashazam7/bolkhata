export function upsertCustomer(customers, customer) {
  if (!Array.isArray(customers) || !customer?.id) {
    throw new TypeError('A customer with an ID is required.')
  }

  const existingIndex = customers.findIndex((entry) => entry.id === customer.id)
  if (existingIndex === -1) return [...customers, customer]

  return customers.flatMap((entry, index) => {
    if (index === existingIndex) return [customer]
    return entry.id === customer.id ? [] : [entry]
  })
}
