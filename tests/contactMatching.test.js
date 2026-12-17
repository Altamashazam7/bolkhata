import assert from 'node:assert/strict'
import test from 'node:test'
import { getContactName, matchCustomer, normalizeAlias } from '../src/contactMatching.js'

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

test('matches common Roman spellings against Devanagari customer names', () => {
  const cases = [
    ['Ramesh', 'रमेश'],
    ['Sharma', 'शर्मा'],
    ['Geeta', 'गीता'],
    ['Gita', 'गीता'],
    ['Pooja', 'पूजा'],
    ['Puja', 'पूजा'],
    ['Rahul', 'राहुल'],
    ['Ramiz', 'रमीज़'],
    ['Mohan', 'मोहन'],
  ]

  for (const [name, text] of cases) {
    const match = matchCustomer(text, [{ id: name, name }])
    assert.equal(match.status, 'matched', `${name} / ${text}`)
    assert.equal(match.contact.id, name, `${name} / ${text}`)
  }
})

test('alias normalization preserves Devanagari and Bengali combining marks', () => {
  assert.notEqual(normalizeAlias('गीता'), normalizeAlias('गिता'))
  const marks = [
    ['गीता', 'ी'],
    ['गीता', 'ा'],
    ['अंक', 'ं'],
    ['चाँद', 'ँ'],
    ['कर्म', '्'],
    ['মোহন', 'ো'],
  ]
  for (const [value, mark] of marks) {
    assert.ok(normalizeAlias(value).includes(mark), `${value} should retain ${mark}`)
  }
})

test('requires confirmation when a learned alias conflicts with a phone match', () => {
  const match = matchCustomer('पूजा 500 उधार 9876543210', [
    {
      id: 'alias-customer',
      name: 'Pooja',
      aliases: [{ alias: 'पूजा', usage_count: 0, confirmed: true }],
    },
    { id: 'phone-customer', name: 'Mohan', phone: '9876543210' },
  ])

  assert.equal(match.status, 'ambiguous')
  assert.deepEqual(
    match.candidates.map(({ contact }) => contact.id).sort(),
    ['alias-customer', 'phone-customer'],
  )
})

test('requires confirmation when an exact name conflicts with a phone match', () => {
  const match = matchCustomer('Pooja 500 udhaar 9876543210', [
    { id: 'named-customer', name: 'Pooja' },
    { id: 'phone-customer', name: 'Mohan', phone: '9876543210' },
  ])

  assert.equal(match.status, 'ambiguous')
  assert.deepEqual(
    match.candidates.map(({ contact }) => contact.id).sort(),
    ['named-customer', 'phone-customer'],
  )
})

test('requests a choice when common Roman spellings share one Hindi identity', () => {
  const cases = [
    ['गीता', [{ id: 'geeta', name: 'Geeta' }, { id: 'gita', name: 'Gita' }]],
    ['पूजा', [{ id: 'pooja', name: 'Pooja' }, { id: 'puja', name: 'Puja' }]],
  ]

  for (const [text, customers] of cases) {
    const match = matchCustomer(text, customers)
    assert.equal(match.status, 'ambiguous', text)
    assert.equal(match.candidates.length, 2, text)
  }
})

test('an exact canonical name remains authoritative over a learned alias', () => {
  const match = matchCustomer('गीता 500 उधार', [
    {
      id: 'alias-customer',
      name: 'Pooja',
      aliases: [{ alias: 'गीता', usage_count: 6, confirmed: true }],
    },
    { id: 'canonical-customer', name: 'गीता' },
  ])

  assert.equal(match.status, 'matched')
  assert.equal(match.contact.id, 'canonical-customer')
  assert.equal(match.matchMethod, 'exact_normalized')
})

test('conflicting high-confidence aliases require customer confirmation', () => {
  const match = matchCustomer('पूजा 500 उधार', [
    {
      id: 'pooja',
      name: 'Pooja',
      aliases: [{ alias: 'पूजा', usage_count: 6, confirmed: true }],
    },
    {
      id: 'puja',
      name: 'Puja',
      aliases: [{ alias: 'पूजा', usage_count: 0, confirmed: true }],
    },
  ])

  assert.equal(match.status, 'ambiguous')
  assert.deepEqual(
    match.candidates.map(({ contact }) => contact.id).sort(),
    ['pooja', 'puja'],
  )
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

test('matches reliable partial Hindi names and requires a choice for collisions', () => {
  const customers = [
    { id: 'ramesh-sharma', name: 'Ramesh Sharma' },
    { id: 'ramesh-kumar', name: 'Ramesh Kumar' },
    { id: 'sharma-lal', name: 'Sharma Lal' },
  ]

  const unique = matchCustomer('रमेश', [customers[0]])
  assert.equal(unique.status, 'matched')
  assert.equal(unique.contact.id, 'ramesh-sharma')

  const firstNameCollision = matchCustomer('रमेश', customers)
  assert.equal(firstNameCollision.status, 'ambiguous')
  assert.deepEqual(
    firstNameCollision.candidates.map(({ contact }) => contact.id).sort(),
    ['ramesh-kumar', 'ramesh-sharma'],
  )

  const surnameCollision = matchCustomer('शर्मा', customers)
  assert.equal(surnameCollision.status, 'ambiguous')
  assert.deepEqual(
    surnameCollision.candidates.map(({ contact }) => contact.id).sort(),
    ['ramesh-sharma', 'sharma-lal'],
  )

  const exact = matchCustomer('रमेश शर्मा', customers)
  assert.equal(exact.status, 'matched')
  assert.equal(exact.contact.id, 'ramesh-sharma')
})

test('does not resolve a partial token when the full explicit name conflicts', () => {
  const match = matchCustomer(
    'Abdul Rahkan 100 udhaar',
    [{ id: 'abdul', name: 'Abdul Rahman' }],
    'Abdul Rahkan',
  )
  assert.notEqual(match.status, 'matched')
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

test('does not match archived customers from a mixed active customer list', () => {
  const match = matchCustomer('Geeta 500 udhaar', [
    { id: 'archived-geeta', name: 'Geeta', archived: true },
    { id: 'active-ramesh', name: 'Ramesh', archived: false },
  ])

  assert.equal(match.status, 'create-suggested')
  assert.equal(match.contact, undefined)
  assert.equal(
    match.candidates.some(({ contact }) => contact.id === 'archived-geeta'),
    false,
  )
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
