import { supabase } from '../lib/supabase.js'
import { getAuthenticatedUserId } from '../lib/currentUser.js'

function mapMessage(row) {
  return {
    ...row.content,
    id: row.id,
    role: row.role,
    customerId: row.customer_id,
    time: new Date(row.created_at).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    }),
  }
}

function getMessageContent(message) {
  const content = { ...message }
  delete content.id
  delete content.role
  delete content.time
  delete content.customerId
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

export const messageRepository = {
  async getLast(limit = 100, customerId = null, includeLegacy = false) {
    let query = supabase
      .from('messages')
      .select('id, role, content, created_at, customer_id')
      .order('sequence', { ascending: false })
      .limit(limit)

    if (customerId) {
      query = includeLegacy
        ? query.or(`customer_id.eq.${customerId},customer_id.is.null`)
        : query.eq('customer_id', customerId)
    }

    const { data, error } = await query

    if (error) throw error

    return data.reverse().map(mapMessage)
  },

  async createMany(messages, expectedUserId) {
    if (!messages.length) return

    const userId = await getAuthenticatedUserId(expectedUserId)
    const { error } = await supabase
      .from('messages')
      .insert(messages.map((message) => ({
        ...toMessageRow(message),
        user_id: userId,
      })))

    if (error) throw error
  },

  async update(message, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { error } = await supabase
      .from('messages')
      .update({ content: getMessageContent(message) })
      .eq('id', message.id)
      .eq('user_id', userId)
      .select('id')
      .single()

    if (error) throw error
  },

  async clearAll(expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { error } = await supabase
      .from('messages')
      .delete()
      .eq('user_id', userId)
      .not('id', 'is', null)

    if (error) throw error
  },
}
