export function isPositiveAmount(amount) {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0
}

export function formatBalance(amount) {
  const absoluteAmount = Math.abs(amount)
  const formatted = absoluteAmount.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(absoluteAmount) ? 0 : 2,
    maximumFractionDigits: 2,
  })
  return amount < 0 ? `Advance ₹${formatted}` : `₹${formatted}`
}
