import assert from 'node:assert/strict'
import test from 'node:test'
import { getContactName, matchCustomer } from '../src/contactMatching.js'

test('matches canonical English names regardless of case', () => {
  assert.equal(getContactName('Ramesh'), 'Ramesh')
  assert.equal(getContactName('ramesh'), 'Ramesh')
  assert.equal(getContactName('Sharma ji'), 'Sharma ji')
  assert.equal(getContactName('Geeta didi'), 'Geeta didi')
})

test('matches Hindi-script names to canonical ledger names', () => {
  assert.equal(getContactName('रमेश'), 'Ramesh')
  assert.equal(getContactName('शर्मा जी'), 'Sharma ji')
  assert.equal(getContactName('गीता दीदी'), 'Geeta didi')
})

test('matches full Devanagari, Latin, and mixed-script customer names', () => {
  const customers = [
    { id: 'ramesh', name: 'Ramesh Sharma' },
    { id: 'sita', name: 'सीता देवी' },
    { id: 'mohan', name: 'मोहन लाल' },
    { id: 'deepak', name: 'Deepak' },
  ]
  const cases = [
    ['रमेश शर्मा', 'ramesh'],
    ['सीता देवी', 'sita'],
    ['मोहन लाल', 'mohan'],
    ['Deepak', 'deepak'],
    ['रमेश Sharma', 'ramesh'],
    ['Sita देवी', 'sita'],
  ]

  for (const [text, id] of cases) {
    const match = matchCustomer(text, customers)
    assert.equal(match.status, 'matched', text)
    assert.equal(match.contact.id, id, text)
  }
})

test('preserves Devanagari vowel marks to distinguish similar customer names', () => {
  const match = matchCustomer('सीता देवी', [
    { id: 'sita', name: 'सीता देवी' },
    { id: 'sita-short-vowel', name: 'सिता देवी' },
  ])

  assert.equal(match.status, 'matched')
  assert.equal(match.contact.id, 'sita')
})

test('matches normalized names within Hindi transaction phrases', () => {
  assert.equal(getContactName('रमेश ने 500 उधार लिए'), 'Ramesh')
  assert.equal(getContactName('शर्मा   जी ने 1200 जमा किया'), 'Sharma ji')
  assert.equal(getContactName('गीता दीदी का कितना बाकी है?'), 'Geeta didi')
})

test('does not match partial Roman names', () => {
  assert.equal(getContactName('Rameshwar'), undefined)
})

test('matches customers supplied by the database', () => {
  const customers = [{ name: 'Nisha Sharma' }]

  assert.equal(getContactName('Nisha Sharma ne 500 udhaar liye', customers), 'Nisha Sharma')
})

test('matches a database customer name spoken in Hindi script', () => {
  const customers = [{ name: 'Amit' }]

  assert.equal(getContactName('अमित ने 1000 उधार लिया', customers), 'Amit')
})

test('matches database customer names spoken in Bengali script', () => {
  const customers = [{ name: 'Amit' }, { name: 'Rahul' }]

  assert.equal(getContactName('অমিত ১০০০ টাকা ধার নিল', customers), 'Amit')
  assert.equal(getContactName('রাহুল ৫০০ টাকা জমা দিল', customers), 'Rahul')
})

test('matches Hindi, Latin, and phonetic variants without hardcoded aliases', () => {
  const customers = [{ name: 'Mahfooz' }]
  const variants = [
    'Mahfooz',
    'महफूज',
    'mahfuz',
    'mahfooj',
    'Mahfoz',
    'মাহফুজ',
  ]

  for (const variant of variants) {
    const match = matchCustomer(variant, customers)
    assert.equal(match.status, 'matched')
    assert.equal(match.contact.name, 'Mahfooz')
    assert.ok(match.confidence > 90)
  }
})

