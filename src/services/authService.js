import { supabase } from '../lib/supabase.js'

export function getAuthSession() {
  return supabase.auth.getSession()
}

export function getVerifiedAuthUser() {
  return supabase.auth.getUser()
}

export function subscribeToAuthChanges(callback) {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(callback)
  return subscription
}

export function createAccount(email, password) {
  return supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin },
  })
}

export function login(email, password) {
  return supabase.auth.signInWithPassword({ email, password })
}

export function sendPasswordReset(email) {
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  })
}

export function updatePassword(password) {
  return supabase.auth.updateUser({ password })
}

export function logout() {
  return supabase.auth.signOut()
}
