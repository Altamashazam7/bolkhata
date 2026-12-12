import { normalizeName } from './contactMatching.js'

function normalizePhone(phone) {
  return String(phone ?? '').replace(/\D/g, '')
}

export function filterCustomers(customers, query) {
  const normalizedQuery = normalizeName(query)
  const phoneQuery = normalizePhone(query)
  if (!normalizedQuery && !phoneQuery) return customers

  return customers.filter((customer) => {
    const nameMatch = normalizeName(customer.name).includes(normalizedQuery)
    const aliasMatch = (customer.aliases ?? customer.customer_aliases ?? [])
      .some((alias) => normalizeName(alias.alias ?? alias).includes(normalizedQuery))
    const phoneMatch = phoneQuery.length >= 3 &&
      normalizePhone(customer.phone).includes(phoneQuery)
    return nameMatch || aliasMatch || phoneMatch
  })
}
