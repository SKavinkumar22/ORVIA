import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { protectedRequest } from '@/lib/auth'
import './overview-readiness.css'

type ReadinessSnapshot = {
  serverTime: string
  items: Array<{
    id: string
    mission: string
    departureAt: string
    active: boolean
    travellers: Array<{
      id: string
      readiness: {
        percent: number
        completed: number
        total: number
        ready: boolean
      }
    }>
  }>
}

type ReadinessView =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'empty' }
  | {
      status: 'ready'
      mission: string
      percentage: number
      readyTravellers: number
      travellers: number
    }

export function OverviewReadiness() {
  const [view, setView] = useState<ReadinessView>({
    status: 'loading',
  })

  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true

    protectedRequest<ReadinessSnapshot>('/api/departure')
      .then(result => {
        if (!active) return

        const now = Date.parse(result.serverTime)

        const journey = result.items
          .filter(item =>
            item.active &&
            Date.parse(item.departureAt) > now &&
            item.travellers.length > 0,
          )
          .sort((a, b) =>
            Date.parse(a.departureAt) -
            Date.parse(b.departureAt),
          )[0]

        if (!journey) {
          setView({ status: 'empty' })
          return
        }

        const completed = journey.travellers.reduce(
          (total, person) =>
            total + person.readiness.completed,
          0,
        )

        const checks = journey.travellers.reduce(
          (total, person) =>
            total + person.readiness.total,
          0,
        )

        if (
          !Number.isFinite(completed) ||
          !Number.isFinite(checks) ||
          checks <= 0 ||
          completed < 0 ||
          completed > checks
        ) {
          setView({ status: 'error' })
          return
        }

        setView({
          status: 'ready',
          mission: journey.mission,
          percentage: completed === checks
            ? 100
            : Math.floor(completed / checks * 100),
          readyTravellers: journey.travellers.filter(
            person => person.readiness.ready,
          ).length,
          travellers: journey.travellers.length,
        })
      })
      .catch(() => {
        if (active) setView({ status: 'error' })
      })

    return () => {
      active = false
    }
  }, [version])

  if (import.meta.env.VITE_DEPARTURE_ENABLED !== 'true') {
    return <>
      <strong>Training available</strong>
      <span>Review your mission preparation.</span>
      <Link to="/dashboard?panel=training">
        Open training
      </Link>
    </>
  }

  if (view.status === 'loading') {
    return <span role="status">Loading readiness...</span>
  }

  if (view.status === 'error') {
    return <>
      <strong>Unavailable</strong>
      <span>Unable to retrieve current readiness.</span>
      <button
        type="button"
        className="or-readiness-retry"
        onClick={() => {
          setView({ status: 'loading' })
          setVersion(value => value + 1)
        }}
      >
        Retry
      </button>
    </>
  }

  if (view.status === 'empty') {
    return <>
      <strong>No upcoming journey</strong>
      <span>Mission readiness appears after an eligible reservation.</span>
    </>
  }

  return <div className="or-readiness">
    <div className="or-readiness-heading">
      <strong>{view.percentage}%</strong>
      <span>
        {view.percentage === 100
          ? 'Complete'
          : 'In preparation'}
      </span>
    </div>

    <progress
      value={view.percentage}
      max={100}
      aria-label="Upcoming mission readiness"
    />

    <span className="or-readiness-mission">
      {view.mission}
    </span>

    <span>
      {view.readyTravellers} of {view.travellers} travellers ready
    </span>

    <div className="or-readiness-links">
      <Link to="/dashboard?panel=training">
        Training
      </Link>

      <Link to="/dashboard?panel=departure">
        View readiness
      </Link>
    </div>
  </div>
}
