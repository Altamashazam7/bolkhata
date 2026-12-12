import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertAliasCanBeConfirmed,
  buildConfirmedAlias,
  getAuditCustomerId,
} from '../src/customerIdentity.js'

test('builds a confirmed alias with normalized identity and usage metadata', () => {
  const alias = buildConfirmedAlias({
    userId: 'user-1',
    customerId: 'customer-1',
    alias: 'महफूज',
    sourceLanguage: 'devanagari',
    existing: { usage_count: 2 },
    now: '2026-12-11T10:00:00.000Z',
  })

  assert.deepEqual(alias, {
    user_id: 'user-1',
    customer_id: 'customer-1',
    alias: 'महफूज',
    normalized_alias: 'महफ ज',
    source_language: 'devanagari',
    confirmed: true,
    usage_count: 3,
    last_used_at: '2026-12-11T10:00:00.000Z',
    last_confirmed_at: '2026-12-11T10:00:00.000Z',
  })
})

test('records no customer for ambiguous identity matches', () => {
  assert.equal(getAuditCustomerId({
    matchedCustomerId: null,
  }), null)
})

test('records the confirmed match candidate for identity audit', () => {
  assert.equal(getAuditCustomerId({
    matchedCustomerId: 'customer-1',
  }), 'customer-1')
})

test('rejects an alias that belongs to a different customer', () => {
  assert.throws(
    () => assertAliasCanBeConfirmed(
      { customer_id: 'customer-2' },
      'customer-1',
    ),
    /already linked to another customer/,
  )
  assert.doesNotThrow(
    () => assertAliasCanBeConfirmed(
      { customer_id: 'customer-1' },
      'customer-1',
    ),
  )
})
