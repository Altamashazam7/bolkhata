export const MIN_PASSWORD_LENGTH = 8

export function normalizeIndianMobile(value) {
  if (typeof value !== 'string') return ''
  const digits = value.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  return digits.length === 10 ? digits : ''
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
