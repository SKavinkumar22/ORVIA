import { OverviewReadiness } from '@/components/overview-readiness'
import { DepartureOperations } from '@/components/departure-operations'
import { Departure } from '@/components/departure'
import { Billing } from '@/components/billing'
import { SpaceStore } from '@/components/space-store'
import { Training } from '@/components/training'
import { PassengerProfileEditor } from '@/components/passenger/passenger-profile-editor'
import { ConciergePanel, NotificationCenter } from '@/components/passenger/communications'
import DestinationExplorer from '@/components/destinations/destination-explorer'
import SpacecraftCatalog from '@/components/destinations/spacecraft-catalog'
import { MyJourneys, UpcomingReservationCount } from '@/components/reservations/reservation-experience'
import { reservationsEnabled } from '@/components/reservations/reservation-data'
import ReservationWorkspace from '@/components/reservations/reservation-workspace'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import {
  CalendarX,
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
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ArrowUpRight,
  CheckCircle,
  Clock,
  MessageCircle,
} from 'lucide-react'

import {
  ApiError,
  errorMessage,
  getSessions,
  protectedRequest,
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
import '@/components/passenger/passenger-design.css'

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My profile', icon: UserRound },
  { id: 'destinations', label: 'Destinations', icon: Globe },
  { id: 'fleet', label: 'Spacecraft fleet', icon: Rocket },
  { id: 'journeys', label: 'My journeys', icon: Rocket },
  { id: 'cancellation', label: 'Cancellation', icon: CalendarX },
  { id: 'commerce', label: 'Space commerce', icon: ShoppingBag },
  { id: 'training', label: 'Training', icon: Activity },
  { id: 'billing', label: 'Billing', icon: Wallet },
  { id: 'departure', label: 'Departure & hospitality', icon: Rocket },
  { id: 'departure-operations', label: 'Departure operations', icon: ShieldCheck },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'concierge', label: 'Passenger concierge', icon: MessageCircle },
] as const

