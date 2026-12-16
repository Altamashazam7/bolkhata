export const INBOX_CACHE_VERSION = 2

const CACHE_KEY_PREFIX = `bolkhata:inbox:v${INBOX_CACHE_VERSION}:`

function getCacheKey(userId) {
  return `${CACHE_KEY_PREFIX}${encodeURIComponent(userId)}`
}

function isValidCache(cache, userId) {
  return cache &&
    cache.version === INBOX_CACHE_VERSION &&
    cache.userId === userId &&
    Array.isArray(cache.customers) &&
    cache.balances &&
    typeof cache.balances === 'object' &&
    cache.activity &&
    typeof cache.activity === 'object' &&
    cache.summary &&
    typeof cache.summary === 'object' &&
    Number.isFinite(Date.parse(cache.updatedAt))
}

export function createInboxCacheSnapshot({
  userId,
  customers,
  balances,
  activity,
  summary,
  updatedAt = new Date().toISOString(),
}) {
  return {
    version: INBOX_CACHE_VERSION,
    userId,
    updatedAt,
    customers,
    balances,
    activity,
    summary,
  }
}

export function readInboxCache(userId, storage) {
  if (!userId) return null

  try {
    const target = storage ?? globalThis.localStorage
    const key = getCacheKey(userId)
    const stored = target.getItem(key)
    if (!stored) return null

    const cache = JSON.parse(stored)
    if (isValidCache(cache, userId)) return cache

    target.removeItem(key)
    return null
  } catch (error) {
    console.error('Could not read the cached customer inbox:', error)
    return null
  }
}

export function writeInboxCache(cache, storage) {
  if (!cache?.userId || !isValidCache(cache, cache.userId)) return false

  try {
    const target = storage ?? globalThis.localStorage
    target.setItem(getCacheKey(cache.userId), JSON.stringify(cache))
    return true
  } catch (error) {
    console.error('Could not cache the customer inbox:', error)
    return false
  }
}

export function clearInboxCache(userId, storage) {
  if (!userId) return false

  try {
    const target = storage ?? globalThis.localStorage
    const accountSuffix = `:${encodeURIComponent(userId)}`
    const matchingKeys = []
    for (let index = 0; index < target.length; index += 1) {
      const key = target.key(index)
      if (key?.startsWith('bolkhata:inbox:v') && key.endsWith(accountSuffix)) {
        matchingKeys.push(key)
      }
    }
    matchingKeys.push(getCacheKey(userId))
    for (const key of matchingKeys) target.removeItem(key)
    return true
  } catch (error) {
    console.error('Could not clear the cached customer inbox:', error)
    return false
  }
}
