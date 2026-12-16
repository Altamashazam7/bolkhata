export function mapMessage(row) {
  return {
    ...row.content,
    id: row.id,
    sequence: row.sequence,
    role: row.role,
    customerId: row.customer_id,
    time: new Date(row.created_at).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    }),
  }
}
