import { supabase } from '../lib/supabase'
import { getAuthenticatedUserId } from '../lib/currentUser.js'

export const customerRepository = {
  async getAll() {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) throw error

    return data
  },

  async create({ name, phone }, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { data, error } = await supabase
      .from('customers')
      .insert({ name, phone, user_id: userId })
      .select('*')
      .single()

    if (error) throw error

    return data
  },

  async update(id, { name, phone }, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { data, error } = await supabase
      .from('customers')
      .update({ name, phone })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single()

    if (error) throw error

    return data
  },

  async archive(id, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { data, error } = await supabase
      .from('customers')
      .update({ archived: true })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single()

    if (error) throw error

    return data
  },
}
