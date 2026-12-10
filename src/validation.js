export const MIN_PASSWORD_LENGTH = 8

export function isValidUpiId(value) {
  const upiId = value.trim()
  return upiId === '' ||
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}@[a-zA-Z0-9][a-zA-Z0-9.-]{0,63}$/.test(upiId)
}

export function isValidPasswordLength(password) {
  return password.length >= MIN_PASSWORD_LENGTH
}
