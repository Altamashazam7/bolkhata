import { supabase } from '../lib/supabase'

export const customerRepository = {
  async getAll() {
    const { data, error } = await supabase.from('customers').select('*')

    if (error) throw error

    return data
  },
}
