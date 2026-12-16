import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  canUndoTransaction,
  createUndoDeadline,
  UNDO_WINDOW_MS,
} from '../src/transactionUndo.js'

test('allows undo only inside the 60-second window', () => {
  const now = 1_000_000
  const deadline = createUndoDeadline(now)

  assert.equal(UNDO_WINDOW_MS, 60_000)
  assert.ok(UNDO_WINDOW_MS >= 10_000)
  assert.equal(deadline, now + UNDO_WINDOW_MS)
  assert.equal(canUndoTransaction(deadline, now), true)
  assert.equal(canUndoTransaction(deadline, deadline - 1), true)
  assert.equal(canUndoTransaction(deadline, deadline), false)
  assert.equal(canUndoTransaction(null, now), false)
})

test('expired undo entries offer History instead of an active Undo action', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')

  assert.match(appSource, /const undoExpired = status === 'confirmed' && !canUndo/)
  assert.match(appSource, /<span>Undo expired<\/span>/)
  assert.match(appSource, />\s*Edit in History\s*</)
  assert.match(appSource, /\{undoExpired && \([\s\S]*?Edit in History/)
  assert.match(appSource, /\{canUndo && \([\s\S]*?onClick=\{onUndo\}/)
})

test('undo timer compares expiries against the current wall clock', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(appSource, /deadline > now/)
  assert.match(appSource, /setUndoNow\(Date\.now\(\)\)/)
})
