import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  ApiError,
  getProfile,
  logout,
  errorMessage,
  type Passenger,
} from '@/lib/auth'
import AdminWorkspace from './admin-workspace'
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

  return (
    <AdminWorkspace
      user={user}
      busy={busy}
      error={error}
      onSignOut={() => void signOut()}
    />
  )
}
