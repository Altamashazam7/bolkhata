import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const [appSource, styles] = await Promise.all([
  readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/App.css', import.meta.url), 'utf8'),
])

test('history mutations update and persist their matching chat confirmation', () => {
  assert.match(appSource, /updateTransactionMessages\(\s*transaction\.id,\s*action,\s*changes,/)
  assert.match(appSource, /updateTransactionMessages\(\s*transactionMessage\.transactionId,\s*'undo',/)
  assert.match(appSource, /queueMessageWrite\(\s*\(\) => updateMessage\(message, authenticatedUserId\)/)
  assert.match(appSource, /reversed: 'Entry reversed'/)
  assert.match(appSource, /deleted: 'Entry deleted'/)
})

test('owed and advance balances have distinct labels and badge colors', () => {
  assert.match(appSource, /className=\{`contact-amount balance-badge balance-\$\{balancePresentation\.tone\}`\}/)
  assert.match(styles, /\.balance-owed\s*\{[^}]*color:[^}]*background:/s)
  assert.match(styles, /\.balance-advance\s*\{[^}]*color:[^}]*background:/s)
  assert.match(styles, /\.balance-advance\s*\{[^}]*border:/s)
})

test('notices render typed success, warning, and error styles and clear after successful mutations', () => {
  assert.match(appSource, /className=\{`notice notice-\$\{notice\.type\}`\}/)
  assert.match(appSource, /showNotice\(message, type = 'error'\)/)
  assert.match(styles, /\.notice-success\s*\{[^}]*color:[^}]*background:/s)
  assert.match(styles, /\.notice-warning\s*\{[^}]*color:[^}]*background:/s)
  assert.match(styles, /\.notice-error\s*\{[^}]*color:[^}]*background:/s)
  assert.match(
    appSource,
    /async function handleTransactionAction[\s\S]*?clearNotice\(\)[\s\S]*?showNotice\([\s\S]*?'success'/,
  )
})

test('mutations update chat state from the latest message snapshot and recalculate ledger state', () => {
  assert.match(appSource, /messagesRef\.current = updatedMessages/)
  assert.match(appSource, /setMessages\(updatedMessages\)/)
  assert.match(appSource, /setTransactions\(\(current\) => applyTransactionMutation\(current,/)
  assert.match(appSource, /if \(ledgerDataStale\) return\s*setLedger\(buildLedger\(allCustomers, transactions\)\)/)
})

test('history reverse and delete actions use an in-app confirmation modal', () => {
  assert.match(appSource, /function TransactionActionConfirmDialog/)
  assert.match(appSource, /role="alertdialog"/)
  assert.match(appSource, /Resulting balance/)
  assert.match(appSource, /Customer/)
  assert.match(appSource, /Amount/)
  assert.match(appSource, /Type/)
  const historyStart = appSource.indexOf('function TransactionHistoryDialog')
  const historyEnd = appSource.indexOf('function App()', historyStart)
  const historySource = appSource.slice(historyStart, historyEnd)
  const actionDialogStart = appSource.indexOf('function TransactionActionConfirmDialog')
  const actionDialogSource = appSource.slice(actionDialogStart, historyStart)
  assert.doesNotMatch(historySource, /window\.confirm/)
  assert.match(historySource, /actionInProgressRef\.current\) return/)
  assert.match(historySource, /performAction\('reverse', transaction\)/)
  assert.match(historySource, /performAction\('delete', transaction\)/)
  assert.match(historySource, /await onAction\(action, transaction\)[\s\S]*?setPendingAction\(null\)/)
  assert.match(historySource, /actionInProgressRef\.current = false/)
  assert.match(historySource, /<TransactionActionConfirmDialog[\s\S]*?saving=\{saving\}/)
  assert.match(actionDialogSource, /onConfirm,\s*saving,/)
  assert.match(actionDialogSource, /disabled=\{saving \|\| offline\}/)
})

test('customer selection has a hydrated-candidate fallback and never blocks on alias writes', () => {
  assert.match(appSource, /Array\.isArray\(message\.customerMatches\)/)
  assert.match(appSource, /customers\.map\(\(contact\) => \(\{ contact, confidence: 100 \}\)\)/)
  const identityStart = appSource.indexOf('async function confirmCustomerIdentity')
  const identityEnd = appSource.indexOf('\n  function cancelCustomerIdentity', identityStart)
  const identitySource = appSource.slice(identityStart, identityEnd)
  assert.match(identitySource, /Customer selected, but the spelling could not be remembered/)
  assert.match(identitySource, /kind: 'confirmation'/)
  assert.doesNotMatch(identitySource, /Failed to learn customer alias:[\s\S]{0,160}return/)
})

test('active chat header shows owed, advance, or settled balance', () => {
  assert.match(appSource, /const activeBalancePresentation = getBalancePresentation/)
  assert.match(appSource, /chat-header-balance balance-\$\{activeBalancePresentation\.tone\}/)
  assert.match(appSource, /getDisplayedBalanceLabel\(activeBalancePresentation, inboxDataStale\)/)
})
