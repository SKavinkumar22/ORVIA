import { PassengerProfileEditor } from '@/components/passenger/passenger-profile-editor'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'

import {
  LayoutDashboard,
  UserRound,
  Globe,
  Rocket,
  ShoppingBag,
  Activity,
  Wallet,
  ShieldCheck,
  Settings,
  Bell,
  LogOut,
  Monitor,
  Menu,
  X,
  ArrowUpRight,
  CheckCircle,
  Clock,
} from 'lucide-react'

import {
  ApiError,
  errorMessage,
  getSessions,
  logout,
  logoutAll,
  revokeSession,
  type DeviceSession,
} from '@/lib/auth'

import {
  getPassengerProfile,
  type ProfileResponse,
} from '@/lib/passenger'

import './authentication.css'
import './passenger-dashboard.css'

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My profile', icon: UserRound },
  { id: 'destinations', label: 'Destinations', icon: Globe },
  { id: 'journeys', label: 'My journeys', icon: Rocket },
  { id: 'commerce', label: 'Space commerce', icon: ShoppingBag },
  { id: 'training', label: 'Training', icon: Activity },
  { id: 'billing', label: 'Billing', icon: Wallet },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'notifications', label: 'Notifications', icon: Bell },
] as const

type Panel = typeof navigation[number]['id']

const fieldLabels: Record<string, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  nationality: 'Nationality',
  country: 'Country',
  city: 'City',
  timezone: 'Timezone',
  language: 'Preferred language',
}

