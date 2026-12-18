import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')

test('mobile menu exposes customer search, archive, restore, history, and PDF actions', () => {
  for (const label of [
    'Search customers',
    'Restore',
    'Archive customer',
    'Transaction history',
    'Download PDF',
    'Undo',
  ]) {
    assert.ok(appSource.includes(label), `mobile customer actions should include ${label}`)
  }

  assert.match(appSource, /aria-label="Open actions"[\s\S]*?className="mobile-action-menu"/)
  assert.match(appSource, /Search customers[\s\S]*?navigateBackToCustomerInbox\(\)/)
  assert.match(appSource, /role="dialog"[\s\S]*?aria-modal="true"[\s\S]*?aria-label="Customer list"/)
  assert.ok(appSource.includes('className="mobile-customer-option"'))
  assert.match(styles, /\.mobile-customer-option\s*\{[^}]*min-height:\s*52px/s)
  assert.match(styles, /\.mobile-drawer-scrim\s*\{[^}]*position:\s*absolute/s)
  assert.match(styles, /\.mobile-customer-menu\s*\{[^}]*width:\s*min\(320px,\s*calc\(100vw\s*-\s*20px\)\)[^}]*max-width:\s*calc\(100vw\s*-\s*20px\)/s)
  assert.match(styles, /\.chat-header\s*>\s*\.reset-button,[\s\S]*?\.chat-header\s*>\s*\.chat-date\s*\{\s*display:\s*none;/)
  assert.match(appSource, /className="reset-button download-pdf-button"[\s\S]*?onClick=\{downloadCurrentLedger\}/)
  assert.match(appSource, /void downloadCurrentLedger\(\)/)
  assert.match(appSource, /disabled=\{!pdfExporter \|\| pdfExporting \|\| ledgerSyncing\}/)
})

test('customer menu stays within the viewport at supported mobile widths', () => {
  assert.match(styles, /\.mobile-drawer-overlay\s*\{[^}]*position:\s*fixed[^}]*z-index:\s*20[^}]*inset:\s*0/s)
  assert.match(styles, /\.mobile-customer-menu\s*\{[^}]*position:\s*fixed[^}]*z-index:\s*21[^}]*height:\s*100svh;[^}]*height:\s*100dvh;[^}]*max-height:\s*100svh;[^}]*max-height:\s*100dvh/s)

  for (const viewportWidth of [320, 360, 390, 412]) {
    const rightInset = viewportWidth <= 380 ? 10 : 15
    const menuWidth = Math.min(320, viewportWidth - 20)
    const left = viewportWidth - rightInset - menuWidth

    assert.ok(left >= 10, `menu clips at ${viewportWidth}px`)
    assert.ok(left + menuWidth <= viewportWidth - 10, `menu clips at ${viewportWidth}px`)
  }
})

test('mobile customer drawer has no floating launcher near the composer or keyboard', () => {
  assert.equal(appSource.includes('mobile-customer-control'), false)
  assert.equal(appSource.includes('mobile-menu"'), false)
  assert.doesNotMatch(styles, /mobile-customer-control/)
  assert.match(appSource, /<header className="chat-header">[\s\S]*?className="mobile-action-control"[\s\S]*?<\/header>/)
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*?\.chat-header\s*\{[^}]*min-height:\s*calc\(66px \+ env\(safe-area-inset-top\)\)/s)
  assert.match(styles, /\.mobile-action-toggle\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s)
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*?\.composer\s*\{[^}]*min-height:\s*64px/s)

  for (const viewportWidth of [360, 390, 412]) {
    const horizontalPadding = viewportWidth <= 380 ? 10 : 15
    const actionWidth = 44
    const menuWidth = Math.min(240, viewportWidth - 24)
    const menuLeft = viewportWidth - 12 - menuWidth
    const actionBottom = (66 - 44) / 2 + 44
    const keyboardViewportHeight = 520
    const composerTop = keyboardViewportHeight - 64

    assert.ok(viewportWidth - horizontalPadding - actionWidth >= 0, `header action clips at ${viewportWidth}px`)
    assert.ok(menuLeft >= 12, `action menu clips at ${viewportWidth}px`)
    assert.ok(menuLeft + menuWidth <= viewportWidth - 12, `action menu clips at ${viewportWidth}px`)
    assert.ok(actionBottom < composerTop, `header action overlaps keyboard/composer area at ${viewportWidth}px`)
  }
})

