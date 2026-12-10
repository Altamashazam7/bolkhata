import { messageRepository } from '../repositories/messageRepository.js'

export function getMessages(customerId, includeLegacy = false) {
  return messageRepository.getLast(100, customerId, includeLegacy)
}

export function saveMessages(messages, expectedUserId) {
  return messageRepository.createMany(messages, expectedUserId)
}

export function updateMessage(message, expectedUserId) {
  return messageRepository.update(message, expectedUserId)
}

export function clearMessages(expectedUserId) {
  return messageRepository.clearAll(expectedUserId)
}
