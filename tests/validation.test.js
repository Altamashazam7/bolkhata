import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isValidPasswordLength,
  isValidUpiId,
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