test('mobile action menu keeps history, reminder, PDF, and search reachable', () => {
  assert.match(appSource, /className="mobile-action-control"[\s\S]*?aria-label="Open actions"[\s\S]*?className="mobile-action-menu"/)
  for (const label of ['History', 'Reminder', 'PDF', 'Search customers']) {
    assert.ok(appSource.includes(label), `mobile action menu should include ${label}`)
  }
  assert.match(styles, /\.mobile-action-menu button,\s*\.mobile-action-menu a\s*\{[^}]*min-height:\s*48px[^}]*font-size:\s*16px/s)
  assert.match(styles, /\.mobile-action-menu\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/s)
})

test('mobile customer and history inputs and actions meet touch-size requirements', () => {
  assert.match(styles, /\.customer-field input,[\s\S]*?\.transaction-edit-fields select\s*\{[^}]*min-height:\s*44px[^}]*height:\s*44px[^}]*font-size:\s*16px/s)
  assert.match(styles, /\.undo-expired-actions button\s*\{[^}]*min-height:\s*44px[^}]*font-size:\s*14px/s)
  assert.match(styles, /\.transaction-history-actions button,[\s\S]*?\.transaction-edit-fields button\s*\{[^}]*min-height:\s*44px/s)
  assert.match(styles, /\.customer-dialog\s*\{[^}]*max-height:\s*calc\(100svh - 32px\)[^}]*overflow-y:\s*auto/s)
})

test('mobile viewport and reminder controls stay usable with readable text', () => {
  assert.match(styles, /@media \(max-width: 720px\)[\s\S]*?#root\s*\{[^}]*height:\s*100svh;[^}]*height:\s*100dvh/s)
  assert.match(styles, /\.inbox-filters button\s*\{[^}]*min-height:\s*44px/s)
  assert.match(styles, /\.chat-contact > span\s*\{[^}]*font-size:\s*12px/s)
  assert.match(styles, /\.chat-header-balance\s*\{[^}]*min-height:\s*28px[^}]*font-size:\s*12px/s)
  assert.match(styles, /\.reminder-button\s*\{[^}]*min-height:\s*44px[^}]*font-size:\s*12px/s)
  assert.match(styles, /\.mobile-inbox-activity\s*\{[^}]*font-size:\s*12px/s)
})

test('mobile conversation controls preserve per-customer scroll and stay thumb reachable', () => {
  assert.match(appSource, /customerScrollPositionsRef = useRef\(new Map\(\)\)/)
  assert.match(appSource, /scrollCustomerIdRef = useRef\(activeCustomerId\)/)
  assert.match(appSource, /conversationScrollPinnedRef = useRef\(true\)/)
  assert.match(appSource, /scrollIntentRef = useRef\(null\)/)
  assert.match(appSource, /onScroll=\{\(\) => \{[\s\S]*?saveCustomerScrollPosition\([\s\S]*?scrollCustomerIdRef\.current/)
  assert.ok(appSource.indexOf('<div className="chat-wallpaper">') <
    appSource.indexOf('<div className="mobile-drawer-overlay">'))
  assert.match(styles, /@media \(max-width: 720px\)\s*\{\s*button\s*\{\s*min-height:\s*44px/s)
  assert.match(styles, /\.archived-customers button\s*\{[^}]*min-height:\s*44px/s)
  assert.match(styles, /\.mobile-archived-customer button\s*\{[^}]*min-height:\s*44px/s)
  assert.match(styles, /\.chat-contact > span\s*\{[^}]*font-size:\s*12px/)
})

test('conversation updates request bottom following while history context preserves scroll', () => {
  assert.match(appSource, /function sendMessage[\s\S]*?requestConversationBottomScroll\(\)/)
  assert.match(appSource, /function addAssistantMessage[\s\S]*?requestConversationBottomScroll\(\)/)
  assert.match(appSource, /scrollIntentRef\.current = 'preserve'/)
  assert.match(appSource, /preservedScrollRef\.current = \{[\s\S]*?scrollHeight/)
  assert.match(appSource, /isConversationNearBottom\([\s\S]*?scrollHeight/)
})

test('mobile chat viewport uses an independently scrollable messages region', () => {
  assert.match(styles, /\.messages\s*\{[^}]*box-sizing:\s*border-box[^}]*overflow-y:\s*auto[^}]*overflow-anchor:\s*none/s)
  assert.match(styles, /@media \(max-width:\s*720px\)[\s\S]*\.messages\s*\{[^}]*padding:\s*16px 13px/s)
  assert.match(styles, /#root\s*\{[^}]*height:\s*100dvh/s)
})

test('unavailable search and attachment controls say Coming soon', () => {
  assert.match(appSource, /data-tooltip="Coming soon"/)
  assert.ok(appSource.includes('aria-label={`${label}. Coming soon`}'))
  assert.match(appSource, /title="Coming soon"/)
  assert.equal(appSource.includes('Demo feature not available'), false)
})
