import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  INVALID_INDIAN_MOBILE_MESSAGE,
  isValidIndianMobile,
  isValidPasswordLength,
  isValidUpiId,
  normalizeIndianMobile,
  MIN_PASSWORD_LENGTH,
} from '../src/validation.js'

test('accepts blank optional UPI IDs and common VPA formats', () => {
  assert.equal(isValidUpiId(''), true)
  assert.equal(isValidUpiId('  '), true)
  assert.equal(isValidUpiId('shop.name@okaxis'), true)
  assert.equal(isValidUpiId('9876543210@ybl'), true)
})

test('rejects malformed or oversized UPI IDs', () => {
  assert.equal(isValidUpiId('shopname'), false)
  assert.equal(isValidUpiId('@okaxis'), false)
  assert.equal(isValidUpiId('shop@'), false)
  assert.equal(isValidUpiId(`${'a'.repeat(65)}@okaxis`), false)
})

test('requires a stronger minimum length for new and recovered passwords', () => {
  assert.equal(isValidPasswordLength('a'.repeat(MIN_PASSWORD_LENGTH)), true)
  assert.equal(isValidPasswordLength('a'.repeat(MIN_PASSWORD_LENGTH - 1)), false)
})

test('accepts and normalizes valid Indian mobile formats', () => {
  assert.equal(normalizeIndianMobile('+91 98765-43210'), '9876543210')
  assert.equal(normalizeIndianMobile('+919876543210'), '9876543210')
  assert.equal(normalizeIndianMobile('919876543210'), '9876543210')
  assert.equal(normalizeIndianMobile('9876543210'), '9876543210')
  assert.equal(isValidIndianMobile('+91 98765-43210'), true)
  assert.equal(isValidIndianMobile('919876543210'), true)
  assert.equal(isValidIndianMobile('9876543210'), true)
})

test('rejects invalid Indian mobile formats', () => {
  for (const value of [
    'abc',
    '123',
    '11111',
    '987654321',
    '98765432101',
    'abc9876543210',
    '98765@43210',
    '98765.43210',
  ]) {
    assert.equal(isValidIndianMobile(value), false, value)
    assert.equal(normalizeIndianMobile(value), '', value)
  }
})

test('shop and customer forms use the clear shared phone validation message', async () => {
  const [accountScreens, appSource] = await Promise.all([
    readFile(new URL('../src/components/AccountScreens.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'),
  ])

  assert.equal(
    INVALID_INDIAN_MOBILE_MESSAGE,
    'Enter a valid 10-digit Indian mobile number, with optional +91 or 91 prefix.',
  )
  assert.match(accountScreens, /phone\.trim\(\) && !isValidIndianMobile\(phone\)/)
  assert.match(accountScreens, /phone: phone\.trim\(\) \? normalizeIndianMobile\(phone\) : null/)
  assert.match(appSource, /phone\.trim\(\) && !isValidIndianMobile\(phone\)/)
  assert.match(appSource, /setError\(INVALID_INDIAN_MOBILE_MESSAGE\)/)
})
