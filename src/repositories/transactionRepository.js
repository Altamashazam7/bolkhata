import { supabase } from '../lib/supabase'
import { getAuthenticatedUserId } from '../lib/currentUser.js'
import { isPositiveAmount } from '../amounts.js'

const transactionSelection = 'id, customer_id, type, amount, created_at, customers(name)'

function mapTransaction(row) {
  const amount = Number(row.amount)
  const transactionType =
    row.type === 'udhaar' ? 'loan' :
      row.type === 'jama' ? 'repayment' :
        null

  if (!transactionType || !row.customers?.name || !isPositiveAmount(amount)) {
    throw new Error('Received an invalid transaction record from Supabase.')
  }

  return {
    id: row.id,
    customerId: row.customer_id,
    contact: row.customers.name,
    amount,
    transactionType,
    createdAt: new Date(row.created_at).getTime(),
  }
}

export const transactionRepository = {
  async getAll() {
    const { data, error } = await supabase
      .from('transactions')
      .select(transactionSelection)
      .order('created_at', { ascending: true })

    if (error) throw error

    return data.map(mapTransaction)
  },

  async getCustomerBalance(customerId) {
    const { data, error } = await supabase
      .from('transactions')
      .select('type, amount')
      .eq('customer_id', customerId)

    if (error) throw error

    return data.reduce((balance, transaction) => {
      if (transaction.type === 'udhaar') return balance + transaction.amount
      if (transaction.type === 'jama') return balance - transaction.amount
      throw new Error(`Unsupported transaction type: ${transaction.type}`)
    }, 0)
  },

  async create({ contact, amount, transactionType }, expectedUserId) {
    if (!isPositiveAmount(amount)) {
      throw new RangeError('Transaction amount must be greater than zero.')
    }

    const type =
      transactionType === 'loan' ? 'udhaar' :
        transactionType === 'repayment' ? 'jama' :
          null

    if (!type) throw new Error(`Unsupported transaction type: ${transactionType}`)

    const userId = await getAuthenticatedUserId(expectedUserId)
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id')
      .eq('name', contact)
      .single()

    if (customerError) throw customerError

    const { data, error } = await supabase
      .from('transactions')
      .insert({ customer_id: customer.id, type, amount, user_id: userId })
      .select(transactionSelection)
      .single()

    if (error) throw error

    return mapTransaction(data)
  },

  async delete(id, expectedUserId) {
    const userId = await getAuthenticatedUserId(expectedUserId)
    const { data, error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select(transactionSelection)
      .single()

    if (error) throw error
    return mapTransaction(data)
  },
}
