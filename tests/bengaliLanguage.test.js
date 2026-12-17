import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMessage } from '../src/messageParser.js'

const ledger = { amit: 700, rahul: 300 }
const contacts = [{ id: 'amit', name: 'Amit' }, { id: 'rahul', name: 'Rahul' }]

const loanPhrases = [
  ['অমিত ১০০০ টাকা ধার নিল', 1000],
  ['অমিত ৫০০ টাকা ধার নিল', 500],
  ['অমিত ১০০০ ধার নিল', 1000],
  ['অমিত ২০০ টাকা ধার করল', 200],
  ['অমিত ২৫০ টাকা ধার নিয়েছে', 250],
  ['অমিত ১০০ টাকা ধার', 100],
]

for (const [phrase, amount] of loanPhrases) {
  test(`parses Bengali loan: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, [], contacts), {
      kind: 'confirmation',
      contact: 'Amit',
      amount,
      transactionType: 'loan',
    })
  })
}

const repaymentPhrases = [
  ['রাহুল ৫০০ টাকা জমা দিল', 500],
  ['রাহুল ২৫০ টাকা জমা দিল', 250],
  ['রাহুল ১০০ টাকা জমা', 100],
  ['রাহুল ৩০০ টাকা পরিশোধ করল', 300],
  ['রাহুল ২০০ টাকা ফেরত দিল', 200],
  ['রাহুল ৫০ টাকা জমা করল', 50],
]

for (const [phrase, amount] of repaymentPhrases) {
  test(`parses Bengali repayment: ${phrase}`, () => {
    assert.deepEqual(parseMessage(phrase, ledger, [], contacts), {
      kind: 'confirmation',
      contact: 'Rahul',
      amount,
      transactionType: 'repayment',
    })
  })
}

const balancePhrases = [
  ['কত বাকি', 'Rahul'],
  ['বাকি কত', 'Rahul'],
  ['কত টাকা বাকি', 'Rahul'],
  ['কত বাকি আছে', 'Rahul'],
  ['রাহুল কত বাকি', undefined],
  ['রাহুল বাকি কত', undefined],
]

for (const [phrase, activeContact] of balancePhrases) {
  test(`parses Bengali balance query: ${phrase}`, () => {
    const activeCustomerId = activeContact === 'Rahul' ? 'rahul' : undefined
    const result = parseMessage(phrase, ledger, [], contacts, activeContact, activeCustomerId)

    assert.deepEqual(result, {
      kind: 'reply',
      text: 'Rahul ka ₹300 baaki hai.',
      customerId: 'rahul',
      balance: { customerId: 'rahul', contact: 'Rahul', amount: 300 },
    })
  })
}

const summaryPhrases = [
  'আজকের হিসাব',
  'আজকের হিসাবটা',
  'আজকের লেনদেন',
  'আজকের হিসাব দেখাও',
  'আজকের হিসাব বলো',
  'আজকের হিসাব কী',
]

for (const phrase of summaryPhrases) {
  test(`parses Bengali daily summary: ${phrase}`, () => {
    const result = parseMessage(phrase, ledger, [], contacts)

    assert.equal(result.kind, 'reply')
    assert.deepEqual(result.todaySummary, {
      entries: [],
      loanTotal: 0,
      repaymentTotal: 0,
    })
  })
}
