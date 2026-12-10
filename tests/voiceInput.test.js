import assert from 'node:assert/strict'
import test from 'node:test'
import { tryStartRecognition } from '../src/voiceInput.js'

test('starts voice recognition when the browser accepts it', () => {
  let started = false
  const result = tryStartRecognition({
    start() {
      started = true
    },
  })

  assert.equal(started, true)
  assert.equal(result, null)
})

test('returns synchronous browser errors so the UI can recover', () => {
  const error = new Error('Microphone is unavailable')
  const result = tryStartRecognition({
    start() {
      throw error
    },
  })

  assert.equal(result, error)
})
