const DRAFTS_STORAGE_KEY = 'bolkhata:customer-drafts:v1'

function isDraftMap(drafts) {
  return drafts !== null &&
    typeof drafts === 'object' &&
    !Array.isArray(drafts) &&
    Object.entries(drafts).every(([key, value]) =>
      key.length > 0 && typeof value === 'string',
    )
}

export function readCustomerDrafts(storage) {
  try {
    const target = storage ?? globalThis.localStorage
    const stored = target.getItem(DRAFTS_STORAGE_KEY)
    if (!stored) return {}

    const drafts = JSON.parse(stored)
    if (!isDraftMap(drafts)) {
      console.error('Could not read customer drafts: stored draft data is invalid.')
      return {}
    }
    return drafts
  } catch (error) {
    console.error('Could not read customer drafts:', error)
    return {}
  }
}

export function writeCustomerDrafts(drafts, storage) {
  if (!isDraftMap(drafts)) {
    console.error('Could not save customer drafts: draft data is invalid.')
    return false
  }

  try {
    const target = storage ?? globalThis.localStorage
    target.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts))
    return true
  } catch (error) {
    console.error('Could not save customer drafts:', error)
    return false
  }
}

export function getCustomerDraftKey(accountId, customerId) {
  if (!accountId || !customerId) return null
  return JSON.stringify([String(accountId), String(customerId)])
}

export function getCustomerDraft(drafts, key) {
  return key ? drafts[key] ?? '' : ''
}

export function saveCustomerDraft(drafts, key, value) {
  if (!key) return drafts
  if (value === '') return clearCustomerDraft(drafts, key)
  return { ...drafts, [key]: value }
}

export function clearCustomerDraft(drafts, key) {
  if (!key || !Object.prototype.hasOwnProperty.call(drafts, key)) return drafts
  const updatedDrafts = { ...drafts }
  delete updatedDrafts[key]
  return updatedDrafts
}
