import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createMessageSearchRepository,
  MESSAGE_SEARCH_MAX_OFFSET,
  MESSAGE_SEARCH_PAGE_SIZE,
} from '../src/repositories/messageSearchRepository.js'
import {
  getMessageSearchSnippet,
  mergeMessageContext,
  searchCustomersByPriority,
} from '../src/unifiedSearch.js'
import { filterCustomers } from '../src/customerSearch.js'

function createMockClient(responses) {
  const queries = []
  return {
    queries,
    client: {
      from(table) {
        const query = { table, operations: [] }
        const builder = {}
        for (const method of [
          'select',
          'eq',
          'not',
          'in',
          'ilike',
          'order',
          'range',
          'lte',
          'gt',
          'limit',
        ]) {
          builder[method] = (...args) => {
            query.operations.push({ method, args })
            return builder
          }
        }
        builder.then = (resolve, reject) => {
          const response = responses[queries.indexOf(query)] ?? { data: [], error: null }
          return Promise.resolve(response).then(resolve, reject)
        }
        queries.push(query)
        return builder
      },
    },
  }
}

function messageRow(id, sequence, customerId = 'customer-1', text = `message ${sequence}`) {
  return {
    id,
    sequence,
    role: 'user',
    content: { text },
    created_at: '2026-12-16T10:30:00.000Z',
    customer_id: customerId,
  }
}

test('customer results rank exact names before aliases and phone matches', () => {
  const customers = [
    { id: 'phone', name: 'Phone match', phone: '9876543210' },
    { id: 'alias', name: 'Alias match', aliases: [{ alias: '9876543210' }] },
    { id: 'partial', name: '9876543210 Stores' },
    { id: 'exact', name: '9876543210' },
  ]

  assert.deepEqual(
    searchCustomersByPriority(customers, '9876543210').map(({ customer }) => customer.id),
    ['exact', 'alias', 'phone', 'partial'],
  )
  assert.deepEqual(
    searchCustomersByPriority(customers, '+91 9876543210').map(({ customer }) => customer.id),
    ['phone'],
  )
})

test('customer alias matching preserves normalized Hindi text', () => {
  const customers = [
    { id: 'other', name: 'Ramesh' },
    { id: 'alias', name: 'Sita', aliases: [{ alias: 'सीता दीदी' }] },
  ]

  assert.deepEqual(
    searchCustomersByPriority(customers, 'सीता').map(({ customer }) => customer.id),
    ['alias'],
  )
})

test('customer search shares conservative Hindi and Roman name variants', () => {
  const customers = [
    { id: 'geeta', name: 'Geeta' },
    { id: 'gita', name: 'Gita' },
    { id: 'ramesh', name: 'Ramesh Sharma' },
    { id: 'pooja', name: 'Pooja', aliases: [{ alias: 'पूजा' }] },
    { id: 'puja', name: 'Puja' },
    { id: 'rahul', name: 'Raahul' },
    { id: 'ramiz', name: 'Ramiz' },
  ]
  const cases = [
    ['गीता', ['geeta', 'gita']],
    ['Gita', ['geeta', 'gita']],
    ['रमेश', ['ramesh']],
    ['शर्मा', ['ramesh']],
    ['Puja', ['pooja', 'puja']],
    ['Pooja', ['pooja', 'puja']],
    ['पूजा', ['pooja', 'puja']],
    ['Rahul', ['rahul']],
    ['Raahul', ['rahul']],
    ['Ramiz', ['ramiz']],
    ['Rame', ['ramesh']],
  ]

  for (const [query, expected] of cases) {
    const unifiedIds = searchCustomersByPriority(customers, query)
      .map(({ customer }) => customer.id)
      .sort()
    const filteredIds = filterCustomers(customers, query)
      .map(({ id }) => id)
      .sort()
    assert.deepEqual(unifiedIds, expected, query)
    assert.deepEqual(filteredIds, expected, query)
  }
})

test('customer search results are bounded and message context merges in sequence order', () => {
  const customers = Array.from({ length: 12 }, (_, index) => ({
    id: `customer-${index}`,
    name: `Shop customer ${index}`,
  }))
  const ranked = searchCustomersByPriority(customers, 'customer')
  assert.equal(ranked.length, 8)

  const merged = mergeMessageContext(
    [{ id: 'latest', sequence: 10 }, { id: 'target', sequence: 5 }],
    [{ id: 'older', sequence: 2 }, { id: 'target', sequence: 5 }],
  )
  assert.deepEqual(merged.map((message) => message.id), ['older', 'target', 'latest'])
})

test('message snippets collapse whitespace and stay within their display limit', () => {
  assert.equal(getMessageSearchSnippet('  Paid\n  for milk  '), 'Paid for milk')
  assert.equal(getMessageSearchSnippet('abcdefgh', 6), 'abcde…')
})

