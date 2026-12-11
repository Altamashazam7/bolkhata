import { supabase } from '../lib/supabase'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { normalizeName } from '../contactMatching.js'
import { buildConfirmedAlias } from '../customerIdentity.js'

export const customerIdentityRepository = {
  async confirmAlias({ customerId, alias, sourceLanguage }, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const normalizedAlias = normalizeName(alias)
    if (!normalizedAlias) throw new Error('Alias is required.')

    const { data: existing, error: lookupError } = await supabase
      .from('customer_aliases')
      .select('id, customer_id, usage_count')
      .eq('user_id', userId)
      .eq('normalized_alias', normalizedAlias)
      .maybeSingle()

    if (lookupError) throw lookupError
    if (existing && existing.customer_id !== customerId) {
      throw new Error('This alias is already linked to another customer.')
    }

    const values = buildConfirmedAlias({
      userId,
      customerId,
      alias,
      sourceLanguage,
      existing,
    })

    const query = existing
      ? supabase
        .from('customer_aliases')
        .update(values)
        .eq('id', existing.id)
        .eq('user_id', userId)
      : supabase
        .from('customer_aliases')
        .insert(values)

    const { data, error } = await query.select('*').single()
    if (error) throw error
    return data
  },

  async recordMatch({ originalInput, matchedCustomerId, confidence, matchMethod }, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { error } = await supabase
      .from('customer_match_audit')
      .insert({
        user_id: userId,
        original_input: originalInput,
        matched_customer_id: matchedCustomerId ?? null,
        confidence,
        match_method: matchMethod,
      })

    if (error) throw error
  },
}
