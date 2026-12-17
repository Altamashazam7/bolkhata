import { useState } from 'react'
import {
  createAccount,
  login,
  sendPasswordReset,
  updatePassword,
} from '../services/authService.js'
import { saveShopProfile } from '../services/shopProfileService.js'
import {
  INVALID_INDIAN_MOBILE_MESSAGE,
  isValidIndianMobile,
  isValidPasswordLength,
  isValidUpiId,
  MIN_PASSWORD_LENGTH,
  normalizeIndianMobile,
} from '../validation.js'

function BrandMark() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </svg>
    </div>
  )
}

export function LoadingScreen({ message = 'Loading your khata…' }) {
  return (
    <main className="account-page">
      <section className="account-card account-loading" role="status" aria-live="polite">
        <div className="account-loading-brand">
          <BrandMark />
          <span>bol<span>khata</span></span>
        </div>
        <div className="account-loading-status">
          <span className="account-loading-spinner" aria-hidden="true" />
          <div className="account-loading-copy">
            <strong>{message}</strong>
            <p>Your shop information stays private while we get things ready.</p>
          </div>
        </div>
      </section>
    </main>
  )
}

export function AccountErrorScreen({ title, message, onRetry, onLogout }) {
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    const error = await onLogout()
    if (error) setLogoutError('Could not log out. Please try again.')
  }

  return (
    <main className="account-page">
      <section className="account-card">
        <div className="account-brand"><BrandMark /><span>bol<span>khata</span></span></div>
        <h1>{title}</h1>
        <p className="customer-dialog-error" role="alert">{message}</p>
        {logoutError && <p className="customer-dialog-error" role="alert">{logoutError}</p>}
        <div className="account-error-actions">
          {onRetry && (
            <button type="button" className="customer-primary" onClick={onRetry}>Try again</button>
          )}
          {onLogout && (
            <button type="button" className="customer-secondary" onClick={() => void handleLogout()}>
              Logout
            </button>
          )}
        </div>
      </section>
    </main>
  )
}

