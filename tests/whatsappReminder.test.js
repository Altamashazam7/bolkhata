import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createWhatsAppReminderUrl } from '../src/whatsappReminder.js'

test('desktop and mobile reminder links open in a separate tab', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const links = [...appSource.matchAll(/<a[\s\S]*?href=\{reminderUrl\}[\s\S]*?<\/a>/g)]

  assert.equal(links.length, 2)
  for (const [link] of links) {
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener noreferrer"/)
  }
})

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

test('adds shop and UPI details when they are configured', () => {
  const link = createWhatsAppReminderUrl('9876543210', 'Ramesh', 1200, {
    shop_name: 'Mitra Kirana',
    upi_id: 'mitra@upi',
  })
  const message = new URL(link).searchParams.get('text')

  assert.ok(message.includes('Namaste Ramesh ji,'))
  assert.ok(message.includes('Aapka ₹1,200 baaki hai.'))
  assert.ok(message.endsWith('Shop: Mitra Kirana\n\nUPI ID: mitra@upi'))
})

test('returns no link when a phone number contains no digits', () => {
  assert.equal(createWhatsAppReminderUrl('  + - ', 'Ramesh', 0), null)
})

test('prepends 91 to a 10-digit phone number', () => {
  const link = createWhatsAppReminderUrl('9876543210', 'Ramesh', 1200)
  const url = new URL(link)

  assert.equal(url.pathname, '/919876543210')
})

test('does not create a reminder when balance is zero or negative', () => {
  assert.equal(createWhatsAppReminderUrl('9876543210', 'Ramesh', 0), null)
  assert.equal(createWhatsAppReminderUrl('9876543210', 'Ramesh', -250), null)
})

test('rejects phone numbers outside WhatsApp international length limits', () => {
  assert.equal(createWhatsAppReminderUrl('123456789', 'Ramesh', 100), null)
  assert.equal(createWhatsAppReminderUrl('1234567890', 'Ramesh', 100), null)
  assert.equal(createWhatsAppReminderUrl('1234567890123456', 'Ramesh', 100), null)
})

test('normalizes the international dialing prefix and rejects invalid balances', () => {
  const link = createWhatsAppReminderUrl('0091 98765 43210', 'Ramesh', 100)

  assert.equal(new URL(link).pathname, '/919876543210')
  assert.equal(createWhatsAppReminderUrl('9876543210', 'Ramesh', Number.NaN), null)
})
