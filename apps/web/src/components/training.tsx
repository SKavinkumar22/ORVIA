import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { protectedRequest, errorMessage } from '@/lib/auth'
import { PassengerHeader } from './passenger/premium-catalog'
import { useReservationData } from './reservations/reservation-data'
import './training.css'

type Journey = {
  reference: string
  mission: string
  cancelled: boolean
  travellers: { id: string; name: string }[]
}
type Programme = {
  code: string
  title: string
  level: string
  description: string
  minutes: number
  mandatory: boolean
  completed: boolean
  prerequisite: string | null
}
type Slot = {
  id: string
  code: string
  starts: string
  ends: string
  capacity: number
  remaining: number
  centre: { name: string; city: string }
  instructor: { name: string; speciality: string }
}
type Booking = {
  id: string
  session: Slot
  state: string
  editable: boolean
  events: { state: string; at: string }[]
}
type Plan = {
  eligible: boolean
  done: number
  total: number
  percent: number
  medical: string
  programmes: Programme[]
  bookings: Booking[]
}
const tabs = [
  'Overview',
  'Explore Programmes',
  'Schedule Training',
  'My Training',
  'Medical Readiness',
  'Training History',
]
const images: Record<string, string> = {
  orientation: 'training-centre',
  cockpit: 'cockpit-training',
  gravity: 'g-force',
  float: 'zero-gravity',
  evacuation: 'emergency-evacuation',
  safety: 'training-harness',
  pool: 'neutral-buoyancy',
  eva: 'spacewalk-training',
}
const base = '/api/training'
const label = (s: string) =>
  s
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase())
const date = (s: string) =>
  new Date(s).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }) + ' UTC'
