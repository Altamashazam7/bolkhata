import { customerRepository } from '../repositories/customerRepository.js'

export function getCustomers() {
  return customerRepository.getAll()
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
