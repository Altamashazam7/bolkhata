import { customerRepository } from '../repositories/customerRepository.js'

export function getCustomers() {
  return customerRepository.getAll()
}
