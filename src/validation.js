export const MIN_PASSWORD_LENGTH = 8
export const INVALID_INDIAN_MOBILE_MESSAGE =
  'Enter a valid 10-digit Indian mobile number, with optional +91 or 91 prefix.'

const indianMobilePattern = /^(?:\+?91[\s-]?)?([6-9]\d{4}[\s-]?\d{5})$/

export function normalizeIndianMobile(value) {
  if (typeof value !== 'string') return ''
  const match = value.trim().match(indianMobilePattern)
  return match ? match[1].replace(/[\s-]/g, '') : ''
}

export function isValidIndianMobile(value) {
  const normalized = normalizeIndianMobile(value)
  return /^[6-9]\d{9}$/.test(normalized)
}

export function isValidUpiId(value) {
  const upiId = value.trim()
  return upiId === '' ||
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}@[a-zA-Z0-9][a-zA-Z0-9.-]{0,63}$/.test(upiId)
}

export function isValidPasswordLength(password) {
  return password.length >= MIN_PASSWORD_LENGTH
}
