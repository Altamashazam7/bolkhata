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
