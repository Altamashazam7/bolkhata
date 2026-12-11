import { customerIdentityRepository } from '../repositories/customerIdentityRepository.js'

export function confirmCustomerAlias(alias, expectedUserId) {
  return customerIdentityRepository.confirmAlias(alias, expectedUserId)
}

export function recordCustomerMatch(match, expectedUserId) {
  return customerIdentityRepository.recordMatch(match, expectedUserId)
}
