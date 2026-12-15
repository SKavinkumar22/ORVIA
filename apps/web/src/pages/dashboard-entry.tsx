import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { LogOut, ShieldCheck, UserRound } from 'lucide-react'
import {
  ApiError,
  getProfile,
  logout,
  errorMessage,
  type Passenger,
} from '@/lib/auth'
import { DepartureOperations } from '@/components/departure-operations'
import PassengerDashboard from './passenger-dashboard'
import './staff-dashboard.css'

export default function DashboardEntry() {
  const navigate = useNavigate()
  const [user, setUser] = useState<Passenger>()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    const signedOut = () => {
      navigate('/login', { replace: true })
    }

    window.addEventListener('orvia:logout', signedOut)

    async function load() {
      try {
        const response = await getProfile()

        if (active) {
          setUser(response.user)
        }
      } catch (failure) {
        if (!active) return

        if (
          failure instanceof ApiError &&
          failure.status === 401
        ) {
          const destination =
            new URLSearchParams(window.location.search)
              .get('destination')

          const login = destination &&
            /^[a-z0-9-]{1,80}$/.test(destination)
              ? `/login?destination=${encodeURIComponent(destination)}`
              : '/login'

          navigate(login, { replace: true })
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
      window.removeEventListener(
        'orvia:logout',
        signedOut,
      )
    }
  }, [navigate])

  async function signOut() {
    if (busy) return

    setBusy(true)
    setError('')

    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <section className="osd-state">
        <p role="status">Loading secure ORVIA workspace...</p>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="osd-state">
        <h1>Account unavailable</h1>
        <p role="alert">
          {error || 'Unable to verify the current account.'}
        </p>
        <button
          disabled={busy}
          onClick={() => void signOut()}
        >
          Sign out
        </button>
        <Link to="/">Return home</Link>
      </section>
    )
  }

  if (user.role === 'CUSTOMER') {
    return <PassengerDashboard />
  }

  const authorizedStaff =
    user.role === 'ADMIN' ||
    user.role === 'MISSION_MANAGER'

  const departureEnabled =
    import.meta.env.VITE_DEPARTURE_ENABLED === 'true'

  return (
    <div className="osd-workspace">
      <header className="osd-header">
        <div>
          <span className="wordmark">ORVIA<span>.</span></span>
          <p>Operations command center</p>
        </div>

        <div className="osd-header-actions">
          <span className="osd-role">
            <ShieldCheck aria-hidden="true" />
            {user.role.replaceAll('_', ' ')}
          </span>

          <button
            type="button"
            disabled={busy}
            onClick={() => void signOut()}
          >
            <LogOut aria-hidden="true" />
            Sign out
          </button>
        </div>
      </header>

      <div className="osd-layout">
        <aside className="osd-sidebar">
          <p className="osd-eyebrow">STAFF WORKSPACE</p>

          <div className="osd-account">
            <UserRound aria-hidden="true" />
            <strong>
              {user.firstName} {user.lastName}
            </strong>
            <small>{user.email}</small>
          </div>

          {authorizedStaff && departureEnabled && (
            <nav aria-label="Staff navigation">
              <Link
                to="/dashboard?panel=departure-operations"
                aria-current="page"
              >
                <ShieldCheck aria-hidden="true" />
                Departure operations
              </Link>
            </nav>
          )}

          <small>Authorized simulation personnel only.</small>
        </aside>

        <main className="osd-content">
          {error && <p role="alert">{error}</p>}

          {authorizedStaff && departureEnabled ? (
            <DepartureOperations
              key={user.id}
              role={user.role}
            />
          ) : (
            <section className="osd-state">
              <h1>No operational workspace available</h1>
              <p>
                Your account is authenticated, but no
                enabled operations module is available
                for your assigned role.
              </p>
            </section>
          )}

          <footer className="osd-footer">
            ORVIA is a fictional space travel simulation.
            All operational actions remain subject to
            server-side authorization and audit controls.
          </footer>
        </main>
      </div>
    </div>
  )
}