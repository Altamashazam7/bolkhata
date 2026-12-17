import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')

test('mobile chat header keeps back, avatar, identity, balance, and actions in order', () => {
  const header = appSource.match(/<header className="chat-header">([\s\S]*?)<\/header>/)?.[1]
  assert.ok(header)
  assert.match(header, /className="mobile-inbox-back"[\s\S]*?←[\s\S]*?<Avatar/)
  assert.match(header, /<Avatar[\s\S]*?<div className="chat-contact">[\s\S]*?chat-header-balance/)
  assert.match(header, /aria-label="Open actions"[\s\S]*?className="mobile-action-menu"/)
  assert.match(styles, /\.mobile-inbox-back\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s)
  assert.match(styles, /\.chat-header\s*>\s*\.avatar\s*\{[^}]*margin-left:\s*0/s)
  assert.match(styles, /@media \(max-width: 380px\)[\s\S]*?\.chat-header\s*>\s*\.avatar\s*\{[^}]*flex-basis:\s*34px/)
  assert.match(styles, /\.chat-contact strong\s*\{[^}]*overflow:\s*hidden[^}]*text-overflow:\s*ellipsis/s)
})

test('mobile action menu exposes relevant secondary actions and preserves clear confirmation', () => {
  const menu = appSource.match(/className="mobile-action-menu"[\s\S]*?<\/div>/)?.[0]
  assert.ok(menu)
  for (const action of [
    'Transaction History',
    'Download PDF',
    'Send Reminder',
    'Clear Chat History',
    'Customer Search',
  ]) {
    assert.ok(menu.includes(action), `action menu should include ${action}`)
  }
  assert.match(menu, /offlineReadOnly \|\| ledgerSyncing/)
  assert.match(menu, /clearConversationHistory\(\)/)
  assert.match(appSource, /requireOnlineForWrite\(\)[\s\S]*?confirmConversationHistoryClear\(\(message\) => window\.confirm\(message\)\)/)
})

test('mobile composer removes unavailable clutter but retains send, supported voice, and safe-area space', () => {
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*?\.attach-button\s*\{\s*display:\s*none;/)
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*?\.chat-search-control,\s*\.chat-search\s*\{\s*display:\s*none;/)
  assert.match(appSource, /\{draft\.trim\(\) && \([\s\S]*?className="send-button"/)
  assert.match(appSource, /\{voiceAvailable && \([\s\S]*?className=\{`mic-button/)
  assert.match(styles, /\.composer\s*\{[^}]*min-height:\s*64px[^}]*gap:\s*6px/)
})

test('mobile inbox keeps summary before search, filters, and scrollable customer rows', () => {
  const inbox = appSource.match(/className="mobile-inbox"[\s\S]*?<\/section>/)?.[0]
  assert.ok(inbox)
  assert.ok(inbox.indexOf('<header className="mobile-inbox-header">') <
    inbox.indexOf('<InboxSummary'))
  const searchPosition = inbox.indexOf('inputRef={mobileSearchInputRef}')
  assert.ok(inbox.indexOf('<InboxSummary') < searchPosition)
  assert.ok(searchPosition < inbox.indexOf('<InboxFilters'))
  assert.ok(inbox.indexOf('<InboxFilters') < inbox.indexOf('<nav className="mobile-inbox-list"'))
  assert.match(styles, /\.mobile-inbox-list\s*\{[^}]*overflow-y:\s*auto/s)
  assert.match(styles, /\.mobile-inbox-row\s*\{[^}]*min-height:\s*76px/s)
  assert.match(appSource, /searchCustomersByPriority/)
})

test('intermediate widths retain split view and move header actions into the menu', () => {
  assert.match(styles, /@media \(min-width: 721px\) and \(max-width: 1120px\)[\s\S]*?grid-template-columns:\s*minmax\(240px,\s*30%\)\s*minmax\(0,\s*1fr\)/)
  assert.match(styles, /@media \(min-width: 721px\) and \(max-width: 1120px\)[\s\S]*?\.chat-header > \.reset-button,[\s\S]*?\.mobile-action-control\s*\{\s*display:\s*block;/)
  assert.match(appSource, /window\.matchMedia\('\(max-width: 720px\)'\)\.matches[\s\S]*?sidebarSearchInputRef\.current\?\.focus\(\)/)
})

test('viewport supports edge-to-edge safe areas without changing mobile history behavior', () => {
  assert.match(html, /name="viewport"[^>]*viewport-fit=cover/)
  assert.match(styles, /#root\s*\{[^}]*height:\s*100svh;[^}]*height:\s*100dvh/s)
  assert.match(styles, /\.mobile-inbox-list\s*\{[^}]*env\(safe-area-inset-bottom\)/)
  assert.match(styles, /\.mobile-inbox-header\s*\{[^}]*env\(safe-area-inset-top\)/)
  assert.match(styles, /\.chat-header\s*\{[^}]*env\(safe-area-inset-top\)/)
  assert.match(styles, /\.bottom-caption\s*\{[^}]*env\(safe-area-inset-bottom\)/)
  assert.match(appSource, /navigateBackToCustomerInbox/)
  assert.match(appSource, /navigateToMobileCustomer/)
})
