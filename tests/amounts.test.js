import assert from 'node:assert/strict'
import test from 'node:test'
import { getBalancePresentation } from '../src/amounts.js'

test('distinguishes owed balances from advances and settled balances', () => {
  assert.deepEqual(getBalancePresentation(400), {
    label: 'Owes ₹400',
    tone: 'owed',
  })
  assert.deepEqual(getBalancePresentation(-400), {
    label: 'Advance ₹400',
    tone: 'advance',
  })
  assert.deepEqual(getBalancePresentation(0), {
    label: '₹0',
    tone: 'settled',
  })
})
