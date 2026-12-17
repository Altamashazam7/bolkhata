import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('auth recovery preserves cached data and withholds it until identity is verified', async () => {
  const appSource = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const authHandlerStart = appSource.indexOf('const applyAuthUser = (user) =>')
  const authHandlerEnd = appSource.indexOf('\n    const subscription =', authHandlerStart)
  const authHandler = appSource.slice(authHandlerStart, authHandlerEnd)
  const authEffectEnd = appSource.indexOf('\n  const SpeechRecognition', authHandlerEnd)
  const authEffect = appSource.slice(authHandlerStart, authEffectEnd)
  const logoutStart = appSource.indexOf('async function handleLogout()')
  const logoutEnd = appSource.indexOf('\n  async function retryAuthSession()', logoutStart)
  const logoutHandler = appSource.slice(logoutStart, logoutEnd)

  assert.notEqual(authHandlerStart, -1)
  assert.doesNotMatch(authHandler, /clearInboxCache/)
  assert.match(authHandler, /setSearchHighlight\(null\)/)
  assert.doesNotMatch(appSource, /setSearchTargetMessageId/)
  assert.match(appSource, /if \(authLoading\) return <LoadingScreen message="Checking your account…"/)
  assert.match(appSource, /if \(authLoadError\) \{/)
  assert.match(appSource, /if \(!authUser\) return <AuthScreen \/>/)
  assert.match(authEffect, /getAuthSession\(\)[\s\S]*applyAuthUser\(user\)/)
  assert.match(authEffect, /await restoreVerifiedAuthUser\(data\.session,/)
  assert.match(appSource, /restoreVerifiedAuthUser\(data\.session, \{\s*online: navigator\.onLine,\s*getVerifiedUser: getVerifiedAuthUser/)
  assert.doesNotMatch(authEffect, /SIGNED_OUT[\s\S]{0,100}clearInboxCache/)
  assert.match(logoutHandler, /const \{ error \} = await logout\(\)[\s\S]*if \(error\) \{[\s\S]*return error[\s\S]*clearInboxCache\(authenticatedUserId \?\? dataOwnerUserId\)/)
  assert.match(appSource, /if \(cachedInbox\) \{\s*const activeCustomers = cachedInbox\.customers\.filter/)
})
