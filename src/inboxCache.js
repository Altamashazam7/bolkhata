export const INBOX_CACHE_VERSION = 2

const CACHE_KEY_PREFIX = `bolkhata:inbox:v${INBOX_CACHE_VERSION}:`
const ACTIVE_ACCOUNT_KEY = 'bolkhata:inbox:active-account'
const CACHE_STALE_AFTER_MS = 24 * 60 * 60 * 1000

function getCacheKey(userId) {
  return `${CACHE_KEY_PREFIX}${encodeURIComponent(userId)}`
}

function isValidCache(cache, userId) {
  const customers = cache?.customers
  const balances = cache?.balances
  const activity = cache?.activity
  const validMetadata = cache &&
    cache.version === INBOX_CACHE_VERSION &&
    cache.userId === userId &&
    Array.isArray(customers) &&
    customers.every((customer) =>
      customer && typeof customer.id === 'string' && customer.id.length > 0,
    ) &&
    new Set(customers.map(({ id }) => id)).size === customers.length &&
    balances &&
    typeof balances === 'object' &&
    !Array.isArray(balances) &&
    activity &&
    typeof activity === 'object' &&
    !Array.isArray(activity) &&
    cache.summary &&
    typeof cache.summary === 'object' &&
    !Array.isArray(cache.summary) &&
    Number.isFinite(Date.parse(cache.updatedAt))
  if (!validMetadata) return false

  return customers.every(({ id }) =>
    Object.prototype.hasOwnProperty.call(balances, id) &&
    Number.isFinite(balances[id]) &&
    Object.prototype.hasOwnProperty.call(activity, id) &&
    activity[id] &&
    typeof activity[id].text === 'string' &&
    typeof activity[id].time === 'string',
  )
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

export function inspectInboxCache(userId, storage, now = Date.now()) {
  if (!userId) return { state: 'no-cache', population: 'empty', stale: false, cache: null }

  try {
    const target = storage ?? globalThis.localStorage
    const stored = target.getItem(getCacheKey(userId))
    if (!stored) {
      return { state: 'no-cache', population: 'empty', stale: false, cache: null }
    }

    let cache
    try {
      cache = JSON.parse(stored)
    } catch {
      return { state: 'corrupted', population: 'unknown', stale: true, cache: null }
    }
    if (!isValidCache(cache, userId)) {
      return { state: 'corrupted', population: 'unknown', stale: true, cache: null }
    }

    const population = cache.customers.length ? 'populated' : 'empty'
    const stale = now - Date.parse(cache.updatedAt) > CACHE_STALE_AFTER_MS
    return {
      state: population === 'empty' ? 'empty' : stale ? 'stale' : 'populated',
      population,
      stale,
      cache,
    }
  } catch (error) {
    console.error('Could not inspect the cached customer inbox:', error)
    return { state: 'unavailable', population: 'unknown', stale: true, cache: null }
  }
}

export function readBootInboxCache(storage) {
  try {
    const target = storage ?? globalThis.localStorage
    const activeUserId = target.getItem(ACTIVE_ACCOUNT_KEY)
    if (activeUserId) {
      const activeCache = inspectInboxCache(activeUserId, target)
      if (activeCache.population === 'populated') return activeCache.cache
      target.removeItem(ACTIVE_ACCOUNT_KEY)
      return null
    }

    const candidateKeys = []
    for (let index = 0; index < target.length; index += 1) {
      const key = target.key(index)
      if (key?.startsWith(CACHE_KEY_PREFIX)) candidateKeys.push(key)
    }

    const validCaches = []
    for (const key of candidateKeys) {
      const userId = decodeURIComponent(key.slice(CACHE_KEY_PREFIX.length))
      const cache = inspectInboxCache(userId, target)
      if (cache.population === 'populated') validCaches.push(cache.cache)
    }

    if (validCaches.length !== 1) return null
    target.setItem(ACTIVE_ACCOUNT_KEY, validCaches[0].userId)
    return validCaches[0]
  } catch (error) {
    console.error('Could not restore the cached customer inbox:', error)
    return null
  }
}

export function isInboxCacheDowngrade(existingCache, incomingCache) {
  if (!existingCache?.customers?.length) return false
  if (
    !incomingCache?.customers?.length ||
    !isValidCache(incomingCache, incomingCache.userId)
  ) return true

  const incomingCustomerIds = new Set(
    incomingCache.customers.map(({ id }) => id),
  )
  return existingCache.customers.some(({ id }) => !incomingCustomerIds.has(id))
}

export function writeInboxCache(cache, storage) {
  if (!cache?.userId || !isValidCache(cache, cache.userId)) return false
  if (cache.customers.length === 0) {
    console.warn('Skipped writing an empty customer inbox snapshot.')
    return false
  }

  return persistInboxCache(cache, storage, false)
}

export function replaceInboxCache(cache, storage) {
  if (!cache?.userId || !isValidCache(cache, cache.userId)) return false
  return persistInboxCache(cache, storage, true)
}

function persistInboxCache(cache, storage, authoritative) {
  try {
    const target = storage ?? globalThis.localStorage
    const existingCache = readInboxCache(cache.userId, target)
    if (
      !authoritative &&
      existingCache &&
      isInboxCacheDowngrade(existingCache, cache)
    ) {
      console.warn('Skipped a customer inbox cache downgrade.')
      return false
    }
    target.setItem(getCacheKey(cache.userId), JSON.stringify(cache))
    target.setItem(ACTIVE_ACCOUNT_KEY, cache.userId)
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
    if (target.getItem(ACTIVE_ACCOUNT_KEY) === userId) {
      target.removeItem(ACTIVE_ACCOUNT_KEY)
    }
    return true
  } catch (error) {
    console.error('Could not clear the cached customer inbox:', error)
    return false
  }
}
