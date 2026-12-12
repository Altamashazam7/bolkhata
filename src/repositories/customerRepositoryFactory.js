import { normalizeName } from '../contactMatching.js'

export function createCustomerRepository({
  client,
  authenticateUser,
}) {
  return {
    async getAll(expectedUserId) {
      const userId = await authenticateUser(expectedUserId)
      const [customerResult, aliasResult] = await Promise.all([
        client
          .from('customers')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
        client
          .from('customer_aliases')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true }),
      ])

      if (customerResult.error) throw customerResult.error
      if (aliasResult.error) throw aliasResult.error

      const aliasesByCustomer = new Map()
      for (const alias of aliasResult.data) {
        const aliases = aliasesByCustomer.get(alias.customer_id) ?? []
        aliases.push(alias)
        aliasesByCustomer.set(alias.customer_id, aliases)
      }

      return customerResult.data.map((customer) => ({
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
