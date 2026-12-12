import { transactionRepository } from '../repositories/transactionRepository.js'

export function getTransactions() {
  return transactionRepository.getAll()
}

export function createTransaction(transaction, expectedUserId) {
  return transactionRepository.create(transaction, expectedUserId)
}

export function deleteTransaction(id, expectedUserId) {
  return transactionRepository.delete(id, expectedUserId)
}

export function editTransaction(id, transaction, expectedUserId) {
  return transactionRepository.edit(id, transaction, expectedUserId)
}

export function reverseTransaction(id, expectedUserId) {
  return transactionRepository.reverse(id, expectedUserId)
}

export function undoTransaction(id, expectedUserId) {
  return transactionRepository.undo(id, expectedUserId)
}
