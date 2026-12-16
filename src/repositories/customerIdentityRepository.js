import { supabase } from '../lib/supabase'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { normalizeAlias } from '../contactMatching.js'
import { assertAliasCanBeConfirmed, buildConfirmedAlias } from '../customerIdentity.js'

export const customerIdentityRepository = {
  async confirmAlias({ customerId, alias, sourceLanguage }, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const normalizedAlias = normalizeAlias(alias)
    if (!normalizedAlias) throw new Error('Alias is required.')

    const { data: existing, error: lookupError } = await supabase
      .from('customer_aliases')
      .select('id, customer_id, usage_count')
      .eq('user_id', userId)
      .eq('normalized_alias', normalizedAlias)
      .maybeSingle()

    if (lookupError) throw lookupError
    assertAliasCanBeConfirmed(existing, customerId)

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
    await getAuthenticatedUserId(expectedUserId)
    const { error } = await supabase.rpc('record_customer_match', {
      p_original_input: originalInput,
      p_matched_customer_id: matchedCustomerId ?? null,
      p_confidence: confidence,
      p_match_method: matchMethod,
    })

    if (error) throw error
  },
}
