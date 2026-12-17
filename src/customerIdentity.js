import { normalizeAlias } from './contactMatching.js'

export function buildConfirmedAlias({
  userId,
  customerId,
  alias,
  sourceLanguage,
  existing,
  now = new Date().toISOString(),
}) {
  const normalizedAlias = normalizeAlias(alias)
  if (!normalizedAlias) throw new Error('Alias is required.')

  return {
    user_id: userId,
    customer_id: customerId,
    alias: alias.trim(),
    normalized_alias: normalizedAlias,
    source_language: sourceLanguage,
    confirmed: true,
    usage_count: (existing?.usage_count ?? 0) + 1,
    last_used_at: now,
    last_confirmed_at: now,
  }
}

export function getAuditCustomerId(matchAudit) {
  return matchAudit?.matchedCustomerId ?? null
}

export function getCustomerMatchAuditDiagnostic(error) {
  const code = error?.code
  return {
    code: typeof code === 'string' && /^[A-Za-z0-9_-]{1,32}$/u.test(code)
      ? code
      : 'unknown',
  }
}

export function assertAliasCanBeConfirmed(existing, customerId) {
  if (existing && existing.customer_id !== customerId) {
    throw new Error('This alias is already linked to another customer.')
  }
}
