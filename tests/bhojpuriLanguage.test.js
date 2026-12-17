import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMessage } from '../src/messageParser.js'

const ledger = { ramesh: 300 }
const contacts = [{ id: 'ramesh', name: 'Ramesh' }]

const loanPhrases = [
  ['रमेश 500 रुपया उधार लिहलस', 500],
  ['रमेश 200 रुपया उधार लेले', 200],
  ['रमेश 300 रुपया कर्जा लिहलस', 300],
  ['रमेश 400 रुपया धार लिहलस', 400],
  ['रमेश 150 रुपया उधार लिहले', 150],
  ['रमेश 100 रुपया उधार लेलस', 100],
]

for (const [phrase, amount] of loanPhrases) {
  test(`parses Bhojpuri loan: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'loan',
    })
  })
}

const repaymentPhrases = [
  ['रमेश 200 रुपया जमा कइलस', 200],
  ['रमेश 150 रुपया जमा कइले', 150],
  ['रमेश 100 रुपया जमा कइलें', 100],
  ['रमेश 250 रुपया जमा देलस', 250],
  ['रमेश 300 रुपया जमा करलस', 300],
  ['रमेश 50 रुपया लौटवलस', 50],
]

for (const [phrase, amount] of repaymentPhrases) {
  test(`parses Bhojpuri repayment: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'repayment',
    })
  })
}

const balancePhrases = [
  'कितना बाकी बा',
  'बाकी कतना बा',
  'कतना बाकी बा',
  'रमेश कितना बाकी बा',
  'रमेश बाकी बा',
  'रमेश बाकी कतना बा',
]

for (const phrase of balancePhrases) {
  test(`parses Bhojpuri balance query: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, [], contacts, 'Ramesh', 'ramesh'), {
      kind: 'reply',
      text: 'Ramesh ka ₹300 baaki hai.',
      customerId: 'ramesh',
      balance: { customerId: 'ramesh', contact: 'Ramesh', amount: 300 },
    })
  })
}

const summaryPhrases = [
  'आज के हिसाब',
  'आज के लेन-देन',
  'आज के लेन देन',
  'आज के हिसाब-किताब',
  'आज के हिसाब बताव',
  'आज के हिसाब देखाईं',
]

for (const phrase of summaryPhrases) {
  test(`parses Bhojpuri daily summary: ${phrase}`, () => {
    const result = parseMessage(phrase, ledger, [])

    assert.equal(result.kind, 'reply')
    assert.deepEqual(result.todaySummary, {
      entries: [],
      loanTotal: 0,
      repaymentTotal: 0,
    })
  })
}
