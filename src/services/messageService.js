import { messageRepository } from '../repositories/messageRepository.js'

export function getMessages(customerId) {
  return messageRepository.getLast(100, customerId)
}

export function getUnassignedMessages() {
  return messageRepository.getUnassigned()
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
