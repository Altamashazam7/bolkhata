import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveExpectedUserId } from '../src/lib/authOwnership.js'

test('binds writes to the authenticated user that initiated them', () => {
  assert.equal(resolveExpectedUserId('user-one', 'user-one'), 'user-one')
  assert.equal(resolveExpectedUserId('user-one', undefined), 'user-one')
})

test('rejects writes after the active account changes or signs out', () => {
  assert.throws(
    () => resolveExpectedUserId('user-two', 'user-one'),
    /active account changed/,
  )
  assert.throws(
    () => resolveExpectedUserId(undefined, 'user-one'),
    /must be signed in/,
  )
})
