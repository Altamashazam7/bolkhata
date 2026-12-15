import { formatRupees } from './messageParser.js'

export function createWhatsAppReminderUrl(phone, customerName, balance, shopProfile, customerId) {
  if (typeof balance !== 'number' || !Number.isFinite(balance) || balance <= 0) return null
  if (typeof phone !== 'string') return null

  let phoneDigits = phone.replace(/\D/g, '')
  if (phoneDigits.startsWith('00')) phoneDigits = phoneDigits.slice(2)
  if (!phoneDigits) return null
  if (phoneDigits.length === 10) {
    if (!/^[6-9]\d{9}$/.test(phoneDigits)) return null
    phoneDigits = `91${phoneDigits}`
  }
  if (phoneDigits.length < 11 || phoneDigits.length > 15 || phoneDigits.startsWith('0')) {
    return null
  }

  const message = [
    `Namaste ${customerName} ji,`,
    '',
    `Aapka ${formatRupees(balance)} baaki hai.`,
    '',
    'Kripya suvidha anusar jama kar dein.',
    '',
    'Dhanyawaad.',
  ]
  const shopName = typeof shopProfile?.shop_name === 'string'
    ? shopProfile.shop_name.trim()
    : ''
  const upiId = typeof shopProfile?.upi_id === 'string'
    ? shopProfile.upi_id.trim()
    : ''

  if (shopName) message.push('', `Shop: ${shopName}`)
  if (upiId) message.push('', `UPI ID: ${upiId}`)

  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message.join('\n'))}`
}
