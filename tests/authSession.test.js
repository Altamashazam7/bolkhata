import assert from 'node:assert/strict'
import test from 'node:test'
import { restoreVerifiedAuthUser } from '../src/authSession.js'

function createSession(userId, expiresAt = 2000) {
  return {
    expires_at: expiresAt,
    user: { id: userId },
  }
}

test('offline session restores only while its previously authenticated session is unexpired', async () => {
  let verificationCalls = 0
  const getVerifiedUser = async () => {
    verificationCalls += 1
    return { data: { user: { id: 'account-a' } }, error: null }
  }

  assert.deepEqual(
    await restoreVerifiedAuthUser(createSession('account-a'), {
      online: false,
      getVerifiedUser,
      now: 1_000_000,
    }),
    { id: 'account-a' },
  )
  await assert.rejects(
    restoreVerifiedAuthUser(createSession('account-a', 999), {
      online: false,
      getVerifiedUser,
      now: 1_000_000,
    }),
    /expired account session while offline/,
  )
  assert.equal(verificationCalls, 0)
})

test('online restoration requires successful server verification for the same account', async () => {
  const session = createSession('account-a')
  const restored = await restoreVerifiedAuthUser(session, {
    online: true,
    getVerifiedUser: async () => ({
      data: { user: { id: 'account-a' } },
      error: null,
    }),
  })
  assert.deepEqual(restored, { id: 'account-a' })

  await assert.rejects(
    restoreVerifiedAuthUser(session, {
      online: true,
      getVerifiedUser: async () => ({
        data: { user: { id: 'account-b' } },
        error: null,
      }),
    }),
    /account changed during session restoration/,
  )
  await assert.rejects(
    restoreVerifiedAuthUser(session, {
      online: true,
      getVerifiedUser: async () => ({
        data: { user: null },
        error: new Error('Temporary authentication outage'),
      }),
    }),
    /Temporary authentication outage/,
  )
})
