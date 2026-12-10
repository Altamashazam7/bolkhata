import assert from 'node:assert/strict'
import test from 'node:test'
import { getContactName } from '../src/contactMatching.js'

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
