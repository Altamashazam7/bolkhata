import { customerRepository } from '../repositories/customerRepository.js'

export function getCustomers(expectedUserId) {
  return customerRepository.getAll(expectedUserId)
}

export function createCustomer(customer, expectedUserId) {
  return customerRepository.create(customer, expectedUserId)
}

export function updateCustomer(id, customer, expectedUserId) {
  return customerRepository.update(id, customer, expectedUserId)
}

export function archiveCustomer(id, expectedUserId) {
  return customerRepository.archive(id, expectedUserId)
}

export function restoreCustomer(id, expectedUserId) {
  return customerRepository.restore(id, expectedUserId)
}
