import { normalizeName } from './contactMatching.js'

export function preserveOriginalInput(text) {
  return normalizeName(text)
}

export function buildUserMessage({ id, text, time, customerId }) {
  return {
    id,
    role: 'user',
    text,
    normalizedText: preserveOriginalInput(text),
    time,
    customerId,
  }
}
