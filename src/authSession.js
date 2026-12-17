export async function restoreVerifiedAuthUser(
  session,
  { online, getVerifiedUser, now = Date.now() } = {},
) {
  if (!session) return null
  const isOnline = online ?? (
    typeof navigator === 'undefined' || navigator.onLine
  )

  if (!isOnline) {
    if (!Number.isFinite(session.expires_at) || session.expires_at <= now / 1000) {
      throw new Error('Cannot verify an expired account session while offline.')
    }
    return session.user
  }

  if (typeof getVerifiedUser !== 'function') {
    throw new Error('An online account verification function is required.')
  }
  const { data, error } = await getVerifiedUser()
  if (error) throw error
  if (data.user?.id !== session.user.id) {
    throw new Error('The authenticated account changed during session restoration.')
  }
  return data.user
}
