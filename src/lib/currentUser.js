import { supabase } from './supabase.js'

export async function getAuthenticatedUserId() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error

  const userId = data.session?.user?.id
  if (!userId) throw new Error('You must be signed in to save account data.')

  return userId
}
