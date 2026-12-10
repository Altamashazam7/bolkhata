import { transactionRepository } from '../repositories/transactionRepository.js'

export function getTransactions() {
  return transactionRepository.getAll()
}

export function createTransaction(transaction, expectedUserId) {
  return transactionRepository.create(transaction, expectedUserId)
}
