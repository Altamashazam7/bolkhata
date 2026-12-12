import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  buildUserMessage,
  preserveOriginalInput,
} from '../src/conversationInput.js'
import {
  resolveCustomerSelection,
} from '../src/customerSelection.js'
import {
  applyTransactionMutation,
  getOutstandingTotal,
  isTransactionActive,
} from '../src/transactionManagement.js'
import { filterCustomers } from '../src/customerSearch.js'
import { buildTodaySummary, formatBalance } from '../src/messageParser.js'

test('preserves exact user input and stores normalized text separately', () => {
  const original = '  रमेश ने 250 उधार लिए  '
  const message = buildUserMessage({
    id: 'message-1',
    text: original,
    time: '10:00 AM',
    customerId: 'customer-1',
  })

  test('preserves Hindi, Bangla, Bhojpuri, Hinglish, and mixed input exactly', () => {
    const inputs = [
      'रमेश ने 250 उधार लिए',
      'রাহুল ২৫০ টাকা ধার নিল',
      'रमेश 250 रुपया उधार लिहलस',
      'Ramesh ne 250 udhaar liye',
      'Ramesh ने 250 udhaar लिए',
    ]

    for (const text of inputs) {
      assert.equal(buildUserMessage({ id: text, text }).text, text)
    }
  })

  assert.equal(message.text, original)
  assert.equal(message.normalizedText, preserveOriginalInput(original))
})

test('resolves picker selections by customer id after reload', () => {
  const customers = [
    { id: 'ramesh', name: 'Ramesh' },
    { id: 'ramesh-gupta', name: 'Ramesh Gupta' },
  ]
  const message = {
    customerMatches: [
      { contact: { id: 'ramesh', name: 'Ramesh' } },
      { contact: { id: 'ramesh-gupta', name: 'Ramesh Gupta' } },
    ],
  }

  assert.equal(
    resolveCustomerSelection(message, { id: 'ramesh-gupta', name: 'Ramesh Gupta' }, customers)?.id,
    'ramesh-gupta',
  )
  assert.equal(
    resolveCustomerSelection(message, 'ramesh-gupta', customers)?.name,
    'Ramesh Gupta',
  )
})

test('recalculates balances after edit, reverse, and delete', () => {
  const transactions = [
    { id: 'one', contact: 'Ramesh', transactionType: 'loan', amount: 100 },
    { id: 'two', contact: 'Ramesh', transactionType: 'repayment', amount: 30 },
  ]

  assert.equal(applyTransactionMutation(transactions, {
    id: 'two',
    action: 'edit',
    changes: { amount: 50 },
  }).find(({ id }) => id === 'two').amount, 50)
  assert.equal(isTransactionActive({
    id: 'one',
    reversedAt: '2026-12-12T00:00:00Z',
  }), false)
  const deleted = applyTransactionMutation(transactions, {
    id: 'one',
    action: 'delete',
  }).find(({ id }) => id === 'one')
  assert.equal(typeof deleted.deletedAt, 'string')
})

test('recalculates the shop summary after a historical edit', () => {
  const now = Date.now()
  const transactions = [{
    id: 'one',
    contact: 'Ramesh',
    transactionType: 'loan',
    amount: 100,
    createdAt: now,
  }]
  const edited = applyTransactionMutation(transactions, {
    id: 'one',
    action: 'edit',
    changes: { amount: 175 },
  })

  assert.deepEqual(buildTodaySummary(edited), {
    entries: edited,
    loanTotal: 175,
    repaymentTotal: 0,
  })
})

test('total to collect excludes advances but includes archived debt', () => {
  const customers = [
    { name: 'Ramesh', archived: false },
    { name: 'Rahul', archived: true },
  ]
  const ledger = { Ramesh: -49.5, Rahul: 75 }

  assert.equal(getOutstandingTotal(customers, ledger), 75)
})

test('formats negative balances as advances', () => {
  assert.equal(formatBalance(-49.5), 'Advance ₹49.50')
  assert.equal(formatBalance(50.5), '₹50.50')
})

test('searches names, aliases, and phone numbers case-insensitively', () => {
  const customers = [
    {
      name: 'Ramesh Gupta',
      phone: '+91 98765-43210',
      aliases: [{ alias: 'Ramu' }],
    },
    { name: 'Amit Kumar', phone: '9123456789', aliases: [] },
  ]

  assert.deepEqual(filterCustomers(customers, 'ramesh').map(({ name }) => name), ['Ramesh Gupta'])
  assert.deepEqual(filterCustomers(customers, 'RAMU').map(({ name }) => name), ['Ramesh Gupta'])
  assert.deepEqual(filterCustomers(customers, '98765').map(({ name }) => name), ['Ramesh Gupta'])
})

test('transaction migration adds audit and server-side expiry enforcement', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261212070000_transaction_integrity.sql', import.meta.url),
    'utf8',
  )

  assert.match(migration, /create table public\.transaction_actions/)
  assert.match(migration, /grant select on table public\.transaction_actions to authenticated/)
  assert.match(migration, /create function public\.edit_transaction[\s\S]*security definer/)
  assert.match(migration, /create function public\.undo_transaction/)
  assert.match(migration, /created_at > \(now\(\) - interval '30 seconds'\)/)
  assert.match(migration, /alter table public\.transaction_actions enable row level security/)
})

test('Haan confirmation preserves the first click', async () => {
  const appSource = await readFile(
    new URL('../src/App.jsx', import.meta.url),
    'utf8',
  )

  assert.match(appSource, /className="button-confirm"[\s\S]*onMouseDown=\{\(event\) => event\.preventDefault\(\)\}[\s\S]*onClick=\{onConfirm\}/)
})
