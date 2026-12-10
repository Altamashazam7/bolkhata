import { supabase } from './supabase.js'
import { resolveExpectedUserId } from './authOwnership.js'

export async function getAuthenticatedUserId(expectedUserId) {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error

  const userId = data.session?.user?.id
  return resolveExpectedUserId(userId, expectedUserId)
}
