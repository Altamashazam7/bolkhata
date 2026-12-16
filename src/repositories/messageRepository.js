import { supabase } from '../lib/supabase.js'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { mapMessage } from './messageRecord.js'
import {
  createMessageSearchRepository,
  MESSAGE_SEARCH_MAX_OFFSET,
  MESSAGE_SEARCH_PAGE_SIZE,
} from './messageSearchRepository.js'

export { MESSAGE_SEARCH_MAX_OFFSET, MESSAGE_SEARCH_PAGE_SIZE }

function getMessageContent(message) {
  const content = { ...message }
  delete content.id
  delete content.role
  delete content.time
  delete content.customerId
  delete content.sequence
  return content
}

function toMessageRow(message) {
  return {
    id: message.id,
    role: message.role,
    customer_id: message.customerId ?? null,
    content: getMessageContent(message),
  }
}

export function createMessageRepository({
  client,
  authenticateUser = getAuthenticatedUserId,
}) {
  const searchRepository = createMessageSearchRepository({ client })
  return {
    async getLast(limit = 100, customerId) {
      if (!customerId) {
        throw new Error('A customer ID is required to load a customer conversation.')
      }
      const { data, error } = await client
        .from('messages')
        .select('id, sequence, role, content, created_at, customer_id')
        .eq('customer_id', customerId)
        .order('sequence', { ascending: false })
        .limit(limit)

      if (error) throw error
      return data.reverse().map(mapMessage)
    },

    async getUnassigned(limit = 100) {
      const { data, error } = await client
        .from('messages')
        .select('id, sequence, role, content, created_at, customer_id')
        .is('customer_id', null)
        .order('sequence', { ascending: false })
        .limit(limit)

      if (error) throw error
      return data.reverse().map(mapMessage)
    },

    searchText(query, options) {
      return searchRepository.searchText(query, options)
    },

    getContext(customerId, sequence) {
      return searchRepository.getContext(customerId, sequence)
    },

    async createMany(messages, expectedUserId) {
      if (!messages.length) return

      const userId = await authenticateUser(expectedUserId)
      const { error } = await client
        .from('messages')
        .insert(messages.map((message) => ({
          ...toMessageRow(message),
          user_id: userId,
        })))

      if (error) throw error
    },

    async update(message, expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const { error } = await client
        .from('messages')
        .update({
          customer_id: message.customerId ?? null,
          content: getMessageContent(message),
        })
        .eq('id', message.id)
        .eq('user_id', userId)
        .select('id')
        .single()

      if (error) throw error
    },

    async clearAll(expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const { error } = await client
        .from('messages')
        .delete()
        .eq('user_id', userId)
        .not('id', 'is', null)

      if (error) throw error
    },
  }
}

export const messageRepository = createMessageRepository({ client: supabase })
