export const UNDO_WINDOW_MS = 30_000

export function createUndoDeadline(now = Date.now()) {
  return now + UNDO_WINDOW_MS
}

export function canUndoTransaction(undoExpiresAt, now = Date.now()) {
  return Number.isFinite(undoExpiresAt) && now < undoExpiresAt
}
