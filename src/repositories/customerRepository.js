import { supabase } from '../lib/supabase'

export const customerRepository = {
  async getAll() {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) throw error

    return data
  },

  async create({ name, phone }) {
    const { data, error } = await supabase
      .from('customers')
      .insert({ name, phone })
      .select('*')
      .single()

    if (error) throw error

    return data
  },

  async update(id, { name, phone }) {
    const { data, error } = await supabase
      .from('customers')
      .update({ name, phone })
      .eq('id', id)
      .select('*')
      .single()

    if (error) throw error

    return data
  },

  async archive(id) {
    const { data, error } = await supabase
      .from('customers')
      .update({ archived: true })
      .eq('id', id)
      .select('*')
      .single()

    if (error) throw error

    return data
  },
}