type Panel = typeof navigation[number]['id']
const navigationGroups: { label: string; items: Panel[] }[] = [
  { label: 'Explore', items: ['overview', 'destinations', 'fleet', 'journeys', 'cancellation'] },
  { label: 'Services', items: ['commerce', 'training', 'billing', 'departure', 'departure-operations'] },
  { label: 'Account', items: ['profile', 'security', 'settings', 'notifications', 'concierge'] },
]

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
  const [unreadCount, setUnreadCount] = useState(0)
  const [searchParams, setSearchParams] = useSearchParams()
  const panel = navigation.find(item => item.id === searchParams.get('panel'))?.id ?? 'overview'
  const [menuOpen, setMenuOpen] = useState(false)
  const [compactSidebar, setCompactSidebar] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const content = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!loading) content.current?.focus({ preventScroll: true })
  }, [loading, panel])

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
          const destinationLink = new URLSearchParams(window.location.search).get('destination')
          const login = destinationLink && /^[a-z0-9-]{1,80}$/.test(destinationLink)
            ? `/login?destination=${encodeURIComponent(destinationLink)}` : '/login'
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
      window.removeEventListener('orvia:logout', onLogout)
    }
  }, [navigate])

  useEffect(() => {
    if (loading) return
    let active = true
    protectedRequest<{ count: number }>('/api/notifications/unread-count').then(result => {
      if (active) setUnreadCount(result.count)
    }).catch(() => undefined)
    return () => { active = false }
  }, [loading, panel])

  function selectPanel(next: Panel) {
    if (next !== panel || searchParams.has('ticket')) {
      const params = new URLSearchParams(searchParams)
      params.delete('pay')
      params.delete('ticket')
      params.delete('traveler')
      if (panel === 'cancellation' && next !== panel) params.delete('section')
      params.delete('reference')
      if (panel === 'commerce') {
        params.delete('shop')
        params.delete('product')
        params.delete('order')
      }
      params.set('panel', next)
      setSearchParams(params)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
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

  if (reservationsEnabled && (searchParams.get('panel') === 'reservation' ||
    (panel === 'destinations' && searchParams.get('stage') === 'reservation'))) {
    return <ReservationWorkspace profile={profile} />
  }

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
            {reservationsEnabled && <Link to="/dashboard?panel=cancellation">Manage cancellation</Link>}
            {reservationsEnabled ? <UpcomingReservationCount /> : <><strong>Coming soon</strong>
              <span>Mission module in development</span></>}
          </article>

          <article className="od-stat">
            <Activity aria-hidden="true" />
            <p>Mission readiness</p>
            {data?.profile.role === 'CUSTOMER' ? (
              <OverviewReadiness />
            ) : (
              <span>Available in passenger accounts.</span>
            )}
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
      return <NotificationCenter changed={setUnreadCount} />
    }
    if (panel === 'concierge') return <ConciergePanel />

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
      return <DestinationExplorer />
    }

    if (panel === 'billing' && import.meta.env.VITE_SANDBOX_PAYMENTS === 'true') return <Billing key={profile.id} />
    if (panel === 'departure-operations' && import.meta.env.VITE_DEPARTURE_ENABLED === 'true') {
      return <DepartureOperations key={profile.id} role={profile.role} />
    }

    if (panel === 'departure' && import.meta.env.VITE_DEPARTURE_ENABLED === 'true' && profile.role === 'CUSTOMER') {
      return <Departure key={profile.id} />
    }
    if (panel === 'commerce') return <SpaceStore key={profile.id} />
    if (panel === 'training' && reservationsEnabled) return <Training key={profile.id} />
    if (panel === 'fleet') return <SpacecraftCatalog />
    if ((panel === 'journeys' || panel === 'cancellation') && reservationsEnabled) return <MyJourneys key={panel} passengerId={profile.id}
      passengerName={profile.firstName + ' ' + profile.lastName} />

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
    <div
      className={`od-workspace${compactSidebar ? ' od-compact' : ''}`}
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

          <button type="button" className="od-icon-button od-desktop-toggle"
            aria-label={compactSidebar ? 'Expand sidebar' : 'Collapse sidebar'}
            title={compactSidebar ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!compactSidebar} aria-controls="orvia-passenger-navigation"
            onClick={() => setCompactSidebar(value => !value)}>
            {compactSidebar ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
          </button>
          <span className="wordmark" aria-label="ORVIA">ORVIA<span>.</span></span>
        </div>

        <div className="od-topbar-actions">
          <button
            className="od-icon-button"
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
            title={unreadCount ? `${unreadCount} unread notifications` : 'Notifications'}
            onClick={() => selectPanel('notifications')}
          >
            <Bell aria-hidden="true" />
            {unreadCount > 0 && <span className="od-notification-count" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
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
            <span className="od-signout-label">Sign out</span>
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
            {navigationGroups.map(group => (
              <div key={group.label} className="od-nav-group" role="group" aria-label={group.label}>
                <p className="od-nav-group-label" aria-hidden="true">{group.label}</p>
                {group.items.filter(id => {
                  if (id === 'departure') {
                    return import.meta.env.VITE_DEPARTURE_ENABLED === 'true' &&
                      data?.profile.role === 'CUSTOMER'
                  }

                  if (id === 'departure-operations') {
                    return import.meta.env.VITE_DEPARTURE_ENABLED === 'true' &&
                      (data?.profile.role === 'ADMIN' ||
                       data?.profile.role === 'MISSION_MANAGER')
                  }

                  return true
                }).map(id => {
                  const item = navigation.find(entry => entry.id === id)!
                  const Icon = item.icon
                  return <button key={id} type="button" className={`od-nav-button ${panel === id ? 'is-active' : ''}`}
                    aria-label={item.label} title={item.label} aria-current={panel === id ? 'page' : undefined}
                    onClick={() => selectPanel(id)}>
                    <Icon aria-hidden="true" /><span className="od-nav-label">{item.label}</span>
                  </button>
                })}
              </div>
            ))}
          </nav>

          <div className="od-sidebar-footer">
            <p>ORVIA Passenger</p>
            <span>Simulation platform</span>
          </div>
        </aside>

        <main className="od-content" id="main-content" ref={content} tabIndex={-1}>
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
    </div>
  )
}
