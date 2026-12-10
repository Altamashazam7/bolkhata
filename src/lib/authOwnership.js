export function resolveExpectedUserId(sessionUserId, expectedUserId) {
  if (!sessionUserId) {
    throw new Error('You must be signed in to save account data.')
  }
  if (expectedUserId && expectedUserId !== sessionUserId) {
    throw new Error('The active account changed before this request completed.')
  }

  return expectedUserId || sessionUserId
}
