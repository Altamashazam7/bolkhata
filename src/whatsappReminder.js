import { formatRupees } from './messageParser.js'

export function createWhatsAppReminderUrl(phone, customerName, balance) {
  const phoneDigits = phone.replace(/\D/g, '')
  if (!phoneDigits) return null

  const message = [
    `Namaste ${customerName} ji,`,
    '',
    `Aapka ${formatRupees(balance)} baaki hai.`,
    '',
    'Kripya suvidha anusar jama kar dein.',
    '',
    'Dhanyawaad.',
  ].join('\n')

  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`
}
