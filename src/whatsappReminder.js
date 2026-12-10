import { formatRupees } from './messageParser.js'

export function createWhatsAppReminderUrl(phone, customerName, balance) {
  if (balance <= 0) return null

  if (typeof phone !== 'string') return null

  const phoneDigits = phone.replace(/\D/g, '')
  if (!phoneDigits) return null
  const internationalPhone = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits

  const message = [
    `Namaste ${customerName} ji,`,
    '',
    `Aapka ${formatRupees(balance)} baaki hai.`,
    '',
    'Kripya suvidha anusar jama kar dein.',
    '',
    'Dhanyawaad.',
  ].join('\n')

  return `https://wa.me/${internationalPhone}?text=${encodeURIComponent(message)}`
}
