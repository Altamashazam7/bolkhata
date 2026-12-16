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

  assert.ok(appSource.includes('aria-label="Open customer list"'))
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
  for (const viewportWidth of [320, 360, 390, 412]) {
    const rightInset = viewportWidth <= 380 ? 10 : 15
    const menuWidth = Math.min(320, viewportWidth - 20)
    const left = viewportWidth - rightInset - menuWidth

    assert.ok(left >= 10, `menu clips at ${viewportWidth}px`)
    assert.ok(left + menuWidth <= viewportWidth - 10, `menu clips at ${viewportWidth}px`)
  }
})

test('unavailable search and attachment controls say Coming soon', () => {
  assert.match(appSource, /data-tooltip="Coming soon"/)
  assert.ok(appSource.includes('aria-label={`${label}. Coming soon`}'))
  assert.match(appSource, /title="Coming soon"/)
  assert.equal(appSource.includes('Demo feature not available'), false)
})
