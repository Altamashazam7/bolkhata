import { shopProfileRepository } from '../repositories/shopProfileRepository.js'

export function getShopProfile(userId) {
  return shopProfileRepository.getByUserId(userId)
}

export function saveShopProfile(userId, profile) {
  return shopProfileRepository.save({ ...profile, user_id: userId })
}
