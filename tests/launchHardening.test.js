import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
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
  getCollectionBreakdown,
  getOutstandingTotal,
  isTransactionActive,
} from '../src/transactionManagement.js'
import { filterCustomers } from '../src/customerSearch.js'
import { buildLedger } from '../src/ledger.js'
import { buildTodaySummary, formatBalance } from '../src/messageParser.js'
import { createCustomerRepository } from '../src/repositories/customerRepositoryFactory.js'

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
  assert.equal(
    resolveCustomerSelection(
      { customerMatches: [{ contact: { id: 'kiran-store', name: 'Kiran Store' } }] },
      { id: 'kiran-store', name: 'Kiran Store' },
      [
        { id: 'kiran', name: 'Kiran' },
        { id: 'kiran-store', name: 'Kiran Store' },
      ],
    )?.id,
    'kiran-store',
  )
})

test('customer picker selection tolerates missing or stale hydrated candidates', () => {
  const customers = [{ id: 'sita-id', name: 'Sita' }]

  assert.equal(resolveCustomerSelection(null, { id: 'sita-id', name: 'Sita' }, customers)?.id, 'sita-id')
  assert.equal(resolveCustomerSelection({ customerMatches: [null] }, 'Sita', customers), null)
  assert.equal(resolveCustomerSelection({ customerMatches: [] }, { id: 'stale-id' }, customers), null)
  assert.equal(
    resolveCustomerSelection(
      { customerMatches: [{ contact: { name: 'Ramesh' } }] },
      'Ramesh',
      [
        { id: 'ramesh-one', name: 'Ramesh' },
        { id: 'ramesh-two', name: 'Ramesh' },
      ],
    ),
    null,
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
    { id: 'ramesh', name: 'Ramesh', archived: false },
    { id: 'rahul', name: 'Rahul', archived: true },
  ]
  const ledger = { ramesh: 2500, rahul: 125, geeta: -50 }

  assert.equal(getOutstandingTotal(customers, ledger), 2625)
})

test('collection breakdown separates active dues, archived dues, and advances without changing total', () => {
  const active = [{ id: 'ramesh', name: 'Ramesh' }, { id: 'sita', name: 'Sita' }]
  const archived = [{ id: 'rahul', name: 'Rahul' }]
  const ledger = { ramesh: 250, sita: -50, rahul: 125 }
  const breakdown = getCollectionBreakdown(active, archived, ledger)

  assert.deepEqual(breakdown, {
    activeDues: 250,
    archivedDues: 125,
    advanceTotal: 50,
  })
  assert.equal(
    getOutstandingTotal([...active, ...archived], ledger),
    breakdown.activeDues + breakdown.archivedDues,
  )
})

test('sidebar total includes active and archived customers', async () => {
  const appSource = await readFile(
    new URL('../src/App.jsx', import.meta.url),
    'utf8',
  )

  assert.match(appSource, /getOutstandingTotal\(allCustomers, ledger\)/)
})

test('formats negative balances as advances', () => {
  assert.equal(formatBalance(-50), 'Advance ₹50')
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

test('search, balances, summaries, archive, and restore scale to 100 customers and 500 transactions', async () => {
  const customers = Array.from({ length: 100 }, (_, index) => ({
    id: `customer-${index}`,
    user_id: 'user-1',
    name: `Customer ${index}`,
    phone: `98765${String(index).padStart(5, '0')}`,
    archived: false,
    aliases: [],
  }))
  const now = Date.now()
  const transactions = Array.from({ length: 500 }, (_, index) => ({
    id: `transaction-${index}`,
    customerId: customers[index % customers.length].id,
    contact: customers[index % customers.length].name,
    transactionType: index % 3 === 0 ? 'repayment' : 'loan',
    amount: (index % 25) + 1,
    createdAt: now,
  }))
  const timings = {}

  let startedAt = performance.now()
  const matches = filterCustomers(customers, 'Customer 42')
  timings.searchMs = performance.now() - startedAt
  assert.deepEqual(matches.map(({ id }) => id), ['customer-42'])

  startedAt = performance.now()
  const ledger = buildLedger(customers, transactions)
  timings.ledgerMs = performance.now() - startedAt
  const expectedBalance = transactions
    .filter(({ contact }) => contact === 'Customer 42')
    .reduce((balance, transaction) =>
      balance + (transaction.transactionType === 'loan' ? transaction.amount : -transaction.amount), 0)
  assert.equal(ledger['customer-42'], expectedBalance)
  assert.equal(Object.keys(ledger).length, 100)

  startedAt = performance.now()
  const summary = buildTodaySummary(transactions)
  timings.summaryMs = performance.now() - startedAt
  assert.equal(summary.entries.length, 500)

  const customerRows = new Map(customers.map((customer) => [customer.id, { ...customer }]))
  const client = {
    from(table) {
      assert.equal(table, 'customers')
      const query = {
        update(values) {
          query.values = values
          return query
        },
        eq(column, value) {
          query[column] = value
          return query
        },
        select() {
          return query
        },
        async single() {
          const row = customerRows.get(query.id)
          if (!row || row.user_id !== query.user_id) {
            return { data: null, error: new Error('Customer not found.') }
          }
          Object.assign(row, query.values)
          return { data: { ...row }, error: null }
        },
      }
      return query
    },
  }
  const repository = createCustomerRepository({
    client,
    authenticateUser: async (userId) => userId,
  })

  startedAt = performance.now()
  await repository.archive('customer-42', 'user-1')
  assert.equal(customerRows.get('customer-42').archived, true)
  await repository.restore('customer-42', 'user-1')
  timings.archiveRestoreMs = performance.now() - startedAt
  assert.equal(customerRows.get('customer-42').archived, false)
  assert.equal(buildLedger(customers, transactions)['customer-42'], expectedBalance)

  console.log(`100 customers / 500 transactions: ${JSON.stringify(timings)}`)
})

test('transaction migration adds audit and server-side expiry enforcement', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261212070000_transaction_integrity.sql', import.meta.url),
    'utf8',
  )

  assert.match(migration, /create unique index transactions_user_id_id_key[\s\S]*on public\.transactions \(user_id, id\)/)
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

test('new accounts show an explicit empty-ledger bootstrap state', async () => {
  const appSource = await readFile(
    new URL('../src/App.jsx', import.meta.url),
    'utf8',
  )

  assert.match(appSource, /allCustomers\.length === 0 \? 'No customers yet\.'/)
  assert.match(appSource, /activeCustomer\?\.name \?\? \(allCustomers\.length \? 'No active customer' : 'No customers yet'\)/)
})
