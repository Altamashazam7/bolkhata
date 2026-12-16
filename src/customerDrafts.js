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
