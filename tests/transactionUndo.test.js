import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canUndoTransaction,
  createUndoDeadline,
  UNDO_WINDOW_MS,
} from '../src/transactionUndo.js'

test('allows undo only inside the 30-second window', () => {
  const now = 1_000_000
  const deadline = createUndoDeadline(now)

  assert.equal(deadline, now + UNDO_WINDOW_MS)
  assert.equal(canUndoTransaction(deadline, now), true)
  assert.equal(canUndoTransaction(deadline, deadline - 1), true)
  assert.equal(canUndoTransaction(deadline, deadline), false)
  assert.equal(canUndoTransaction(null, now), false)
})
