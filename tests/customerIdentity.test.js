import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { parseMessage } from '../src/messageParser.js'
import { createCustomerIdentityRepository } from '../src/repositories/customerIdentityRepositoryFactory.js'
import {
  assertAliasCanBeConfirmed,
  buildConfirmedAlias,
  getAuditCustomerId,
  getCustomerMatchAuditDiagnostic,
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
    normalized_alias: 'महफूज',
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

test('persists Hindi, Roman, and active-customer match audits once before confirmation', async () => {
  const userId = 'user-a'
  const customers = [
    { id: '00000000-0000-4000-8000-000000000001', name: 'Ramesh Sharma' },
    { id: '00000000-0000-4000-8000-000000000002', name: 'Geeta' },
  ]
  const auditRecords = []
  const rpcCalls = []
  const repository = createCustomerIdentityRepository({
    client: {
      async rpc(name, args) {
        rpcCalls.push({ name, args })
        auditRecords.push(args)
        return { error: null }
      },
    },
    authenticateUser: async (expectedUserId) => {
      assert.equal(expectedUserId, userId)
      return userId
    },
  })
  const ledger = { [customers[0].id]: 0, [customers[1].id]: 0 }
  const transactions = []
  const cases = [
    ['रमेश 200 जमा', null, null, customers[0]],
    ['शर्मा 100 उधार', null, null, customers[0]],
    ['गीता 500 उधार', null, null, customers[1]],
    ['Gita 500 udhar', null, null, customers[1]],
    ['200 जमा', customers[0].name, customers[0].id, customers[0]],
    ['500 उधार', customers[0].name, customers[0].id, customers[0]],
  ]

  for (const [input, activeName, activeId, customer] of cases) {
    const parsed = parseMessage(
      input,
      ledger,
      transactions,
      customers,
      activeName,
      activeId,
    )
    assert.equal(parsed.kind, 'confirmation', input)
    assert.equal(parsed.contact, customer.name, input)
    assert.equal(parsed.matchAudit.matchedCustomerId, customer.id, input)

    await repository.recordMatch({
      originalInput: parsed.matchAudit.originalInput,
      matchedCustomerId: parsed.matchAudit.matchedCustomerId,
      confidence: parsed.matchAudit.confidence,
      matchMethod: parsed.matchAudit.matchMethod,
    }, userId)

    const cancelledMessage = { ...parsed, status: 'cancelled' }
    assert.equal(cancelledMessage.status, 'cancelled', input)
    assert.deepEqual(transactions, [], input)
  }

  assert.equal(rpcCalls.length, cases.length)
  assert.equal(auditRecords.length, cases.length)
  assert.deepEqual(
    auditRecords.map(({ p_original_input }) => p_original_input),
    cases.map(([input]) => input),
  )
  assert.deepEqual(
    auditRecords.map(({ p_matched_customer_id }) => p_matched_customer_id),
    cases.map(([, , , customer]) => customer.id),
  )
  assert.deepEqual(
    auditRecords.map(({ p_match_method }) => p_match_method),
    ['partial_name', 'partial_name', 'partial_name', 'exact_normalized', 'phonetic', 'phonetic'],
  )

  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const sendStart = appSource.indexOf('function sendMessage(')
  const sendEnd = appSource.indexOf('function updateCustomersWithAlias(', sendStart)
  const cancelStart = appSource.indexOf('function cancelEntry(', sendEnd)
  const cancelEnd = appSource.indexOf('function clearConversationHistory(', cancelStart)
  const sendBody = appSource.slice(sendStart, sendEnd)
  const cancelBody = appSource.slice(cancelStart, cancelEnd)
  assert.equal((sendBody.match(/recordCustomerMatch\(/gu) ?? []).length, 1)
  assert.doesNotMatch(sendBody, /createTransaction\(/u)
  assert.doesNotMatch(cancelBody, /recordCustomerMatch\(|createTransaction\(/u)
  assert.match(
    sendBody,
    /Customer match audit could not be saved\. This did not affect your entry or cancellation\./u,
  )
  assert.deepEqual(ledger, {
    [customers[0].id]: 0,
    [customers[1].id]: 0,
  })
})

test('surfaces audit persistence errors without logging input or customer details', async () => {
  const legacyMethods = new Set([
    'learned_alias',
    'phone',
    'exact_normalized',
    'transliteration',
    'phonetic',
    'fuzzy',
    'user_selection',
    'not_found',
  ])
  const databaseError = Object.assign(
    new Error('Unsupported customer match method.'),
    { code: 'P0001' },
  )
  const repository = createCustomerIdentityRepository({
    client: {
      async rpc(_name, args) {
        return legacyMethods.has(args.p_match_method)
          ? { error: null }
          : { error: databaseError }
      },
    },
    authenticateUser: async () => 'user-a',
  })

  await assert.rejects(
    repository.recordMatch({
      originalInput: 'रमेश 200 जमा',
      matchedCustomerId: '00000000-0000-4000-8000-000000000001',
      confidence: 100,
      matchMethod: 'partial_name',
    }, 'user-a'),
    (error) => error === databaseError,
  )
  assert.deepEqual(getCustomerMatchAuditDiagnostic(databaseError), { code: 'P0001' })
  assert.deepEqual(getCustomerMatchAuditDiagnostic({
    code: 'Ramesh Sharma: sensitive detail',
    message: 'Sensitive input',
  }), { code: 'unknown' })
})

test('audit migration permits partial-name matches and retains owner validation', async () => {
  const migration = await readFile(
    new URL('../supabase/migrations/20261218041700_customer_match_audit_partial_names.sql', import.meta.url),
    'utf8',
  )
  const functionDefinition = migration.slice(
    migration.indexOf('create or replace function public.record_customer_match'),
    migration.indexOf('$$;', migration.indexOf('create or replace function public.record_customer_match')),
  )

  assert.match(migration, /match_method in \([\s\S]*'partial_name'/u)
  assert.match(functionDefinition, /security definer/u)
  assert.match(functionDefinition, /set search_path = ''/u)
  assert.match(functionDefinition, /user_id = \(select auth\.uid\(\)\)/u)
  assert.match(functionDefinition, /'partial_name'/u)
  assert.match(migration, /grant execute on function public\.record_customer_match[\s\S]*to authenticated/u)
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
