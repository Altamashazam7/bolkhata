import { messageRepository } from '../repositories/messageRepository.js'

export function getMessages() {
  return messageRepository.getLast(100)
}

export function saveMessages(messages) {
  return messageRepository.createMany(messages)
}

export function updateMessage(message) {
  return messageRepository.update(message)
}

export function clearMessages() {
  return messageRepository.clearAll()
}
