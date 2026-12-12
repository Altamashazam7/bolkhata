function isLedgerUpdate(message, userId) {
  return message?.type === 'ledger-updated' && message.userId === userId
}

export function createAccountSyncChannel(userId, onUpdate, environment = globalThis) {
  const storageKey = `bolkhata:ledger-updated:${encodeURIComponent(userId)}`
  let channel = null
  let storageListener = null

  if (typeof environment.BroadcastChannel === 'function') {
    let candidate
    try {
      candidate = new environment.BroadcastChannel(`bolkhata:${userId}`)
      candidate.addEventListener('message', (event) => {
        if (isLedgerUpdate(event.data, userId)) onUpdate()
      })
      channel = candidate
    } catch (error) {
      candidate?.close()
      console.error('Could not open the account sync channel:', error)
    }
  }

  if (typeof environment.addEventListener === 'function') {
    storageListener = (event) => {
      if (event.key !== storageKey || !event.newValue) return

      let message
      try {
        message = JSON.parse(event.newValue)
      } catch (error) {
        console.error('Could not read an account sync update:', error)
        return
      }
      if (isLedgerUpdate(message, userId)) onUpdate()
    }
    environment.addEventListener('storage', storageListener)
  }

  return {
    announceUpdate() {
      const message = { type: 'ledger-updated', userId, revision: `${Date.now()}-${Math.random()}` }
      if (channel) {
        try {
          channel.postMessage(message)
          return
        } catch (error) {
          console.error('Could not announce the account sync update:', error)
        }
      }

      if (!storageListener) {
        console.error('Account synchronization is unavailable in this browser.')
        return
      }

      try {
        environment.localStorage.setItem(storageKey, JSON.stringify(message))
      } catch (error) {
        console.error('Could not store the account sync update:', error)
      }
    },
    close() {
      channel?.close()
      if (storageListener && typeof environment.removeEventListener === 'function') {
        environment.removeEventListener('storage', storageListener)
      }
    },
  }
}