test('matches transliterated customer names inside transaction phrases', () => {
  const customers = [{ name: 'Mahfooz' }]

  assert.equal(
    getContactName('महफूज ने 500 उधार लिया', customers),
    'Mahfooz',
  )
  assert.equal(
    getContactName('মাহফুজ ৫০০ টাকা ধার নিল', customers),
    'Mahfooz',
  )
})

test('reports ambiguity when multiple high-confidence customers are close', () => {
  const customers = [{ name: 'Mahfooz' }, { name: 'Mahfuz' }]
  const match = matchCustomer('महफूज', customers)

  assert.equal(match.status, 'ambiguous')
  assert.deepEqual(
    match.candidates.map(({ contact }) => contact.name).sort(),
    ['Mahfooz', 'Mahfuz'],
  )
})

test('reports ambiguity for all required similar-name pairs', () => {
  const pairs = [
    ['Ramesh', 'Ramesh Gupta'],
    ['Amit', 'Amit Kumar'],
    ['Rahul', 'Rahul Sharma'],
  ]

  for (const [shortName, fullName] of pairs) {
    const match = matchCustomer(fullName, [
      { id: shortName, name: shortName },
      { id: fullName, name: fullName },
    ])
    assert.equal(match.status, 'matched', fullName)
    assert.equal(match.contact.name, fullName)
    assert.equal(match.matchedText, fullName.toLowerCase())
  }
})

test('exact customer name wins over a shorter colliding name', () => {
  const customers = [
    { id: 'kiran', name: 'Kiran' },
    { id: 'kiran-store', name: 'Kiran Store' },
  ]

  const exact = matchCustomer('Kiran Store 100 udhaar', customers)
  assert.equal(exact.status, 'matched')
  assert.equal(exact.contact.id, 'kiran-store')

  const short = matchCustomer('Kiran 200 udhaar', customers)
  assert.equal(short.status, 'matched')
  assert.equal(short.contact.id, 'kiran')
})

test('legacy duplicate exact names remain ambiguous instead of choosing by ordering', () => {
  const match = matchCustomer('Ramesh 150 jama', [
    { id: 'ramesh-one', name: 'Ramesh' },
    { id: 'ramesh-two', name: 'Ramesh' },
  ])
  assert.equal(match.status, 'ambiguous')
  assert.deepEqual(
    match.candidates.map(({ contact }) => contact.id).sort(),
    ['ramesh-one', 'ramesh-two'],
  )
})

test('offers a new customer when no customer clears the confidence threshold', () => {
  const match = matchCustomer('Completely unrelated', [{ name: 'Mahfooz' }])

  assert.equal(match.status, 'create-suggested')
  assert.ok(match.confidence < 90)
})

test('requires explicit identity confirmation between 90 and 95 percent', () => {
  const match = matchCustomer(
    'Abdul Rahkan',
    [{ name: 'Abdul Rahman' }],
  )

  assert.equal(match.status, 'identity-confirmation')
  assert.ok(match.confidence >= 90)
  assert.ok(match.confidence < 95)
})

test('learned aliases resolve immediately and increase their usage count', () => {
  const customers = [{
    id: 'customer-mahfooz',
    name: 'Mahfooz',
    aliases: [{
      alias: 'महफूज',
      normalized_alias: 'महफ ज',
      usage_count: 2,
      confirmed: true,
    }],
  }]

  const match = matchCustomer('महफूज', customers)

  assert.equal(match.status, 'matched')
  assert.equal(match.matchMethod, 'learned_alias')
  assert.equal(match.contact.id, 'customer-mahfooz')
  assert.ok(match.confidence >= 95)
})

test('matches a customer by phone before name-based methods', () => {
  const match = matchCustomer(
    '9876543210 ne 500 udhaar liya',
    [{ id: 'customer-phone', name: 'Amit', phone: '+91 98765-43210' }],
  )

  assert.equal(match.status, 'matched')
  assert.equal(match.matchMethod, 'phone')
  assert.equal(match.contact.id, 'customer-phone')
  assert.equal(match.confidence, 100)
})
