import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ShieldCheck,
  Ticket,
  RefreshCw,
  CheckCircle,
  Utensils,
} from 'lucide-react'
import {
  protectedRequest,
  errorMessage,
} from '@/lib/auth'
import { BoardingCamera } from './boarding-camera'
import './departure.css'

type RequestStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'COMPLETED'
  | 'CANCELLED'

type HospitalityItem = {
  id: string
  serviceCode: string
  status: RequestStatus
  createdAt: string
  reservation: {
    id: string
    travelerName: string | null
    reference: string
    cancelledAt: string | null
    status: string
    inventory: {
      departure: {
        departureAt: string
        status: string
        mission: { name: string }
      }
      missionClass: {
        travelClass: { name: string }
      }
    }
  }
}

type Queue = {
  simulation: boolean
  items: HospitalityItem[]
}

type BoardingResult = {
  reference: string
  state: string
  boardedAt?: string
  invalidatedAt?: string
  passenger?: string
  accommodation?: string
  mission?: string
}

const base = '/api/departure'

const label = (value: string) =>
  value.replaceAll('_', ' ').replaceAll('-', ' ')
    .toLowerCase().replace(/^./, c => c.toUpperCase())

const date = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }) + ' UTC'

export function DepartureOperations({ role }: { role: string }) {
  if (role !== 'ADMIN' && role !== 'MISSION_MANAGER') {
    return <section className="dp">
      <article className="dp-panel" role="alert">
        <h1>Access restricted</h1>
        <p>Authorized departure operations staff only.</p>
      </article>
    </section>
  }

  return <Operations />
}

