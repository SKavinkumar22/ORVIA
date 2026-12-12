import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react'

import {
  login,
  publicRequest,
  errorMessage,
} from '@/lib/auth'

import './authentication.css'

type Mode =
  | 'login'
  | 'signup'
  | 'verify'
  | 'resend'
  | 'forgot'
  | 'reset'
  | 'missing'

const content: Record<
  Mode,
  { title: string; description: string; action: string }
> = {
  login: {
    title: 'Welcome back',
    description: 'Access your ORVIA passenger account.',
    action: 'Sign in',
  },
  signup: {
    title: 'Begin your journey',
    description: 'Create your personal passenger account.',
    action: 'Create account',
  },
  verify: {
    title: 'Verify your email',
    description: 'Confirm your email to activate your account.',
    action: 'Verify email',
  },
  resend: {
    title: 'Resend verification',
    description: 'Request a new account verification link.',
    action: 'Send verification email',
  },
  forgot: {
    title: 'Forgot your password?',
    description: 'Request a secure password reset link.',
    action: 'Send reset link',
  },
  reset: {
    title: 'Create a new password',
    description: 'Secure your passenger account.',
    action: 'Reset password',
  },
  missing: {
    title: 'Page unavailable',
    description: 'Return to ORVIA to continue exploring.',
    action: 'Return home',
  },
}

