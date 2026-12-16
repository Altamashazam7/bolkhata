import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  getCustomerLastActivity,
  getInboxBalancePresentation,
} from '../src/inbox.js'

const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')

test('inbox activity uses the latest message for that customer and confirmation amounts', () => {
  const messages = [
    { id: 'one', customerId: 'ramesh', text: 'Earlier', time: '9:00 AM' },
    { id: 'two', customerId: 'other', text: 'Other customer', time: '9:30 AM' },
    {
      id: 'three',
      customerId: 'ramesh',
      kind: 'confirmation',
      amount: 500,
      transactionType: 'loan',
      time: '10:42 PM',
    },
  ]

  assert.deepEqual(getCustomerLastActivity(messages, 'ramesh'), {
    text: '₹500 udhar',
    time: '10:42 PM',
  })
  assert.deepEqual(getCustomerLastActivity(messages, 'new-customer'), {
    text: 'No activity',
    time: '—',
  })
})

test('inbox balance states distinguish due, advance, and settled customers', () => {
  assert.deepEqual(getInboxBalancePresentation(1350), {
    label: '₹1,350 Due',
    tone: 'owed',
  })
  assert.deepEqual(getInboxBalancePresentation(-450), {
    label: '₹450 Advance',
    tone: 'advance',
  })
  assert.deepEqual(getInboxBalancePresentation(0), {
    label: '₹0 Settled',
    tone: 'settled',
  })
})

test('feature-flagged inbox rows show customer, balance, activity, and activity time', () => {
  assert.match(appSource, /VITE_WHATSAPP_V2_NAVIGATION === 'true'/)
  assert.match(appSource, /aria-label="Customer Inbox"[\s\S]*?className="mobile-inbox-list"/)
  assert.match(appSource, /className="mobile-inbox-name">\{customer\.name\}/)
  assert.match(appSource, /getBalancePresentation\(ledger\[customer\.id\] \?\? 0\)/)
  assert.match(appSource, /className="mobile-inbox-activity"[\s\S]*?lastActivity\.text/)
  assert.match(appSource, /className="mobile-inbox-time">\{lastActivity\.time\}/)
  assert.match(appSource, /getInboxBalancePresentation\(ledger\[customer\.id\] \?\? 0\)/)
})

test('inbox summary shows total due, advances, and today’s collection on desktop and mobile', () => {
  assert.match(appSource, /function InboxSummary\(\{ totalToCollect, advances, todayCollection, syncing \}\)/)
  assert.match(appSource, /buildTodaySummary\(transactions\)/)
  assert.match(appSource, /todayCollection=\{todaySummary\.repaymentTotal\}/)
  assert.match(appSource, /aria-label="Inbox summary"/)
  assert.match(appSource, /className="mobile-inbox"[\s\S]*?<InboxSummary/)
  assert.match(styles, /\.inbox-summary\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s)
})

test('customer selection opens its ledger and back returns to the mounted inbox', () => {
  assert.match(appSource, /setActiveCustomerId\(customer\.id\)[\s\S]*?setMobileInboxOpen\(false\)/)
  assert.match(appSource, /aria-label="Back to customer inbox"[\s\S]*?setMobileInboxOpen\(true\)/)
  assert.match(appSource, /className="mobile-inbox"[\s\S]*?aria-hidden=\{!mobileInboxOpen\}/)
  assert.match(styles, /\.mobile-inbox-list\s*\{[^}]*overflow-y:\s*auto/s)
  assert.match(styles, /\.whatsapp-v2-inbox-open \.mobile-inbox\s*\{\s*display:\s*flex;/)
  assert.match(styles, /\.whatsapp-v2-inbox-open \.chat-panel\s*\{\s*display:\s*none;/)
})

test('desktop keeps the inbox beside the ledger chat and exposes activity in customer rows', () => {
  assert.match(styles, /\.app-shell\s*\{[^}]*grid-template-columns:\s*330px minmax\(0,\s*1fr\)/s)
  assert.match(appSource, /className="contact-activity"[\s\S]*?lastActivity\.text[\s\S]*?lastActivity\.time/)
  assert.match(appSource, /getBalancePresentation\(ledger\[customer\.id\] \?\? 0\)/)
})
