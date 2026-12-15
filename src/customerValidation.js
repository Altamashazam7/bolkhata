import { normalizeName } from './contactMatching.js'
import { normalizeIndianMobile } from './validation.js'

export function hasDuplicateCustomerName(name, customers, excludeId) {
  const normalizedName = normalizeName(name)
  return Boolean(normalizedName) && customers.some((customer) =>
    customer.id !== excludeId && normalizeName(customer.name) === normalizedName,
  )
}

export function hasDuplicateCustomerPhone(phone, customers, excludeId) {
  const normalizedPhone = normalizeIndianMobile(phone)
  return Boolean(normalizedPhone) && customers.some((customer) =>
    customer.id !== excludeId &&
    normalizeIndianMobile(customer.phone ?? '') === normalizedPhone,
  )
}
