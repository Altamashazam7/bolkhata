import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { upsertCustomer } from '../src/customerState.js'

test('restoring an archived customer is idempotent and keeps active customer state valid', () => {
  const restored = {
    id: 'customer-1',
    name: 'Ramesh',
    archived: false,
    aliases: [{ alias: 'Ramu' }],
  }
  const before = [
    { id: 'customer-1', name: 'Ramesh', archived: true },
    { id: 'customer-2', name: 'Sita', archived: false },
  ]

  const once = upsertCustomer(before, restored)
  const twice = upsertCustomer(once, restored)

  assert.equal(twice.length, 2)
  assert.equal(twice.find((customer) => customer.id === 'customer-1'), restored)
  assert.equal(twice.find((customer) => customer.id === 'customer-1').archived, false)
  assert.equal(twice.find((customer) => customer.id === 'customer-1').aliases[0].alias, 'Ramu')
  assert.equal(before[0].archived, true)
})

test('restore failures are handled without leaving a rejected click promise', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const handlerStart = appSource.indexOf('async function handleRestoreCustomer(')
  const handlerEnd = appSource.indexOf('\n  function sendMessage(', handlerStart)
  const handlerSource = appSource.slice(handlerStart, handlerEnd)

  assert.notEqual(handlerStart, -1)
  assert.match(handlerSource, /try\s*\{[\s\S]*await restoreSelectedCustomer\(customer\)/)
  assert.match(handlerSource, /catch \(error\)[\s\S]*showNotice\(/)
  assert.equal((appSource.match(/void handleRestoreCustomer\(customer\)/g) ?? []).length, 2)
})
