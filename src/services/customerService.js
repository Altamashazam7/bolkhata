import { customerRepository } from '../repositories/customerRepository.js'

export function getCustomers() {
  return customerRepository.getAll()
}

export function createCustomer(customer) {
  return customerRepository.create(customer)
}

export function updateCustomer(id, customer) {
  return customerRepository.update(id, customer)
}

export function archiveCustomer(id) {
  return customerRepository.archive(id)
}
