import { normalizeName } from '../contactMatching.js'

const CUSTOMER_PAGE_SIZE = 500

async function getCompleteRows(query, userId, tableName) {
  const rows = []
  const seenIds = new Set()
  let offset = 0
  let expectedCount = null

  while (expectedCount === null || offset < expectedCount) {
    const { data, error, count } = await query()
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + CUSTOMER_PAGE_SIZE - 1)

    if (error) throw error
    if (!Number.isInteger(count) || count < 0) {
      throw new Error(`Could not verify the complete ${tableName} response.`)
    }
    if (expectedCount !== null && count !== expectedCount) {
      throw new Error(`The ${tableName} response changed during synchronisation.`)
    }
    expectedCount = count

    const expectedPageLength = Math.min(CUSTOMER_PAGE_SIZE, expectedCount - offset)
    if (!Array.isArray(data) || data.length !== expectedPageLength) {
      throw new Error(`The ${tableName} response was incomplete.`)
    }
    for (const row of data) {
      if (!row?.id || seenIds.has(row.id)) {
        throw new Error(`The ${tableName} response contained duplicate or invalid records.`)
      }
      seenIds.add(row.id)
    }
    rows.push(...data)
    offset += data.length
  }

  return rows
}

export function createCustomerRepository({
  client,
  authenticateUser,
}) {
  return {
    async getAll(expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const [customers, aliases] = await Promise.all([
        getCompleteRows(
          () => client.from('customers'),
          userId,
          'customer',
        ),
        getCompleteRows(
          () => client.from('customer_aliases'),
          userId,
          'customer alias',
        ),
      ])

      const aliasesByCustomer = new Map()
      for (const alias of aliases) {
        const aliases = aliasesByCustomer.get(alias.customer_id) ?? []
        aliases.push(alias)
        aliasesByCustomer.set(alias.customer_id, aliases)
      }

      return customers.map((customer) => ({
        ...customer,
        aliases: aliasesByCustomer.get(customer.id) ?? [],
      }))
    },

    async create({ name, phone }, expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const { data, error } = await client
        .from('customers')
        .insert({
          name,
          display_name: name,
          phone,
          normalized_name: normalizeName(name),
          user_id: userId,
        })
        .select('*')
        .single()

      if (error) throw error
      return data
    },

    async update(id, { name, phone }, expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const { data, error } = await client
        .from('customers')
        .update({
          name,
          display_name: name,
          phone,
          normalized_name: normalizeName(name),
        })
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single()

      if (error) throw error
      return data
    },

    async archive(id, expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const { data, error } = await client
        .from('customers')
        .update({ archived: true })
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single()

      if (error) throw error
      return data
    },

    async restore(id, expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const { data, error } = await client
        .from('customers')
        .update({ archived: false })
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .single()

      if (error) throw error
      return data
    },
  }
}
