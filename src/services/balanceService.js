import { transactionRepository } from '../repositories/transactionRepository.js'

export function getCustomerBalance(customerId) {
  return transactionRepository.getCustomerBalance(customerId)
}
