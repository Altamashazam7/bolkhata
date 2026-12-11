import { supabase } from '../lib/supabase.js'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { createCustomerRepository } from './customerRepositoryFactory.js'

export { createCustomerRepository } from './customerRepositoryFactory.js'

export const customerRepository = createCustomerRepository({
  client: supabase,
  authenticateUser: getAuthenticatedUserId,
})