export default function AccountPreview(
  { mode }: { mode: Mode },
) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const [token] = useState(() =>
    new URLSearchParams(
      window.location.hash.slice(1),
    ).get('token') || '',
  )

  const passwordRequired =
    mode === 'login' ||
    mode === 'signup' ||
    mode === 'reset'

  const confirmationRequired =
    mode === 'signup' || mode === 'reset'

  const emailRequired =
    mode !== 'verify' &&
    mode !== 'reset' &&
    mode !== 'missing'

  async function submit(event: FormEvent) {
    event.preventDefault()

    if (busy) return

    setError('')
    setSuccess('')

    if (
      confirmationRequired &&
      password !== confirmation
    ) {
      setError('Passwords do not match.')
      return
    }

    if (mode === 'signup' && !consent) {
      setError('Please accept the terms and privacy policy.')
      return
    }

    setBusy(true)

    try {
      if (mode === 'login') {
        await login(email.trim(), password)
        const destination = searchParams.get('destination')
        navigate(destination && /^[a-z0-9-]{1,80}$/.test(destination)
          ? `/dashboard?panel=destinations&destination=${encodeURIComponent(destination)}` : '/dashboard', { replace: true })
        return
      }

      if (mode === 'signup') {
        await publicRequest('/register', {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
        })

        setSuccess(
          'If your email is eligible, you will receive a verification link. Already registered? Sign in or reset your password.',
        )
      }

      if (mode === 'verify') {
        await publicRequest('/verify-email', { token })
        setSuccess('Email verified. You can now sign in.')
        navigate('/verify-email', { replace: true })
      }

      if (mode === 'resend') {
        await publicRequest('/resend-verification', {
          email: email.trim(),
        })

        setSuccess(
          'If your account is eligible, a verification email will be sent.',
        )
      }

      if (mode === 'forgot') {
        await publicRequest('/forgot-password', {
          email: email.trim(),
        })

        setSuccess(
          'If your account is eligible, a password reset email will be sent.',
        )
      }

      if (mode === 'reset') {
        await publicRequest('/reset-password', {
          token,
          password,
        })

        setSuccess(
          'Password changed successfully. Please sign in again.',
        )

        navigate('/reset-password', { replace: true })
      }

      setPassword('')
      setConfirmation('')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const page = content[mode]

  return (
    <section
      className="orvia-auth-shell container-shell"
      style={{ '--orvia-auth-artwork': import.meta.env.ORVIA_AUTH_ARTWORK } as CSSProperties}
    >
      <div className="orvia-auth-visual">
        <div className="orvia-auth-editorial">
          <p className="orvia-auth-kicker">
            ORVIA / THE ART OF EXPLORATION
          </p>

          <h2>
            Beyond the
            <span> extraordinary.</span>
          </h2>

          <p className="orvia-auth-editorial-description">
            Your next chapter begins beyond Earth.
            Discover a new dimension of travel.
          </p>

          <div className="orvia-auth-editorial-divider" />

          <div className="orvia-auth-security">
            <ShieldCheck aria-hidden="true" />
            Secure passenger access
          </div>
        </div>
      </div>

      <div className="orvia-auth-panel">
        <Link to="/" className="orvia-auth-back">
          <ArrowLeft aria-hidden="true" /> Back to ORVIA
        </Link>

        <p className="eyebrow">PASSENGER ACCESS</p>
        <h1>{page.title}</h1>
        <p className="orvia-auth-description">
          {page.description}
        </p>

        {mode === 'missing' ? (
          <Link className="button button-primary" to="/">
            Return home
          </Link>
        ) : (
          <form onSubmit={submit} className="orvia-auth-form">

            {mode === 'signup' && (
              <div className="orvia-auth-name-grid">
                <label className="input-field">
                  First name
                  <input
                    value={firstName}
                    onChange={e => setFirstName(e.target.value)}
                    autoComplete="given-name"
                    maxLength={100}
                    required
                  />
                </label>

                <label className="input-field">
                  Last name
                  <input
                    value={lastName}
                    onChange={e => setLastName(e.target.value)}
                    autoComplete="family-name"
                    maxLength={100}
                    required
                  />
                </label>
              </div>
            )}

            {emailRequired && (
              <label className="input-field">
                Email address
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  maxLength={255}
                  required
                />
              </label>
            )}

            {mode === 'signup' && (
              <label className="input-field">
                Mobile number (optional)
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  autoComplete="tel"
                  placeholder="+919876543210"
                  pattern="[+][1-9][0-9]{7,14}"
                />
              </label>
            )}

            {passwordRequired && (
              <div className="input-field">
                <label htmlFor="account-password">
                  {mode === 'reset' ? 'New password' : 'Password'}
                </label>

                <div className="orvia-password-field">
                  <input
                    id="account-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    autoComplete={
                      mode === 'login'
                        ? 'current-password'
                        : 'new-password'
                    }
                    minLength={mode === 'login' ? 1 : 15}
                    maxLength={128}
                    required
                  />

                  <button
                    type="button"
                    aria-label={
                      showPassword
                        ? 'Hide password'
                        : 'Show password'
                    }
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </button>
                </div>

                {confirmationRequired && (
                  <p>Use at least 15 characters.</p>
                )}
              </div>
            )}

            {confirmationRequired && (
              <label className="input-field">
                Confirm password
                <input
                  type="password"
                  value={confirmation}
                  onChange={e => setConfirmation(e.target.value)}
                  autoComplete="new-password"
                  minLength={15}
                  maxLength={128}
                  required
                />
              </label>
            )}

            {mode === 'login' && (
              <Link className="orvia-auth-link" to="/forgot-password">
                Forgot password?
              </Link>
            )}

            {mode === 'signup' && (
              <label className="orvia-auth-consent">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={e => setConsent(e.target.checked)}
                  required
                />
                <span>
                  I accept the <Link to="/terms">Terms</Link> and{' '}
                  <Link to="/privacy">Privacy Policy</Link>.
                </span>
              </label>
            )}

            {(mode === 'verify' || mode === 'reset') &&
              !token && !success && (
                <p role="alert" className="orvia-auth-error">
                  A valid email link is required. Please request a new one.
                </p>
              )}

            {error && (
              <p role="alert" className="orvia-auth-error">
                {error}
              </p>
            )}

            {success && (
              <div role="status" className="orvia-auth-success">
                {success}
              </div>
            )}

            <button
              type="submit"
              className="button button-primary orvia-auth-submit"
              disabled={
                busy ||
                Boolean(success) ||
                (
                  (mode === 'verify' || mode === 'reset') &&
                  !token
                )
              }
            >
              {busy ? 'Processing...' : page.action}
              <ArrowRight aria-hidden="true" />
            </button>
          </form>
        )}

        <div className="orvia-auth-links">
          {mode === 'login' ? (
            <>
              <span>
                New to ORVIA? <Link to="/signup">Create account</Link>
              </span>
              <Link to="/resend-verification">
                Resend verification email
              </Link>
            </>
          ) : mode !== 'missing' && (
            <>
              <Link to="/login">Back to sign in</Link>
              {mode === 'verify' && (
                <Link to="/resend-verification">
                  Request a new verification link
                </Link>
              )}
              {mode === 'reset' && (
                <Link to="/forgot-password">
                  Request a new reset link
                </Link>
              )}
            </>
          )}
        </div>

        <div className="orvia-auth-footer">
          <LockKeyhole aria-hidden="true" />
          Fictional space travel simulation
        </div>
      </div>
    </section>
  )
}
