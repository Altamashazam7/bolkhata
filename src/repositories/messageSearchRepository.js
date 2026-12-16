import { mapMessage } from './messageRecord.js'

export const MESSAGE_SEARCH_PAGE_SIZE = 10
export const MESSAGE_SEARCH_MAX_OFFSET = 20
const MESSAGE_CONTEXT_BEFORE_LIMIT = 25
const MESSAGE_CONTEXT_AFTER_LIMIT = 25

export function createMessageSearchRepository({ client }) {
  return {
    async searchText(
      query,
      { offset = 0, limit = MESSAGE_SEARCH_PAGE_SIZE, customerIds } = {},
    ) {
      if (!Number.isInteger(offset) || offset < 0 || offset > MESSAGE_SEARCH_MAX_OFFSET) {
        throw new RangeError('Message search offset is outside the supported result window.')
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > MESSAGE_SEARCH_PAGE_SIZE) {
        throw new RangeError(`Message search page size must be between 1 and ${MESSAGE_SEARCH_PAGE_SIZE}.`)
      }
      if (customerIds !== undefined && !Array.isArray(customerIds)) {
        throw new TypeError('Message search customer IDs must be an array.')
      }

      const normalizedQuery = String(query ?? '').trim()
      if (normalizedQuery.length < 2 || customerIds?.length === 0) {
        return { messages: [], nextOffset: offset, hasMore: false }
      }

      const escapedQuery = normalizedQuery.replace(/[\\%_*]/g, '\\$&')
      let messageQuery = client
        .from('messages')
        .select('id, sequence, role, content, created_at, customer_id')
        .not('customer_id', 'is', null)
      if (customerIds) messageQuery = messageQuery.in('customer_id', customerIds)
      const { data, error } = await messageQuery
        .ilike('content->>text', `%${escapedQuery}%`)
        .order('sequence', { ascending: false })
        .range(offset, offset + limit)

      if (error) throw error
      const hasMore = data.length > limit
      const messages = data.slice(0, limit).map(mapMessage)

      return {
        messages,
        nextOffset: offset + messages.length,
        hasMore,
      }
    },

    async getContext(customerId, sequence) {
      if (!customerId) {
        throw new Error('A customer ID is required to load message context.')
      }
      if (!Number.isFinite(Number(sequence)) || Number(sequence) < 1) {
        throw new RangeError('A valid message sequence is required to load message context.')
      }

      const previousQuery = client
        .from('messages')
        .select('id, sequence, role, content, created_at, customer_id')
        .eq('customer_id', customerId)
        .lte('sequence', sequence)
        .order('sequence', { ascending: false })
        .limit(MESSAGE_CONTEXT_BEFORE_LIMIT)
      const nextQuery = client
        .from('messages')
        .select('id, sequence, role, content, created_at, customer_id')
        .eq('customer_id', customerId)
        .gt('sequence', sequence)
        .order('sequence', { ascending: true })
        .limit(MESSAGE_CONTEXT_AFTER_LIMIT)
      const [previousResult, nextResult] = await Promise.all([previousQuery, nextQuery])

      if (previousResult.error) throw previousResult.error
      if (nextResult.error) throw nextResult.error

      return [
        ...previousResult.data.reverse().map(mapMessage),
        ...nextResult.data.map(mapMessage),
      ]
    },
  }
}
