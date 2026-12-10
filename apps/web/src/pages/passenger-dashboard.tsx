import {
  useEffect,
  useState,
} from 'react'

import { Link, useNavigate } from 'react-router'

import {
  Globe,
  ShieldCheck,
  Monitor,
  LogOut,
  UserRound,
} from 'lucide-react'

import {
  getProfile,
  getSessions,
  logout,
  logoutAll,
  revokeSession,
  errorMessage,
  ApiError,
  type Passenger,
  type DeviceSession,
} from '@/lib/auth'

import './authentication.css'

export default function PassengerDashboard() {
  const navigate = useNavigate()

  const [user, setUser] = useState<Passenger | null>(null)
  const [sessions, setSessions] = useState<DeviceSession[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    const onLogout = () => {
      navigate('/login', { replace: true })
    }

    window.addEventListener('orvia:logout', onLogout)

    async function load() {
      try {
        const profile = await getProfile()
        const devices = await getSessions()

        if (!active) return

        setUser(profile.user)
        setSessions(devices.sessions)
      } catch (failure) {
        if (!active) return

        if (
          failure instanceof ApiError &&
          failure.status === 401
        ) {
          navigate('/login', { replace: true })
        } else {
          setError(errorMessage(failure))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => {
      active = false
      window.removeEventListener('orvia:logout', onLogout)
    }
  }, [navigate])

  async function runAction(
    action: () => Promise<void>,
  ) {
    if (busy) return

    setBusy(true)
    setError('')

    try {
      await action()
    } catch (failure) {
      if (
        failure instanceof ApiError &&
        failure.status === 401
      ) {
        navigate('/login', { replace: true })
      } else {
        setError(errorMessage(failure))
      }
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="container-shell orvia-dashboard">
        <p role="status">Loading secure passenger account...</p>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="container-shell orvia-dashboard">
        <h1>Account unavailable</h1>
        <p role="alert">{error}</p>
        <Link className="button button-secondary" to="/login">
          Sign in
        </Link>
      </div>
    )
  }

  return (
    <section className="container-shell orvia-dashboard">
      <div className="orvia-dashboard-heading">
        <div>
          <p className="eyebrow">PASSENGER COMMAND CENTER</p>
          <h1>Welcome, {user.firstName}.</h1>
          <p>Manage your ORVIA account and secure sessions.</p>
        </div>

        <button
          className="button button-secondary"
          disabled={busy}
          onClick={() => void runAction(logout)}
        >
          <LogOut aria-hidden="true" /> Sign out
        </button>
      </div>

      {error && (
        <p role="alert" className="orvia-auth-error">{error}</p>
      )}

      <div className="orvia-dashboard-grid">
        <article className="orvia-dashboard-card">
          <UserRound aria-hidden="true" />
          <p className="eyebrow">PASSENGER PROFILE</p>
          <h2>{user.firstName} {user.lastName}</h2>
          <p>{user.email}</p>
          <p>{user.role.replaceAll('_', ' ')}</p>
        </article>

        <article className="orvia-dashboard-card">
          <ShieldCheck aria-hidden="true" />
          <p className="eyebrow">ACCOUNT SECURITY</p>
          <h2>Verified</h2>
          <p>Email verified. Your account is active.</p>
        </article>

        <article className="orvia-dashboard-card">
          <Globe aria-hidden="true" />
          <p className="eyebrow">EXPLORE ORVIA</p>
          <h2>Discover destinations</h2>
          <p>Explore our conceptual interplanetary experiences.</p>
          <Link className="orvia-auth-link" to="/#destinations">
            Explore destinations
          </Link>
        </article>
      </div>

      <section className="orvia-dashboard-card">
        <div className="orvia-dashboard-heading">
          <div>
            <h2>Active sessions</h2>
            <p>Manage devices signed into your account.</p>
          </div>

          <button
            className="button button-secondary"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Sign out of all devices?')) {
                void runAction(logoutAll)
              }
            }}
          >
            Sign out all devices
          </button>
        </div>

        <div className="orvia-session-list">
          {sessions.length === 0 && (
            <p>No active sessions found.</p>
          )}

          {sessions.map(session => (
            <div className="orvia-session" key={session.id}>
              <Monitor aria-hidden="true" />

              <div>
                <strong>
                  {session.current ? 'Current device' : 'Other device'}
                </strong>
                <p>{session.userAgent || 'Unknown browser'}</p>
                <p>
                  Expires: {new Date(session.expiresAt).toLocaleString()}
                </p>
              </div>

              <button
                className="button button-secondary"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm('Revoke this session?')) return

                  void runAction(async () => {
                    await revokeSession(
                      session.id,
                      session.current,
                    )

                    if (!session.current) {
                      const result = await getSessions()
                      setSessions(result.sessions)
                    }
                  })
                }}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      </section>

      <p className="orvia-dashboard-disclaimer">
        ORVIA is a fictional space travel simulation.
        No actual reservations or real payments are offered.
      </p>
    </section>
  )
}