export function isPositiveAmount(amount) {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0
}
