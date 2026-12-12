import { supabase } from '../lib/supabase.js'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { createTransactionRepository } from './transactionRepositoryFactory.js'

export { TRANSACTION_PAGE_SIZE } from './transactionRepositoryFactory.js'

export const transactionRepository = createTransactionRepository({
  client: supabase,
  authenticateUser: getAuthenticatedUserId,
})
