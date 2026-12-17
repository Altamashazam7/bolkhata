import { supabase } from '../lib/supabase.js'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { createCustomerIdentityRepository } from './customerIdentityRepositoryFactory.js'

export { createCustomerIdentityRepository } from './customerIdentityRepositoryFactory.js'
export const customerIdentityRepository = createCustomerIdentityRepository({
  client: supabase,
  authenticateUser: getAuthenticatedUserId,
})
