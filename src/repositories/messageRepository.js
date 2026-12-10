import { supabase } from '../lib/supabase.js'
import { getAuthenticatedUserId } from '../lib/currentUser.js'

function mapMessage(row) {
  return {
    ...row.content,
    id: row.id,
    role: row.role,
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
  return content
}

function toMessageRow(message) {
  return {
    id: message.id,
    role: message.role,
    content: getMessageContent(message),
  }
}

export const messageRepository = {
  async getLast(limit = 100) {
    const { data, error } = await supabase
      .from('messages')
      .select('id, role, content, created_at')
      .order('sequence', { ascending: false })
      .limit(limit)

    if (error) throw error

    return data.reverse().map(mapMessage)
  },

  async createMany(messages) {
    if (!messages.length) return

    const userId = await getAuthenticatedUserId()
    const { error } = await supabase
      .from('messages')
      .insert(messages.map((message) => ({
        ...toMessageRow(message),
        user_id: userId,
      })))

    if (error) throw error
  },

  async update(message) {
    const { error } = await supabase
      .from('messages')
      .update({ content: getMessageContent(message) })
      .eq('id', message.id)
      .select('id')
      .single()

    if (error) throw error
  },

  async clearAll() {
    const { error } = await supabase
      .from('messages')
      .delete()
      .not('id', 'is', null)

    if (error) throw error
  },
}
