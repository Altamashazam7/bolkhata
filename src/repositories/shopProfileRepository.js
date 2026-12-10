import { supabase } from '../lib/supabase.js'

const profileFields = 'user_id, shop_name, owner_name, phone, upi_id'

export const shopProfileRepository = {
  async getByUserId(userId) {
    const { data, error } = await supabase
      .from('shop_profile')
      .select(profileFields)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) throw error

    return data
  },

  async save(profile) {
    const { data, error } = await supabase
      .from('shop_profile')
      .upsert(profile, { onConflict: 'user_id' })
      .select(profileFields)
      .single()

    if (error) throw error

    return data
  },
}