function Operations() {
  const [tab, setTab] = useState('Boarding')
  const [reference, setReference] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)

  const [queue, setQueue] = useState<Queue>()
  const [version, refresh] = useState(0)
  const [result, setResult] = useState<BoardingResult>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [queueError, setQueueError] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [currentTime, setCurrentTime] = useState(() => Date.now())

  const closeCamera = useCallback(() => {
    setCameraOpen(false)
  }, [])

  const cameraDecoded = useCallback((decoded: string) => {
    setCameraOpen(false)
    setReference(decoded)
    setResult(undefined)
    setError('')
    setNotice(
      'QR decoded. Review the reference before confirming boarding.',
    )
  }, [])

  const cameraFailed = useCallback((message: string) => {
    setCameraOpen(false)
    setError(message)
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Date.now())
    }, 30000)

    return () => window.clearInterval(timer)
  }, [])
  const lock = useRef(false)

  useEffect(() => {
    if (tab !== 'Hospitality') return

    let live = true

    protectedRequest<Queue>(base + '/hospitality/queue')
      .then(data => {
        if (live) {
          setQueue(data)
          setQueueError('')
        }
      })
      .catch(failure => {
        if (live) {
          setQueue(undefined)
          setQueueError(errorMessage(failure))
        }
      })

    return () => { live = false }
  }, [tab, version])

  const normalized = reference.trim().toUpperCase()
  const validReference = /^ORV-BP-[A-F0-9]{24}$/.test(normalized)

  async function perform(
    operation: () => Promise<unknown>,
    success: string,
  ) {
    if (lock.current) return

    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')

    try {
      await operation()
      setNotice(success)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  function scanImage(file: File) {
    if (cameraOpen) return
    if (lock.current) return

    setReference('')
    setResult(undefined)

    void perform(async () => {
      const scanner = await import('./boarding-qr-reader')
      const decoded = await scanner.readBoardingImage(file)
      setReference(decoded)
    }, 'QR decoded. Review the reference before confirming boarding.')
  }

  function boarding(action: 'verify' | 'invalidate') {
    if (!validReference || lock.current || cameraOpen) return

    const confirmed = window.confirm(
      action === 'verify'
        ? 'Verify this credential and record simulated passenger boarding?'
        : 'Permanently invalidate this simulated boarding pass?',
    )

    if (!confirmed) return

    setResult(undefined)

    void perform(async () => {
      const response = await protectedRequest<BoardingResult>(
        base + '/boarding/' + action,
        'POST',
        { reference: normalized },
      )

      setResult(response)
      setReference('')
    }, action === 'verify'
      ? 'Simulated boarding successfully recorded.'
      : 'Boarding pass invalidated.')
  }

  function updateRequest(
    item: HospitalityItem,
    status: Exclude<RequestStatus, 'REQUESTED'>,
  ) {
    if (lock.current) return

    if (!window.confirm(
      label(status) + ' — confirm this hospitality status change?',
    )) return

    void perform(async () => {
      await protectedRequest(
        base + '/hospitality/status',
        'POST',
        { id: item.id, status },
      )

      refresh(v => v + 1)
    }, 'Hospitality request updated.')
  }

  const items = queue?.items ?? []

  const visible = items.filter(item =>
    filter === 'ALL' || item.status === filter,
  )

  return (
    <section className="dp" aria-labelledby="operations-title">
      <header className="dp-heading">
        <span className="dp-eyebrow">AUTHORIZED STAFF / OPERATIONS</span>
        <h1 id="operations-title">Departure operations</h1>
        <p>Manage simulated boarding and passenger hospitality.</p>
        <span className="dp-tag">RESTRICTED STAFF WORKSPACE</span>
      </header>

      <div className="dp-grid">
        <article className="dp-panel">
          <ShieldCheck aria-hidden="true" />
          <h2>Controlled operations</h2>
          <p>Passenger eligibility and account permissions are verified by the server before operational changes.</p>
        </article>
        <article className="dp-panel">
          <Ticket aria-hidden="true" />
          <h2>Boarding security</h2>
          <p>Successful verification records boarding. A boarding credential cannot be used twice.</p>
        </article>
      </div>

      <nav className="dp-tabs" aria-label="Departure operations sections">
        {['Boarding', 'Hospitality'].map(item =>
          <button key={item}
            disabled={busy}
            aria-pressed={tab === item}
            onClick={() => {
              setCameraOpen(false)
              setTab(item)
              setNotice('')
              setError('')
              setResult(undefined)
              setReference('')
            }}>
            {item}
          </button>
        )}
      </nav>

      {error && <p role="alert" className="dp-error">{error}</p>}
      {notice && <p role="status" className="dp-notice">{notice}</p>}

      <fieldset disabled={busy} className="dp-fieldset">

        {tab === 'Boarding' && <div className="dp-grid">
          <article className="dp-panel">
            <Ticket aria-hidden="true" />
            <h2>Boarding credential verification</h2>
            <p>Enter a passenger boarding reference or paste the decoded QR payload.</p>

            <button
              type="button"
              disabled={cameraOpen}
              className="dp-primary"
              onClick={() => {
                if (lock.current) return
                setReference('')
                setResult(undefined)
                setError('')
                setNotice('')
                setCameraOpen(true)
              }}>
              Scan with live camera
            </button>

            {cameraOpen && (
              <BoardingCamera
                onDecoded={cameraDecoded}
                onClose={closeCamera}
                onError={cameraFailed}
              />
            )}

            <label>Scan boarding credential
              <input
                className="dp-qr-file" disabled={cameraOpen}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={event => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) scanImage(file)
                }}
              />
            </label>

            <small>QR images are decoded locally. Scanning does not automatically record boarding.</small>

            <label>Boarding reference
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={31} disabled={cameraOpen}
                value={reference}
                placeholder="ORV-BP-..."
                onChange={e => {
                  setReference(e.target.value)
                  setResult(undefined)
                }}
              />
            </label>

            <small>Expected format: ORV-BP- followed by 24 hexadecimal characters.</small>

            <button className="dp-primary"
              disabled={!validReference || cameraOpen}
              onClick={() => boarding('verify')}>
              Verify and record boarding
            </button>

            <button disabled={!validReference || cameraOpen}
              onClick={() => boarding('invalidate')}>
              Invalidate boarding pass
            </button>

            <small>Verification is an operational action, not a read-only lookup.</small>
          </article>

          {result && <article className="dp-panel">
            <CheckCircle aria-hidden="true" />
            <h2>Operation result</h2>
            <span className="dp-tag">{label(result.state)}</span>
            <p>Reference: {result.reference}</p>
            {result.passenger && <p>Passenger: {result.passenger}</p>}
            {result.mission && <p>Mission: {result.mission}</p>}
            {result.accommodation && <p>Accommodation: {result.accommodation}</p>}
            {result.boardedAt && <p>Boarded: {date(result.boardedAt)}</p>}
            {result.invalidatedAt && <p>Invalidated: {date(result.invalidatedAt)}</p>}
            <button onClick={() => setResult(undefined)}>
              Clear result
            </button>
          </article>}
        </div>}

        {tab === 'Hospitality' && <>
          <div className="dp-grid dp-metrics">
            <article className="dp-panel">
              <span>Active requests in queue</span>
              <strong>{queue ? items.length : '—'}</strong>
            </article>
            <article className="dp-panel">
              <span>Awaiting acceptance</span>
              <strong>{queue ? items.filter(i => i.status === 'REQUESTED').length : '—'}</strong>
            </article>
            <article className="dp-panel">
              <span>Accepted requests</span>
              <strong>{queue ? items.filter(i => i.status === 'ACCEPTED').length : '—'}</strong>
            </article>
          </div>

          <article className="dp-panel">
            <div className="dp-row">
              <h2>Hospitality request queue</h2>
              <button onClick={() => refresh(v => v + 1)}>
                <RefreshCw aria-hidden="true" /> Refresh
              </button>
            </div>

            <label>Request status
              <select value={filter} onChange={e => setFilter(e.target.value)}>
                <option value="ALL">All active requests</option>
                <option value="REQUESTED">Requested</option>
                <option value="ACCEPTED">Accepted</option>
              </select>
            </label>

            <small>Showing up to 100 active requests from the server.</small>

            {queueError && <p role="alert">{queueError}</p>}
            {!queue && !queueError && <p role="status">Loading hospitality requests...</p>}
            {queue && visible.length === 0 && <p>No matching active requests.</p>}
          </article>

          <div className="dp-grid">
            {visible.map(item => {
              const reservation = item.reservation
              const departure = reservation.inventory.departure

              const inactive = Boolean(reservation.cancelledAt) ||
                reservation.status !== 'CONFIRMED' ||
                departure.status !== 'SCHEDULED' ||
                new Date(departure.departureAt).getTime() <= currentTime

              return <article className="dp-panel" key={item.id}>
                <Utensils aria-hidden="true" />
                <h2>{label(item.serviceCode)}</h2>
                <span className="dp-tag">{label(item.status)}</span>
                <p>Passenger: {reservation.travelerName ?? 'Account traveller'}</p>
                <p>Reservation: {reservation.reference}</p>
                <p>Mission: {departure.mission.name}</p>
                <p>Travel class: {reservation.inventory.missionClass.travelClass.name}</p>
                <small>Requested {date(item.createdAt)}</small>
                <small>Departure {date(departure.departureAt)}</small>

                {inactive && <p role="status">
                  Journey unavailable. Review cancellation.
                </p>}

                {item.status === 'REQUESTED' &&
                  <button className="dp-primary"
                    disabled={inactive}
                    onClick={() => updateRequest(item, 'ACCEPTED')}>
                    Accept request
                  </button>}

                {item.status === 'ACCEPTED' &&
                  <button className="dp-primary"
                    disabled={inactive}
                    onClick={() => updateRequest(item, 'COMPLETED')}>
                    Complete service
                  </button>}

                <button onClick={() => updateRequest(item, 'CANCELLED')}>
                  Cancel service request
                </button>
              </article>
            })}
          </div>
        </>}
      </fieldset>

      <footer className="dp-footer">
        <ShieldCheck aria-hidden="true" />
        Authorized simulation operations only. All operational changes are subject to server validation and audit records.
      </footer>
    </section>
  )
}
