import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMessage } from '../src/messageParser.js'

const ledger = { ramesh: 300 }
const contacts = [{ id: 'ramesh', name: 'Ramesh' }]

const loanPhrases = [
  ['रमेस 500 उधार ले लियो', 500],
  ['रमेस 200 उधार ले लियौ', 200],
  ['रमेस 300 उधार ले ल्यो', 300],
  ['रमेस 400 उधार ले लिहो', 400],
  ['रमेस 150 ले लियो', 150],
  ['रमेस 100 ले लियौ', 100],
]

for (const [phrase, amount] of loanPhrases) {
  test(`parses Thethi loan: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'loan',
    })
  })
}

const repaymentPhrases = [
  ['रमेस 200 जमा कर दियो', 200],
  ['रमेस 150 जमा दियो', 150],
  ['रमेस 100 जमा कर दिये', 100],
  ['रमेस 250 जमा करा दियो', 250],
  ['रमेस 300 पैसा भर दियो', 300],
  ['रमेस 50 वापस कर दियो', 50],
]

for (const [phrase, amount] of repaymentPhrases) {
  test(`parses Thethi repayment: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, []), {
      kind: 'confirmation',
      contact: 'Ramesh',
      amount,
      transactionType: 'repayment',
    })
  })
}

const balancePhrases = [
  'बाकी कितना है',
  'कितना बाकी है',
  'कितनो बाकी है',
  'कित्तो बाकी है',
  'बाकी कित्तो',
  'रमेस का बाकी कितना है',
]

for (const phrase of balancePhrases) {
  test(`parses Thethi balance query: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, [], contacts, 'Ramesh', 'ramesh'), {
      kind: 'reply',
      text: 'Ramesh ka ₹300 baaki hai.',
      customerId: 'ramesh',
      balance: { customerId: 'ramesh', contact: 'Ramesh', amount: 300 },
    })
  })
}

const summaryPhrases = [
  'आज का हिसाब बता',
  'आज का हिसाब बताओ',
  'आज का हिसाब बताइयो',
  'आज का लेनदेन',
  'आज का लेन-देन',
  'आज का लेन देन',
]

for (const phrase of summaryPhrases) {
  test(`parses Thethi daily summary: ${phrase}`, () => {
    const result = parseMessage(phrase, ledger, [])

    assert.equal(result.kind, 'reply')
    assert.deepEqual(result.todaySummary, {
      entries: [],
      loanTotal: 0,
      repaymentTotal: 0,
    })
  })
}
