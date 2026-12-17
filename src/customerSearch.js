import { getNameMatchQuality, normalizeName } from './contactMatching.js'

function normalizePhone(phone) {
  return String(phone ?? '').replace(/\D/g, '')
}

export function filterCustomers(customers, query) {
  const normalizedQuery = normalizeName(query)
  const phoneQuery = normalizePhone(query)
  if (!normalizedQuery && !phoneQuery) return customers

  return customers.filter((customer) => {
    const nameMatch = getNameMatchQuality(query, customer.name) !== null
    const aliasMatch = (customer.aliases ?? customer.customer_aliases ?? [])
      .some((alias) =>
        getNameMatchQuality(query, alias.alias ?? alias) !== null,
      )
    const phoneMatch = phoneQuery.length >= 3 &&
      normalizePhone(customer.phone).includes(phoneQuery)
    return nameMatch || aliasMatch || phoneMatch
  })
}
