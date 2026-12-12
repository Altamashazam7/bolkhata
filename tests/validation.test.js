import assert from 'node:assert/strict'
import test from 'node:test'
import {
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
  assert.equal(normalizeIndianMobile('919876543210'), '9876543210')
  assert.equal(normalizeIndianMobile('9876543210'), '9876543210')
  assert.equal(isValidIndianMobile('+91 98765-43210'), true)
  assert.equal(isValidIndianMobile('919876543210'), true)
  assert.equal(isValidIndianMobile('9876543210'), true)
})

test('rejects invalid Indian mobile formats', () => {
  for (const value of ['abc', '123', '11111', '987654321', '98765432101']) {
    assert.equal(isValidIndianMobile(value), false, value)
  }
})