function Pending({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <p role="alert">
      {error}{' '}
      <button className="dx-chip" onClick={retry}>
        Retry
      </button>
    </p>
  ) : (
    <p role="status">Loading training…</p>
  )
}
export function Training() {
  const [params, set] = useSearchParams()
  const list = useReservationData<Journey[]>(base)
  const journey =
    list.data?.find((j) => j.reference === params.get('journey')) ??
    list.data?.[0]
  const person =
    journey?.travellers.find((t) => t.id === params.get('person')) ??
    journey?.travellers[0]
  return (
    <section className="tr" aria-labelledby="training-title">
      <PassengerHeader
        id="training-title"
        eyebrow="MISSION PREPARATION"
        title="Passenger training"
        description="Simulated programmes only. All centres, instructors and sessions are fictional."
      />
      {!list.data ? (
        <Pending {...list} />
      ) : !journey || !person ? (
        <p>
          No confirmed journeys yet.{' '}
          <Link to="?panel=journeys">Visit My Journeys</Link>
        </p>
      ) : (
        <>
          <div className="tr-switch">
            <label>
              Journey
              <select
                value={journey.reference}
                onChange={(e) =>
                  set({ panel: 'training', journey: e.target.value })
                }
              >
                {list.data.map((j) => (
                  <option key={j.reference} value={j.reference}>
                    {j.mission} · {j.reference.slice(-6)}
                    {j.cancelled ? ' · Cancelled' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Traveller
              <select
                value={person.id}
                onChange={(e) =>
                  set({
                    panel: 'training',
                    journey: journey.reference,
                    person: e.target.value,
                  })
                }
              >
                {journey.travellers.map((t, i) => (
                  <option key={t.id} value={t.id}>
                    {i + 1} · {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Dashboard key={person.id} id={person.id} name={person.name} />
        </>
      )}
    </section>
  )
}
function Dashboard({ id, name }: { id: string; name: string }) {
  const path = base + '/' + id
  const plan = useReservationData<Plan>(path)
  const [tab, select] = useState(0)
  const [code, choose] = useState('')
  const [selection, pick] = useState<Slot>()
  const [busy, lock] = useState(false)
  const [notice, notify] = useState('')
  const [error, fail] = useState('')
  const [request, key] = useState('')
  const data = plan.data
  const p =
    data?.programmes.find((item) => item.code === (code || 'orientation')) ??
    data?.programmes[0]
  const slots = useReservationData<Slot[]>(
    tab === 2 && data?.eligible && p ? path + '/sessions?code=' + p.code : null,
  )
  function go(index: number, next = '') {
    select(index)
    choose(next)
    pick(undefined)
    fail('')
    notify('')
  }
  async function submit(action: string, body: object) {
    lock(true)
    fail('')
    notify('')
    try {
      await protectedRequest(path + '/' + action, 'POST', body)
      go(3)
      notify(
        action === 'cancel'
          ? 'Registration cancelled.'
          : 'Training scheduled for ' + name + '.',
      )
      plan.retry()
      slots.retry()
    } catch (e) {
      fail(errorMessage(e))
      slots.retry()
    } finally {
      lock(false)
    }
  }
  if (!data) return <Pending {...plan} />
  const { programmes, bookings, medical, eligible } = data
  const title = (c: string) => programmes.find((x) => x.code === c)?.title ?? c
  const upcoming = bookings.filter(
    (b) => b.state === 'SCHEDULED' || b.state === 'IN_PROGRESS',
  )
  const current = upcoming.find((b) => b.session.code === p?.code)
  const prior = programmes.find((x) => x.code === p?.prerequisite)
  const history = tab === 5
  const rows = history
    ? [...bookings].reverse()
    : tab === 0
      ? upcoming.slice(0, 2)
      : upcoming
  const medicalText = (
    <p>
      Simulated medical readiness · <strong>{label(medical)}</strong>
    </p>
  )
  return (
    <>
      <nav aria-label="Training sections">
        {tabs.map((t, i) => (
          <button
            disabled={busy}
            className="dx-chip"
            key={t}
            aria-pressed={i === tab}
            onClick={() => go(i)}
          >
            {t}
          </button>
        ))}
      </nav>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {!eligible && <p>Registration closed. Your history remains available.</p>}
      {tab === 0 && (
        <>
          <div className="tr-summary">
            <h2>{data.percent}% complete</h2>
            <progress
              aria-label="Mandatory training"
              value={data.percent}
              max={100}
            />
            <span>
              {data.done} of {data.total} required · {data.total - data.done}{' '}
              remaining
            </span>
            {medicalText}
          </div>
          <h2>Mission checklist</h2>
          <div className="tr-check">
            {programmes
              .filter((x) => x.mandatory)
              .map((x) => (
                <button
                  key={x.code}
                  className="dx-chip"
                  onClick={() => go(1, x.code)}
                >
                  {x.title} ·{' '}
                  {x.completed
                    ? 'Complete'
                    : upcoming.some((b) => b.session.code === x.code)
                      ? 'Booked'
                      : 'To do'}
                </button>
              ))}
          </div>
          <h2>Next sessions</h2>
        </>
      )}
      {(tab === 1 || tab === 2) && p && (
        <>
          {!selection && (
            <label>
              Programme
              <select value={p.code} onChange={(e) => choose(e.target.value)}>
                {programmes.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.title} · {x.mandatory ? 'Required' : 'Optional'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <article className="tr-info">
            {tab === 1 && images[p.code] && (
              <img
                alt="Programme concept illustration"
                src={'/media/training/' + images[p.code] + '.webp'}
              />
            )}
            <div>
              <h2>{p.title}</h2>
              <p>
                {p.level} · {p.minutes} min ·{' '}
                {p.mandatory ? 'Required' : 'Optional'}
              </p>
              {tab === 1 && <p>{p.description}</p>}
              {prior && (
                <p>
                  Prerequisite · {prior.title} (
                  {prior.completed ? 'completed' : 'required first'})
                </p>
              )}
              {p.completed ? (
                <p>Completed</p>
              ) : (
                eligible &&
                tab === 1 && (
                  <button className="dx-primary" onClick={() => go(2, p.code)}>
                    Continue to sessions
                  </button>
                )
              )}
            </div>
          </article>
          {tab === 2 &&
            eligible &&
            !p.completed &&
            (prior && !prior.completed ? (
              <button className="dx-chip" onClick={() => go(1, prior.code)}>
                Explore {prior.title}
              </button>
            ) : current && !current.editable ? (
              <p>This registration is locked.</p>
            ) : selection ? (
              <div>
                <h2>
                  {current ? 'Replace existing session' : 'Review registration'}{' '}
                  · {name}
                </h2>
                {current && <p>Previous · {date(current.session.starts)}</p>}
                <Details s={selection} />
                <button
                  disabled={busy}
                  className="dx-chip"
                  onClick={() => pick(undefined)}
                >
                  Back
                </button>{' '}
                <button
                  disabled={busy}
                  className="dx-primary"
                  onClick={() =>
                    submit('register', {
                      requestId: request,
                      sessionId: selection.id,
                      replace: current?.id,
                    })
                  }
                >
                  {busy
                    ? 'Saving…'
                    : current
                      ? 'Confirm change'
                      : 'Confirm registration'}
                </button>
              </div>
            ) : (
              <>
                <div>
                  <button className="dx-chip" onClick={() => go(1, p.code)}>
                    Back
                  </button>{' '}
                  {current && 'Select a replacement session'}
                </div>
                {!slots.data ? (
                  <Pending {...slots} />
                ) : (
                  <div
                    className="tr-list"
                    tabIndex={0}
                    role="region"
                    aria-label="Available sessions"
                  >
                    {!slots.data.some((s) => s.id !== current?.session.id) && (
                      <p>No other sessions before departure.</p>
                    )}
                    {slots.data
                      .filter((s) => s.id !== current?.session.id)
                      .map((s) => (
                        <article key={s.id}>
                          <Details s={s} />
                          <button
                            className="dx-chip"
                            disabled={!s.remaining}
                            onClick={() => {
                              pick(s)
                              key(crypto.randomUUID())
                              fail('')
                            }}
                          >
                            {s.remaining
                              ? 'Continue · ' +
                                s.remaining +
                                ' of ' +
                                s.capacity +
                                ' seats left'
                              : 'Full'}
                          </button>
                        </article>
                      ))}
                  </div>
                )}
              </>
            ))}
        </>
      )}
      {(tab === 3 || history) && <h2>{tabs[tab]}</h2>}
      {(tab === 0 || tab === 3 || history) && (
        <div
          className="tr-list"
          tabIndex={0}
          role="region"
          aria-label="Training records"
        >
          {!rows.length && (
            <p>{history ? 'No training history.' : 'No scheduled sessions.'}</p>
          )}
          {rows.map((b) => (
            <article key={b.id}>
              <h3>
                {title(b.session.code)} · {label(b.state)}
              </h3>
              <Details s={b.session} />
              {history &&
                b.events.map((event, i) => (
                  <p key={i}>
                    {date(event.at)} · {label(event.state)}
                  </p>
                ))}
              {!history && b.editable && (
                <>
                  <button
                    disabled={busy}
                    className="dx-chip"
                    onClick={() => go(2, b.session.code)}
                  >
                    Reschedule
                  </button>{' '}
                  <button
                    disabled={busy}
                    className="dx-chip"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Cancel this training session for ' + name + '?',
                        )
                      )
                        void submit('cancel', { bookingId: b.id })
                    }}
                  >
                    Cancel session
                  </button>
                </>
              )}
            </article>
          ))}
        </div>
      )}
      {tab === 4 && (
        <article>
          {medicalText}
          <p>
            Only demonstration medical staff and administrators can record a
            simulated review. No health information is requested. This status
            does not certify fitness or grant flight clearance.
          </p>
          <button className="dx-chip" onClick={() => go(1, 'medical')}>
            Explore medical orientation
          </button>
        </article>
      )}
    </>
  )
}
function Details({ s }: { s: Slot }) {
  return (
    <p>
      {date(s.starts)} – {date(s.ends)}
      <br />
      {s.centre.name}, {s.centre.city} · {s.instructor.name} (
      {s.instructor.speciality})
    </p>
  )
}