export default function PassengerDashboard() {
  const navigate = useNavigate()

  const [data, setData] = useState<ProfileResponse | null>(null)
  const [sessions, setSessions] = useState<DeviceSession[]>([])
  const [panel, setPanel] = useState<Panel>('overview')
  const [menuOpen, setMenuOpen] = useState(false)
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
        const profile = await getPassengerProfile()
        const devices = await getSessions()

        if (!active) return

        setData(profile)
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

  function selectPanel(next: Panel) {
    setPanel(next)
    setMenuOpen(false)
    setError('')
  }

  async function runAction(action: () => Promise<void>) {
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
      <section className="container-shell orvia-dashboard">
        <p role="status">Loading secure passenger account...</p>
      </section>
    )
  }

  if (!data) {
    return (
      <section className="container-shell orvia-dashboard">
        <h1>Passenger account unavailable</h1>
        <p role="alert">{error}</p>
        <button
          className="button button-secondary"
          disabled={busy}
          onClick={() => void runAction(logout)}
        >
          Sign out
        </button>
        <Link className="orvia-auth-link" to="/">
          Return home
        </Link>
      </section>
    )
  }

  const { profile, completion } = data

  const initials = (
    profile.firstName.charAt(0) +
    profile.lastName.charAt(0)
  ).toUpperCase()

  const activeLabel =
    navigation.find(item => item.id === panel)?.label

  function renderSecurity() {
    return (
      <section className="od-panel">
        <div className="od-section-heading">
          <div>
            <p className="od-eyebrow">ACCOUNT PROTECTION</p>
            <h2>Active sessions</h2>
            <p>Manage devices signed into your account.</p>
          </div>

          <button
            className="od-button"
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

        <div className="od-session-list">
          {sessions.length === 0 && (
            <p>No active sessions found.</p>
          )}

          {sessions.map(session => (
            <div className="od-session" key={session.id}>
              <Monitor aria-hidden="true" />

              <div className="od-session-details">
                <strong>
                  {session.current
                    ? 'Current device'
                    : 'Other device'}
                </strong>
                <p>{session.userAgent || 'Unknown browser'}</p>
                <p>
                  Expires: {new Date(
                    session.expiresAt,
                  ).toLocaleString()}
                </p>
              </div>

              <button
                className="od-button"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm('Revoke this session?')) {
                    return
                  }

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
    )
  }

  function renderCompletion() {
    return (
      <section className="od-panel">
        <div className="od-section-heading">
          <div>
            <p className="od-eyebrow">PASSENGER READINESS</p>
            <h2>Profile completion</h2>
          </div>
          <strong className="od-percentage">
            {completion.percentage}%
          </strong>
        </div>

        <div
          className="od-progress"
          role="progressbar"
          aria-label="Profile completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completion.percentage}
        >
          <div
            style={{
              width: `${completion.percentage}%`,
            }}
          />
        </div>

        <p className="od-muted">
          {completion.completed} of {completion.total}
          {' '}profile fields completed.
        </p>

        {completion.isComplete ? (
          <p className="od-verified">
            <CheckCircle aria-hidden="true" />
            Your passenger profile is complete.
          </p>
        ) : (
          <ul className="od-missing">
            {completion.missing.map(field => (
              <li key={field}>
                <Clock aria-hidden="true" />
                {fieldLabels[field] || field}
              </li>
            ))}
          </ul>
        )}

        {panel !== 'profile' && (
          <button
            className="od-button od-primary"
            onClick={() => selectPanel('profile')}
          >
            View passenger profile
            <ArrowUpRight aria-hidden="true" />
          </button>
        )}
      </section>
    )
  }

  function renderOverview() {
    return (
      <>
        <section className="od-hero">
          <div className="od-hero-copy">
            <p className="od-eyebrow">
              PASSENGER COMMAND CENTER
            </p>

            <h1>Welcome, {profile.firstName}.</h1>

            <p>
              Your personal gateway to interplanetary
              exploration begins here.
            </p>

            <button
              className="od-button od-primary"
              onClick={() => selectPanel('destinations')}
            >
              Explore destinations
              <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
        </section>

        <div className="od-stats">
          <article className="od-stat">
            <UserRound aria-hidden="true" />
            <p>Profile completion</p>
            <strong>{completion.percentage}%</strong>
            <span>Passenger information</span>
          </article>

          <article className="od-stat">
            <ShieldCheck aria-hidden="true" />
            <p>Account security</p>
            <strong>Verified</strong>
            <span>Active passenger account</span>
          </article>

          <article className="od-stat">
            <Rocket aria-hidden="true" />
            <p>Upcoming journeys</p>
            <strong>Coming soon</strong>
            <span>Mission module in development</span>
          </article>

          <article className="od-stat">
            <Activity aria-hidden="true" />
            <p>Training readiness</p>
            <strong>Coming soon</strong>
            <span>Training module in development</span>
          </article>
        </div>

        {renderCompletion()}
        {renderSecurity()}
      </>
    )
  }

  function renderProfile() {
    if (!data) return null

    return (
      <>
        <PassengerProfileEditor
          data={data}
          onSaved={setData}
          onUnauthorized={() => navigate(
            '/login',
            { replace: true },
          )}
        />

        {renderCompletion()}
      </>
    )
  }

  function renderPanel() {
    if (panel === 'overview') return renderOverview()
    if (panel === 'profile') return renderProfile()

    if (panel === 'settings') {
      if (!data) return null

      return (
        <>
          <PassengerProfileEditor
            key="preferences"
            data={data}
            preferencesOnly
            onSaved={setData}
            onUnauthorized={() => navigate(
              '/login',
              { replace: true },
            )}
          />

          <section className="od-panel">
            <p className="od-eyebrow">ACCOUNT MANAGEMENT</p>
            <h2>Account security</h2>
            <p className="od-muted">
              Manage your active sessions and account
              protection settings.
            </p>

            <button
              className="od-button"
              onClick={() => selectPanel('security')}
            >
              <ShieldCheck aria-hidden="true" />
              Open security center
            </button>
          </section>
        </>
      )
    }

    if (panel === 'notifications') {
      return (
        <section className="od-panel od-coming-soon">
          <Bell className="od-panel-icon" aria-hidden="true" />

          <p className="od-eyebrow">
            PASSENGER COMMUNICATIONS
          </p>

          <h1>Notifications</h1>

          <h2>No notifications to display</h2>

          <p className="od-muted">
            The notification delivery module is not yet
            connected. Future mission and account updates
            will appear here when it becomes available.
          </p>

          <button
            className="od-button"
            onClick={() => selectPanel('overview')}
          >
            Return to overview
          </button>
        </section>
      )
    }

    if (panel === 'security') {
      return (
        <>
          <section className="od-panel">
            <h1>Security center</h1>

            <p className="od-muted">
              Protect your account and manage signed-in devices.
            </p>

            <Link
              className="od-button"
              to="/forgot-password"
            >
              Reset password by email
              <ArrowUpRight aria-hidden="true" />
            </Link>
            <p className="od-verified">
              <ShieldCheck aria-hidden="true" />
              Your email address is verified.
            </p>
          </section>

          {renderSecurity()}
        </>
      )
    }

    if (panel === 'destinations') {
      return (
        <section className="od-panel">
          <Globe className="od-panel-icon" aria-hidden="true" />
          <h1>Explore destinations</h1>
          <p className="od-muted">
            Discover ORVIA's conceptual space travel
            destinations.
          </p>

          <Link
            className="od-button od-primary"
            to="/#destinations"
          >
            View destinations
            <ArrowUpRight aria-hidden="true" />
          </Link>

          <p className="od-muted">
            Interactive destination explorer is planned
            for Phase 4.
          </p>
        </section>
      )
    }

    return (
      <section className="od-panel od-coming-soon">
        <Clock className="od-panel-icon" aria-hidden="true" />
        <p className="od-eyebrow">IN DEVELOPMENT</p>
        <h1>{activeLabel}</h1>
        <p>
          This module will be available in a future
          ORVIA development phase.
        </p>

        <button
          className="od-button"
          onClick={() => selectPanel('overview')}
        >
          Return to overview
        </button>
      </section>
    )
  }

  return (
    <section
      className="od-workspace"
      style={{ '--orvia-dashboard-artwork': import.meta.env.ORVIA_DASHBOARD_ARTWORK } as CSSProperties}
    >
      <header className="od-topbar">
        <div className="od-topbar-brand">
          <button
            className="od-icon-button od-menu-toggle"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="orvia-passenger-navigation"
            onClick={() => setMenuOpen(value => !value)}
          >
            {menuOpen
              ? <X aria-hidden="true" />
              : <Menu aria-hidden="true" />}
          </button>

          <span className="wordmark" aria-label="ORVIA">ORVIA<span>.</span></span>
        </div>

        <div className="od-topbar-actions">
          <button
            className="od-icon-button"
            aria-label="Notifications"
            onClick={() => selectPanel('notifications')}
          >
            <Bell aria-hidden="true" />
          </button>

          <button
            className="od-avatar"
            aria-label={`${initials} — My profile`}
            onClick={() => selectPanel('profile')}
          >
            {initials}
          </button>

          <button
            className="od-button"
            disabled={busy}
            onClick={() => void runAction(logout)}
          >
            <LogOut aria-hidden="true" />
            Sign out
          </button>
        </div>
      </header>

      <div className="od-layout">
        <aside
          className={`od-sidebar ${menuOpen ? 'is-open' : ''}`}
          id="orvia-passenger-navigation"
        >
          <p className="od-eyebrow">PASSENGER WORKSPACE</p>

          <nav aria-label="Passenger dashboard">
            {navigation.map(item => {
              const Icon = item.icon

              return (
                <button
                  key={item.id}
                  className={
                    `od-nav-button ${panel === item.id
                      ? 'is-active'
                      : ''}`
                  }
                  aria-current={
                    panel === item.id ? 'page' : undefined
                  }
                  onClick={() => selectPanel(item.id)}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          <div className="od-sidebar-footer">
            <p>ORVIA Passenger</p>
            <span>Simulation platform</span>
          </div>
        </aside>

        <main className="od-content" id="main-content">
          <div className="od-breadcrumb">
            Passenger workspace / {activeLabel}
          </div>

          {error && (
            <p role="alert" className="orvia-auth-error">
              {error}
            </p>
          )}

          {renderPanel()}

          <p className="od-disclaimer">
            ORVIA is a fictional space travel simulation.
            No actual reservations, medical certifications,
            or real payments are offered.
          </p>
        </main>
      </div>
    </section>
  )
}