test('message search uses a bounded lookahead page and escaped substring matching', async () => {
  const { client, queries } = createMockClient([{
    data: Array.from({ length: MESSAGE_SEARCH_PAGE_SIZE + 1 }, (_, index) =>
      messageRow(`id-${index}`, index + 1),
    ),
    error: null,
  }])
  const repository = createMessageSearchRepository({ client })

  const page = await repository.searchText('50%_off', {
    offset: 10,
    customerIds: ['customer-1'],
  })

  assert.equal(page.messages.length, MESSAGE_SEARCH_PAGE_SIZE)
  assert.equal(page.nextOffset, 20)
  assert.equal(page.hasMore, true)
  assert.deepEqual(
    queries[0].operations.filter(({ method }) =>
      ['not', 'in', 'ilike', 'order', 'range'].includes(method),
    ),
    [
      { method: 'not', args: ['customer_id', 'is', null] },
      { method: 'in', args: ['customer_id', ['customer-1']] },
      { method: 'ilike', args: ['content->>text', '%50\\%\\_off%'] },
      { method: 'order', args: ['sequence', { ascending: false }] },
      { method: 'range', args: [10, 20] },
    ],
  )
  await assert.rejects(
    repository.searchText('anything', { offset: MESSAGE_SEARCH_MAX_OFFSET + 1 }),
    RangeError,
  )
  const emptyPage = await repository.searchText('anything', { customerIds: [] })
  assert.deepEqual(emptyPage, { messages: [], nextOffset: 0, hasMore: false })
})

test('message navigation loads only bounded context around the selected sequence', async () => {
  const { client, queries } = createMockClient([
    {
      data: [messageRow('target', 5), messageRow('before', 4)],
      error: null,
    },
    {
      data: [messageRow('after', 6), messageRow('later', 7)],
      error: null,
    },
  ])
  const repository = createMessageSearchRepository({ client })

  const context = await repository.getContext('customer-1', 5)

  assert.deepEqual(context.map(({ id }) => id), ['before', 'target', 'after', 'later'])
  assert.ok(queries[0].operations.some(({ method, args }) =>
    method === 'lte' && args[0] === 'sequence' && args[1] === 5,
  ))
  assert.ok(queries[0].operations.some(({ method, args }) =>
    method === 'limit' && args[0] === 25,
  ))
  assert.ok(queries[1].operations.some(({ method, args }) =>
    method === 'gt' && args[0] === 'sequence' && args[1] === 5,
  ))
  assert.ok(queries[1].operations.some(({ method, args }) =>
    method === 'limit' && args[0] === 25,
  ))
})

test('message search highlights targets across desktop and mobile, restarts searches, and fades after four seconds', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const styles = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')
  const searchMigration = await readFile(
    new URL('../supabase/migrations/20261216194500_unified_message_search.sql', import.meta.url),
    'utf8',
  )

  assert.match(appSource, /getMessageContext\(customer\.id, message\.sequence\)/)
  assert.match(appSource, /id=\{`conversation-message-\$\{message\.id\}`\}/)
  assert.match(appSource, /target\.scrollIntoView\(\{ behavior: 'smooth', block: 'center' \}\)/)
  assert.match(appSource, /setSearchHighlight\(\{ id: message\.id, requestId \}\)/)
  assert.match(appSource, /requestId !== searchHighlightRequestRef\.current/)
  assert.match(appSource, /current\?\.requestId === requestId \? null : current/)
  assert.match(appSource, /\}, 4000\)/)
  assert.match(appSource, /key=\{message\.id === searchHighlight\?\.id[\s\S]*\? `\$\{message\.id\}-\$\{searchHighlight\.requestId\}`[\s\S]*: message\.id\}/)
  assert.match(appSource, /isSearchTarget=\{message\.id === searchHighlight\?\.id\}/)
  assert.match(appSource, /aria-current=\{isSearchTarget \? 'location' : undefined\}/)
  assert.ok(appSource.indexOf('<h2>Customers</h2>') < appSource.indexOf('<h2>Messages</h2>'))
  assert.match(styles, /\.message-search-target \.message-bubble\s*\{[^}]*outline: 3px dashed/s)
  assert.ok(styles.indexOf('.message-search-target .message-bubble') < styles.indexOf('@media (max-width: 720px)'))
  assert.match(styles, /62%[\s\S]*100%[\s\S]*outline-color: transparent/)
  assert.match(styles, /message-search-highlight 4s ease-out forwards/)
  assert.match(styles, /@keyframes message-search-highlight/)
  assert.match(styles, /prefers-reduced-motion: reduce/)
  assert.match(searchMigration, /gin_trgm_ops/)
})
