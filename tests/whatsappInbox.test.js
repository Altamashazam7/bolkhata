import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  filterInboxCustomers,
  getCustomerLastActivity,
  getInboxBalanceState,
  getInboxBalancePresentation,
  sortInboxCustomers,
} from '../src/inbox.js'

const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')

function getCssColor(selector, property) {
  const rule = styles.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`))
  assert.ok(rule, `Missing CSS rule for ${selector}`)
  const color = rule[1].match(new RegExp(`${property}:\\s*(#[\\da-fA-F]{6})`))
  assert.ok(color, `Missing ${property} color in ${selector}`)
  return color[1]
}

function getContrastRatio(foreground, background) {
  function luminance(color) {
    const channels = color.match(/[\da-fA-F]{2}/g).map((channel) => {
      const value = Number.parseInt(channel, 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
  }

  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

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
  assert.equal(getInboxBalanceState(1350), 'Due')
  assert.equal(getInboxBalanceState(-450), 'Advance')
  assert.equal(getInboxBalanceState(0), 'Settled')
})

test('inbox sorts highest due first, followed by advances and settled customers', () => {
  const customers = [
    { id: 'settled' },
    { id: 'advance' },
    { id: 'small-due' },
    { id: 'large-due' },
    { id: 'second-advance' },
  ]
  const balances = {
    settled: 0,
    advance: -500,
    'small-due': 250,
    'large-due': 1200,
    'second-advance': -100,
  }

  assert.deepEqual(
    sortInboxCustomers(customers, balances).map((customer) => customer.id),
    ['large-due', 'small-due', 'advance', 'second-advance', 'settled'],
  )
})

test('inbox filters due, advance, and settled customers without changing All', () => {
  const customers = [{ id: 'due' }, { id: 'advance' }, { id: 'settled' }]
  const balances = { due: 25, advance: -5, settled: 0 }

  assert.deepEqual(filterInboxCustomers(customers, balances, 'Due'), [{ id: 'due' }])
  assert.deepEqual(filterInboxCustomers(customers, balances, 'Advance'), [{ id: 'advance' }])
  assert.deepEqual(filterInboxCustomers(customers, balances, 'Settled'), [{ id: 'settled' }])
  assert.deepEqual(filterInboxCustomers(customers, balances, 'All'), customers)
})

test('desktop and mobile filters render and collection text meets contrast target', () => {
  assert.equal(
    [...appSource.matchAll(/<InboxFilters selectedFilter=\{inboxFilter\}/g)].length,
    2,
  )
  assert.match(styles, /\.inbox-filters button\s*\{[^}]*min-height:\s*40px/s)

  const overviewBackground = getCssColor('\\.ledger-overview', 'background')
  const breakdownText = getCssColor('\\.collection-breakdown', 'color')
  const breakdownAmount = getCssColor('\\.collection-breakdown strong', 'color')
  assert.ok(getContrastRatio(breakdownText, overviewBackground) >= 4.5)
  assert.ok(getContrastRatio(breakdownAmount, overviewBackground) >= 4.5)
})

test('due badges use a high-contrast red and balance stands out from activity', () => {
  const dueText = getCssColor('\\.balance-owed', 'color')
  const dueBackground = getCssColor('\\.balance-owed', 'background')
  assert.ok(getContrastRatio(dueText, dueBackground) >= 4.5)
  assert.match(styles, /\.whatsapp-v2-navigation \.contact-amount\s*\{[^}]*font-size:\s*12px/s)
  assert.match(styles, /\.mobile-inbox-copy > \.balance-owed\s*\{[^}]*color:\s*#991b1b/s)
  assert.match(styles, /\.mobile-inbox-activity\s*\{[^}]*font-size:\s*12px/s)
})

test('mobile inbox is enabled by default and shows customer, balance, activity, and activity time', () => {
  assert.equal(appSource.includes('VITE_WHATSAPP_V2_NAVIGATION'), false)
  assert.match(appSource, /className=\{`app-shell whatsapp-v2-navigation \$\{mobileInboxOpen/)
  assert.match(appSource, /useState\(true\)[\s\S]*?const \[inboxFilter/)
  assert.match(appSource, /aria-label="Customer Inbox"[\s\S]*?className="mobile-inbox-list"/)
  assert.match(appSource, /className="mobile-inbox-name">\{customer\.name\}/)
  assert.match(appSource, /getInboxBalancePresentation\(ledger\[customer\.id\] \?\? 0\)/)
  assert.match(appSource, /className="mobile-inbox-activity"[\s\S]*?lastActivity\.text/)
  assert.match(appSource, /className="mobile-inbox-time">\{lastActivity\.time\}/)
  assert.match(appSource, /className=\{`balance-badge balance-\$\{balancePresentation\.tone\}`\}/)
  assert.match(appSource, /sortInboxCustomers\(\s*filterInboxCustomers\(searchedCustomers, ledger, inboxFilter\),\s*ledger,\s*\)/)
  assert.match(appSource, /getInboxBalancePresentation\(ledger\[customer\.id\] \?\? 0\)/)
})

test('inbox summary shows total due, advances, and today’s collection on desktop and mobile', () => {
  assert.match(appSource, /function InboxSummary\(\{[\s\S]*?totalToCollect,[\s\S]*?todayCollection,[\s\S]*?lastUpdated,[\s\S]*?stale,/)
  assert.match(appSource, /buildTodaySummary\(transactions\)/)
  assert.match(appSource, /todayCollection=\{inboxTodayCollection\}/)
  assert.match(appSource, /aria-label="Inbox summary"/)
  assert.match(appSource, /className="mobile-inbox"[\s\S]*?<InboxSummary/)
  assert.match(styles, /\.inbox-summary\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s)
  assert.match(styles, /\.inbox-summary\s*\{[^}]*background:\s*#165b3d/s)
  assert.match(styles, /\.inbox-summary strong\s*\{[^}]*color:\s*#fff/s)
  assert.match(appSource, /function InboxFilters\(\{ selectedFilter, onSelect \}\)/)
  assert.match(appSource, /aria-pressed=\{selectedFilter === filter\}/)
  assert.match(appSource, /<InboxFilters selectedFilter=\{inboxFilter\}/)
})

test('inbox renders cache freshness and blocks accounting writes while offline', () => {
  assert.match(appSource, /Offline · read-only/)
  assert.match(appSource, /Last updated:/)
  assert.match(appSource, /Cached · \$\{presentation\.label\}/)
  assert.match(appSource, /function requireOnlineForWrite\(\)[\s\S]*?isOnline &&\s*navigator\.onLine &&\s*authenticatedUserId &&\s*!authLoading &&\s*!authLoadError/)
  assert.match(appSource, /async function confirmEntry\(id\) \{\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /async function handleTransactionAction\(action, transaction, changes\) \{\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /function sendMessage\(text\) \{\s*const draftKeyToClear = currentDraftKey\s*if \(!requireOnlineForWrite\(\)\) return/)
})

test('cached inbox stays private until auth is verified, then remains readable offline', () => {
  assert.match(appSource, /const \[bootInbox\] = useState\(\(\) => readBootInboxCache\(\)\)/)
  assert.match(appSource, /const \[customers, setCustomers\] = useState\(\(\) =>\s*bootInbox\?\.customers\.filter/)
  assert.match(appSource, /if \(authLoading\) return <LoadingScreen message="Verifying your account…"/)
  assert.match(appSource, /if \(authLoadError\) \{/)
  assert.match(appSource, /if \(!authUser\) return <AuthScreen \/>/)
  assert.match(appSource, /if \(!isOnline\) \{\s*setLedgerSyncing\(false\)\s*setDataOwnerUserId\(authenticatedUserId\)[\s\S]*?if \(hasCachedInbox\) \{\s*setDataLoadError\(''\)/)
  assert.match(appSource, /Not connected · read-only/)
  assert.match(appSource, /const offlineReadOnly = !isOnline \|\| !authenticatedUserId \|\| authLoading \|\|\s*Boolean\(authLoadError\)/)
})

test('cached balances are not recalculated from an empty pre-sync transaction list', () => {
  assert.match(appSource, /if \(ledgerDataStale\) return\s*setLedger\(buildLedger\(allCustomers, transactions\)\)/)
  assert.match(appSource, /const cacheWritten = replaceInboxCache\(snapshot\)/)
  assert.match(appSource, /setLedger\(storedLedger\)/)
  assert.match(appSource, /Could not verify complete server data\. Keeping your cached customers and balances\./)
})

test('offline add customer actions cannot open the customer dialog', () => {
  assert.match(appSource, /function openCustomerDialog\(dialog\) \{\s*if \(!requireOnlineForWrite\(\)\) return\s*setCustomerDialog\(dialog\)/)
  assert.match(appSource, /customerDialog && !offlineReadOnly/)
  assert.match(appSource, /if \(!online\) \{\s*setCustomerDialog\(null\)\s*setMobileCustomerMenuOpen\(false\)/)
  assert.match(appSource, /disabled=\{offlineReadOnly\}[\s\S]{0,180}openCustomerDialog\(\{ mode: 'create'/)
  assert.match(appSource, /if \(offline\) \{\s*setError\(OFFLINE_WRITE_TOOLTIP\)/)
})

test('offline customer edits are guarded in both menu and save paths', () => {
  assert.match(appSource, /async function saveCustomer\(\{ id, name, phone \}\) \{\s*if \(!requireOnlineForWrite\(\)\)/)
  assert.match(appSource, /disabled=\{ledgerSyncing \|\| offlineReadOnly\}[\s\S]*?openCustomerDialog\(\{ mode: 'edit'/)
})

test('offline archive and restore actions are disabled and guarded', () => {
  assert.match(appSource, /async function archiveSelectedCustomer\(customer\) \{\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /async function restoreSelectedCustomer\(customer\) \{\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /disabled=\{offlineReadOnly\}[\s\S]{0,180}handleRestoreCustomer\(customer\)/)
})

test('offline transaction creation and confirmation actions are blocked', () => {
  assert.match(appSource, /async function confirmEntry\(id\) \{\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /function sendMessage\(text\) \{\s*const draftKeyToClear = currentDraftKey\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /className="button-confirm"\s*disabled=\{offline\}/)
})

test('offline transaction edits are disabled and guarded', () => {
  assert.match(appSource, /async function handleTransactionAction\(action, transaction, changes\) \{\s*if \(!requireOnlineForWrite\(\)\) return/)
  assert.match(appSource, /disabled=\{!active \|\| offline \|\| saving\}[\s\S]*?onClick=\{\(\) => beginEdit\(transaction\)\}/)
})

test('offline transaction reverse and delete actions are disabled and guarded', () => {
  assert.match(appSource, /disabled=\{!active \|\| offline \|\| saving\}[\s\S]*?onClick=\{\(\) => void performAction\('reverse', transaction\)\}/)
  assert.match(appSource, /disabled=\{!active \|\| offline \|\| saving\}[\s\S]*?onClick=\{\(\) => void performAction\('delete', transaction\)\}/)
  assert.match(appSource, /disabled=\{saving \|\| offline\}[\s\S]*?onClick=\{onConfirm\}/)
})

test('transaction history remains available for offline reads', () => {
  assert.match(appSource, /aria-label="Transaction history"\s*disabled=\{ledgerSyncing\}/)
  assert.match(appSource, /role="menuitem"\s*disabled=\{!activeCustomer \|\| ledgerSyncing\}[\s\S]*?setTransactionHistoryCustomerId\(activeCustomer\.id\)/)
  assert.match(appSource, /offline=\{offlineReadOnly\}\s*stale=\{inboxDataStale\}/)
})

test('customer selection opens its ledger and back returns to the mounted inbox', () => {
  assert.match(appSource, /function openCustomerConversation\(customerId\)[\s\S]*?setActiveCustomerId\(customerId\)[\s\S]*?setMobileInboxOpen\(false\)/)
  assert.match(appSource, /aria-label="Back to Customer Inbox"[\s\S]*?onClick=\{navigateBackToCustomerInbox\}/)
  assert.match(appSource, /function navigateBackToCustomerInbox\(\)[\s\S]*?window\.history\.back\(\)/)
  assert.match(appSource, /className="mobile-inbox"[\s\S]*?aria-hidden=\{!mobileInboxOpen\}/)
  assert.match(styles, /\.mobile-inbox-list\s*\{[^}]*overflow-y:\s*auto/s)
  assert.match(styles, /\.whatsapp-v2-inbox-open \.mobile-inbox\s*\{\s*display:\s*flex;/)
  assert.match(styles, /\.whatsapp-v2-inbox-open \.chat-panel\s*\{\s*display:\s*none;/)
})

test('desktop keeps the inbox beside the ledger chat and exposes activity in customer rows', () => {
  assert.match(styles, /\.app-shell\s*\{[^}]*grid-template-columns:\s*330px minmax\(0,\s*1fr\)/s)
  assert.match(appSource, /className="contact-activity"[\s\S]*?lastActivity\.text[\s\S]*?lastActivity\.time/)
  assert.match(appSource, /getInboxBalancePresentation\(ledger\[customer\.id\] \?\? 0\)/)
})
