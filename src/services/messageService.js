import {
  MESSAGE_SEARCH_MAX_OFFSET,
  MESSAGE_SEARCH_PAGE_SIZE,
  messageRepository,
} from '../repositories/messageRepository.js'

export const MAX_MESSAGE_SEARCH_RESULTS = MESSAGE_SEARCH_MAX_OFFSET + MESSAGE_SEARCH_PAGE_SIZE

export function getMessages(customerId) {
  return messageRepository.getLast(100, customerId)
}

export function getUnassignedMessages() {
  return messageRepository.getUnassigned()
}

export function searchMessages(query, { offset = 0, limit = MESSAGE_SEARCH_PAGE_SIZE } = {}) {
  if (offset > MESSAGE_SEARCH_MAX_OFFSET) {
    throw new RangeError(`Message search is limited to ${MAX_MESSAGE_SEARCH_RESULTS} results.`)
  }
  return messageRepository.searchText(query, { offset, limit })
}

export function getMessageContext(customerId, sequence) {
  return messageRepository.getContext(customerId, sequence)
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