export function AuthScreen({ initialMode = 'login', onRecoveryComplete }) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (
      (mode === 'signup' || mode === 'recovery') &&
      !isValidPasswordLength(password)
    ) {
      setError(`Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }

    setBusy(true)

    try {
      if (mode === 'signup') {
        const { data, error: authError } = await createAccount(email.trim(), password)
        if (authError) throw authError
        if (!data.session) {
          setNotice('Account created. Check your email to confirm your address, then log in.')
        }
      } else if (mode === 'login') {
        const { error: authError } = await login(email.trim(), password)
        if (authError) throw authError
      } else if (mode === 'forgot') {
        const { error: authError } = await sendPasswordReset(email.trim())
        if (authError) throw authError
        setNotice('If an account exists for this email, a password reset link is on its way.')
      } else {
        const { error: authError } = await updatePassword(password)
        if (authError) throw authError
        setNotice('Password updated.')
        onRecoveryComplete?.()
      }
    } catch (authError) {
      console.error('Authentication request failed:', authError)
      setError(authError.message || 'Could not complete that request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const heading = {
    login: 'Welcome back',
    signup: 'Create your account',
    forgot: 'Reset your password',
    recovery: 'Choose a new password',
  }[mode]

  return (
    <main className="account-page">
      <section className="account-card">
        <div className="account-brand"><BrandMark /><span>bol<span>khata</span></span></div>
        <p className="account-eyebrow">YOUR PERSONAL KHATA</p>
        <h1>{heading}</h1>
        <p className="account-copy">
          {mode === 'signup' && 'Create a secure account for your shop ledger.'}
          {mode === 'login' && 'Sign in to continue to your shop ledger.'}
          {mode === 'forgot' && 'We’ll email you a secure link to reset your password.'}
          {mode === 'recovery' && 'Enter a new password for your BolKhata account.'}
        </p>
        <form className="account-form" onSubmit={submit}>
          {mode !== 'recovery' && (
            <label className="customer-field">
              <span>Email</span>
              <input
                autoComplete="email"
                autoFocus
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </label>
          )}
          {(mode === 'login' || mode === 'signup' || mode === 'recovery') && (
            <label className="customer-field">
              <span>{mode === 'recovery' ? 'New password' : 'Password'}</span>
              <input
                autoComplete={mode === 'recovery' ? 'new-password' : mode === 'signup' ? 'new-password' : 'current-password'}
                autoFocus={mode === 'recovery'}
                minLength={MIN_PASSWORD_LENGTH}
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              />
            </label>
          )}
          {error && <p className="customer-dialog-error" role="alert">{error}</p>}
          {notice && <p className="account-notice" role="status">{notice}</p>}
          <button className="customer-primary account-submit" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Login' :
              mode === 'signup' ? 'Create Account' :
                mode === 'forgot' ? 'Send reset link' : 'Update password'}
          </button>
        </form>
        <div className="account-links">
          {mode === 'login' && (
            <>
              <button type="button" onClick={() => setMode('forgot')}>Forgot password?</button>
              <p>New to BolKhata? <button type="button" onClick={() => setMode('signup')}>Create Account</button></p>
            </>
          )}
          {mode === 'signup' && (
            <p>Already have an account? <button type="button" onClick={() => setMode('login')}>Login</button></p>
          )}
          {mode === 'forgot' && (
            <p><button type="button" onClick={() => setMode('login')}>Back to Login</button></p>
          )}
        </div>
      </section>
    </main>
  )
}

export function ShopProfileScreen({ user, onSaved, onLogout }) {
  const [shopName, setShopName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [phone, setPhone] = useState('')
  const [upiId, setUpiId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleLogout() {
    const logoutError = await onLogout()
    if (logoutError) setError('Could not log out. Please try again.')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    const trimmedUpiId = upiId.trim()
    if (!isValidUpiId(trimmedUpiId)) {
      setError('Enter a valid UPI ID, such as name@bank.')
      return
    }
    if (phone.trim() && !isValidIndianMobile(phone)) {
      setError(INVALID_INDIAN_MOBILE_MESSAGE)
      return
    }

    setBusy(true)
    try {
      const profile = await saveShopProfile(user.id, {
        shop_name: shopName.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim() ? normalizeIndianMobile(phone) : null,
        upi_id: trimmedUpiId || null,
      })
      onSaved(profile)
    } catch (saveError) {
      console.error('Failed to save shop profile:', saveError)
      setError(saveError.message || 'Could not save your shop details. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="account-page">
      <section className="account-card">
        <div className="account-brand"><BrandMark /><span>bol<span>khata</span></span></div>
        <p className="account-eyebrow">STORE SETUP</p>
        <h1>Tell us about your shop</h1>
        <p className="account-copy">Add your shop details to finish setting up your account.</p>
        <form className="account-form" onSubmit={submit}>
          <label className="customer-field">
            <span>Shop name</span>
            <input autoFocus required maxLength={120} value={shopName}
              onChange={(event) => setShopName(event.target.value)} />
          </label>
          <label className="customer-field">
            <span>Owner name</span>
            <input required maxLength={120} value={ownerName}
              onChange={(event) => setOwnerName(event.target.value)} />
          </label>
          <label className="customer-field">
            <span>Phone <span className="customer-optional">(optional)</span></span>
            <input autoComplete="tel" type="tel" maxLength={32} value={phone}
              onChange={(event) => setPhone(event.target.value)} />
          </label>
          <label className="customer-field">
            <span>UPI ID <span className="customer-optional">(optional)</span></span>
            <input autoComplete="off" maxLength={120} value={upiId}
              onChange={(event) => setUpiId(event.target.value)} />
          </label>
          {error && <p className="customer-dialog-error" role="alert">{error}</p>}
          <button className="customer-primary account-submit" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save shop details'}
          </button>
        </form>
        <div className="account-links">
          <p>Signed in as {user.email}</p>
          <button type="button" onClick={() => void handleLogout()}>Logout</button>
        </div>
      </section>
    </main>
  )
}
