import assert from 'node:assert/strict'
import test from 'node:test'
import { createWhatsAppReminderUrl } from '../src/whatsappReminder.js'

test('creates a WhatsApp reminder link with the required message', () => {
  const link = createWhatsAppReminderUrl('+91 98765-43210', 'Ramesh', 1200)
  const url = new URL(link)

  assert.equal(url.origin, 'https://wa.me')
  assert.equal(url.pathname, '/919876543210')
  assert.equal(url.searchParams.get('text'), [
    'Namaste Ramesh ji,',
    '',
    'Aapka ₹1,200 baaki hai.',
    '',
    'Kripya suvidha anusar jama kar dein.',
    '',
    'Dhanyawaad.',
  ].join('\n'))
})

test('returns no link when a phone number contains no digits', () => {
  assert.equal(createWhatsAppReminderUrl('  + - ', 'Ramesh', 0), null)
})
