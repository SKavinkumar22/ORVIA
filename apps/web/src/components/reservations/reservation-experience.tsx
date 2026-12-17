import type { Availability } from './reservation-data'
import { CancelledTicketActions, JourneyTicket } from './journey-ticket'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { errorMessage, protectedRequest } from '@/lib/auth'
import { Check, Circle, Clock3, Lock, Minus, Shield } from 'lucide-react'
import { money, utcDate } from '@/components/destinations/mission-catalog'
import { destinationArtwork } from '@/components/destinations/destination-artwork'
import { SpacecraftThumbnail } from '@/components/destinations/spacecraft-catalog'
import { useCatalog, money as catalogMoney, type Departure, type MissionCard, type Page } from '@/components/destinations/mission-catalog'
import { MetricGrid, PassengerHeader } from '@/components/passenger/premium-catalog'
import { reservationApi, useReservationData, readReservationDraft, saveReservationDraft, type Accommodation, type Cabin, type Reservation, type Unit } from './reservation-data'
import './reservations.css'

const cabinImages: Record<string, string> = {
  explorer: 'explorer-class',
  'business-orbital': 'business-orbital',
  first: 'first-class',
  'elite-suite': 'elite-suite',
  'sovereign-private-suite': 'sovereign-suite',
}

const states = {
  AVAILABLE: { text: 'Available', icon: Circle },
  SELECTED: { text: 'Selected', icon: Check },
  HELD_BY_YOU: { text: 'Held by you', icon: Clock3 },
  HELD: { text: 'Held by another passenger', icon: Lock },
  RESERVED: { text: 'Reserved', icon: Check },
  UNAVAILABLE: { text: 'Unavailable', icon: Minus },
  RESTRICTED: { text: 'Restricted', icon: Shield },
}

export function CabinImage({ cabin, compact = false, expanded = false }: { cabin: Cabin; compact?: boolean; expanded?: boolean }) {
  const file = cabinImages[cabin.travelClass.slug]
  if (!file) return null
  const base = '/media/cabins/' + file
  return <img className="rv-cabin-image" src={base + (expanded ? '-1672.webp' : compact ? '-420.webp' : '-1120.webp')}
    srcSet={compact || expanded ? undefined : base + '-420.webp 420w, ' + base + '-1120.webp 1120w, ' + base + '-1672.webp 1672w'}
    sizes={compact ? undefined : '(max-width: 760px) 95vw, 900px'} width={1672} height={941}
    alt={cabin.travelClass.name + ' AI-generated cabin concept'} loading={compact ? 'lazy' : 'eager'} />
}

export function UnitMap({ cabin, multiple, selected, select, disabled = false }: {
  cabin: Accommodation; multiple: boolean; selected: number[]; select: (value: number) => void; disabled?: boolean
}) {
  const [list, setList] = useState(false)
  const [sectionIndex, setSectionIndex] = useState(() =>
    selected[0] && cabin.layout ? Math.floor((selected[0] - 1) / cabin.layout.sectionSize) : 0)
  if (!cabin.layout) return <p role="status">An accommodation layout is unavailable for this departure.</p>
  const { columns, sectionSize, name } = cabin.layout
  const sections = Array.from({ length: Math.ceil(cabin.units.length / sectionSize) }, (_, index) =>
    cabin.units.slice(index * sectionSize, (index + 1) * sectionSize))
  const shownSection = Math.min(sectionIndex, Math.max(0, sections.length - 1))
  const displayedSections = sections.length > 2 ? [sections[shownSection]] : sections
  function unit(unit: Unit) {
    const available = unit.state === 'AVAILABLE' || unit.state === 'HELD_BY_YOU'
    const isSelected = available && selected.includes(unit.position)
    const status = isSelected ? 'SELECTED' : unit.state
    const { text } = states[status]
    return <label key={unit.position} data-state={status} title={text}>
      <input type={multiple ? 'checkbox' : 'radio'} name="accommodation" checked={isSelected}
        disabled={disabled || !available} aria-label={unit.label + ', ' + cabin.kind.toLowerCase() + ', ' + text}
        onChange={() => select(unit.position)} />
      <span>{unit.label}</span>{list && <small>{text}</small>}
    </label>
  }
  return <section className="rv-card" aria-labelledby="rv-map-title">
    <div className="rv-row"><div><p className="dx-kicker">{name}</p><h2 id="rv-map-title">Cabin map</h2></div>
      <button className="dx-chip" type="button" aria-pressed={list} onClick={() => setList(value => !value)}>List view</button></div>
    <p>Illustrative layout showing {cabin.kind.toLowerCase()} positions for {cabin.travelClass.name}.</p>
    <ul className="rv-legend" aria-label="Accommodation states">
      {Object.entries(states).map(([state, { text, icon: Icon }]) => <li key={state} data-state={state}><Icon aria-hidden="true" size={14} />{text}</li>)}
    </ul>
    {sections.length > 2 && <div className="rv-row" role="group" aria-label="Cabin section navigation">
      <button className="dx-chip" type="button" disabled={shownSection === 0}
        onClick={() => setSectionIndex(shownSection - 1)}>Previous section</button>
      <span aria-live="polite">Section {shownSection + 1} of {sections.length}</span>
      <button className="dx-chip" type="button" disabled={shownSection >= sections.length - 1}
        onClick={() => setSectionIndex(shownSection + 1)}>Next section</button>
    </div>}
    <div className={list ? 'rv-unit-list' : 'rv-map'} style={{ '--rv-columns': columns } as CSSProperties}>
      {!list && <div className="rv-flightdeck"><Shield aria-hidden="true" size={16} /> Flight deck · restricted</div>}
      {displayedSections.map((section, index) => <section key={index} className="rv-zone" aria-label={'Cabin section ' + (sections.length > 2 ? shownSection + 1 : index + 1)}>
        <p className="dx-kicker">Cabin section {sections.length > 2 ? shownSection + 1 : index + 1}</p>
        <div className="rv-units">{section.map(unit)}</div>
      </section>)}
    </div>
  </section>
}

export function JourneyMetrics({ item }: { item: Reservation }) {
  return <MetricGrid items={[
    { label: 'Destination', value: item.destination.name },
    { label: 'Mission', value: item.mission.name },
    { label: 'Departure · UTC', value: utcDate(item.departureAt) },
    { label: 'Simulated arrival · UTC', value: utcDate(item.arrivalAt) },
    { label: 'Spacecraft', value: item.spacecraft.name },
    { label: 'Travel class', value: item.travelClass.name },
    { label: 'Accommodation', value: item.accommodation + ' · ' + item.kind.toLowerCase() },
    { label: 'Passengers', value: item.passengerCount },
    { label: 'Base and total simulated amount', value: money(item.amountMinor, item.currency) },
  ]} />
}

export function JourneyArtwork({ item }: { item: Reservation }) {
  const artwork = destinationArtwork(item.destination.slug, true)
  return <div className="rv-journey-art">
    {artwork && <img src={artwork} width={320} height={180} alt={item.destination.name + ' concept illustration'} />}
    <SpacecraftThumbnail slug={item.spacecraft.slug} />
  </div>
}

type RescheduleQuote = {
  departureId: string
  departureAt: string
  mission: string
  destination: string
  travelClass: string
  passengerCount: number
  currency: string
  oldTotalMinor: string
  newTotalMinor: string
  priceDifferenceMinor: string
  paidMinor: string
  creditAppliedMinor: string
  additionalPaymentMinor: string
  refundMinor: string
}

function RescheduleExperience({ item, close, complete }: {
  item: Reservation
  close: () => void
  complete: (reference: string) => void
}) {
  const [missionSlug, setMissionSlug] = useState('')
  const [departureId, setDepartureId] = useState('')
  const [classSlug, setClassSlug] = useState('')
  const [positions, setPositions] = useState<number[]>([])
  const [quote, setQuote] = useState<RescheduleQuote>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef('')
  const missions = useCatalog<Page<MissionCard>>('/api/missions?limit=50')
  const mission = missions.state.status === 'ready'
    ? missions.state.data.items.find(value => value.slug === missionSlug)
    : undefined
  const departures = useCatalog<Page<Departure>>(mission
    ? `/api/missions/${encodeURIComponent(mission.slug)}/departures?limit=50`
    : null)
  const departure = departures.state.status === 'ready'
    ? departures.state.data.items.find(value => value.id === departureId)
    : undefined
  const chosenClass = departure?.classes.find(value => value.slug === classSlug && value.available > 0)
  const accommodation = useReservationData<Availability>(departureId
    ? reservationApi + '/departures/' + departureId + '/accommodation'
    : null)
  const units = accommodation.data?.classes.find(value => value.travelClass.slug === classSlug)?.units ?? []
  const partySize = item.passengerCount
  const selectedLabel = (position: number) => units.find(unit => unit.position === position)?.label ?? String(position)

  function resetQuote() {
    setQuote(undefined)
    setError('')
  }

  async function getQuote() {
    if (!departure || !chosenClass || positions.length !== partySize || !item.reference) return
    setBusy(true)
    resetQuote()
    try {
      const result = await protectedRequest<RescheduleQuote>(
        reservationApi + '/' + item.reference + '/reschedule/quote',
        'POST',
        { departureId, travelClass: classSlug, positions },
      )
      setQuote(result)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    if (!quote || !item.reference || busy) return
    if (!requestId.current) requestId.current = crypto.randomUUID()
    setBusy(true)
    setError('')
    try {
      const result = await protectedRequest<Reservation>(
        reservationApi + '/' + item.reference + '/reschedule',
        'POST',
        {
          departureId,
          travelClass: classSlug,
          positions,
          requestId: requestId.current,
          expectedPriceMinor: quote.newTotalMinor,
        },
      )
      requestId.current = ''
      complete(result.reference ?? '')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <section className="rv-journeys rv-reschedule" aria-labelledby="rv-reschedule-title">
    <PassengerHeader id="rv-reschedule-title" title="Reschedule journey" description={`Choose one alternative departure and accommodation for all ${partySize} travelers.`} />
    <p className="rv-policy-note">Your original reservation and payment records remain in history. Any transferred credit, additional simulated payment, or simulated refund is shown in the server-generated quote.</p>
    <button type="button" className="dx-chip" disabled={busy} onClick={close}>Back to My Journeys</button>
    <label>Mission<select value={missionSlug} disabled={busy} onChange={event => {
      setMissionSlug(event.target.value); setDepartureId(''); setClassSlug(''); setPositions([]); resetQuote()
    }}>
      <option value="">Choose a mission</option>
      {missions.state.status === 'ready' && missions.state.data.items.filter(value => value.status === 'SIMULATION').map(value =>
        <option value={value.slug} key={value.slug}>{value.destination.name} · {value.name}</option>)}
    </select></label>
    {missions.state.status === 'error' && <p role="alert">Mission catalog unavailable. Retry from Destinations.</p>}
    {mission && <label>Alternative departure<select value={departureId} disabled={busy} onChange={event => {
      setDepartureId(event.target.value); setClassSlug(''); setPositions([]); resetQuote()
    }}>
      <option value="">Choose a departure</option>
      {departures.state.status === 'ready' && departures.state.data.items.filter(value => value.available && value.id !== item.departureId).map(value =>
        <option value={value.id} key={value.id}>{utcDate(value.departureAt)} · {value.classes.filter(entry => entry.available > 0).length} classes available</option>)}
    </select></label>}
    {departure && <label>Travel class<select value={classSlug} disabled={busy} onChange={event => {
      setClassSlug(event.target.value); setPositions([]); resetQuote()
    }}>
      <option value="">Choose a class</option>
      {departure.classes.filter(value => value.available >= partySize).map(value =>
        <option value={value.slug} key={value.slug}>{value.name} · {catalogMoney(value.priceMinor, departure.currency)} per traveler</option>)}
    </select></label>}
    {classSlug && <section className="rv-reschedule-seats" aria-labelledby="rv-reschedule-seats-title">
      <h2 id="rv-reschedule-seats-title">Choose {partySize} accommodations</h2>
      {accommodation.error && <p role="alert">{accommodation.error} <button type="button" className="dx-chip" onClick={accommodation.retry}>Retry availability</button></p>}
      {!accommodation.data && !accommodation.error && <p role="status">Checking live accommodation availability…</p>}
      <div role="group" aria-label="Available accommodations" className="rv-reschedule-unit-list">
        {units.filter(unit => unit.state === 'AVAILABLE').map(unit => <label key={unit.position}>
          <input type="checkbox" checked={positions.includes(unit.position)} disabled={busy || (!positions.includes(unit.position) && positions.length >= partySize)}
            onChange={() => {
              setPositions(current => current.includes(unit.position)
                ? current.filter(value => value !== unit.position)
                : [...current, unit.position].sort((a, b) => a - b))
              resetQuote()
            }} />
          {unit.label}
        </label>)}
      </div>
      <p>{positions.length} of {partySize} selected: {positions.map(selectedLabel).join(', ') || 'none'}</p>
    </section>}
    {error && <p role="alert">{error}</p>}
    {!quote && <button type="button" className="dx-primary" disabled={busy || !chosenClass || positions.length !== partySize} onClick={() => void getQuote()}>
      {busy ? 'Preparing quote…' : 'Get rescheduling quote'}
    </button>}
    {quote && <section className="rv-card" aria-labelledby="rv-reschedule-quote">
      <h2 id="rv-reschedule-quote">Review quote</h2>
      <p>{quote.destination} · {quote.mission} · {utcDate(quote.departureAt)} · {quote.travelClass}</p>
      <dl><div><dt>Original simulated total</dt><dd>{catalogMoney(quote.oldTotalMinor, quote.currency)}</dd></div>
        <div><dt>Replacement simulated total</dt><dd>{catalogMoney(quote.newTotalMinor, quote.currency)}</dd></div>
        <div><dt>Successful payments available</dt><dd>{catalogMoney(quote.paidMinor, quote.currency)}</dd></div>
        <div><dt>Credit transferred</dt><dd>{catalogMoney(quote.creditAppliedMinor, quote.currency)}</dd></div>
        <div><dt>Additional simulated payment</dt><dd>{catalogMoney(quote.additionalPaymentMinor, quote.currency)}</dd></div>
        <div><dt>Simulated refund</dt><dd>{catalogMoney(quote.refundMinor, quote.currency)}</dd></div>
      </dl>
      <div className="rv-row"><button type="button" className="dx-chip" disabled={busy} onClick={() => { resetQuote(); requestId.current = '' }}>Change selection</button>
        <button type="button" className="dx-primary" disabled={busy} onClick={() => void confirm()}>{busy ? 'Confirming…' : 'Confirm rescheduling'}</button></div>
    </section>}
  </section>
}

type JourneyAction = { key: string; item: Reservation; hold: boolean }

function journeyStatus(item: Reservation) {
  const now = Date.parse(item.serverTime)
  if (item.departureStatus !== 'SCHEDULED') return 'Departure unavailable'
  if (Date.parse(item.arrivalAt) <= now) return 'Completed'
  return Date.parse(item.departureAt) <= now ? 'In progress' : 'Confirmed'
}

function passengers(item: Reservation, primary: string) {
  return item.travelers?.map((person, i) => (person.name || (i ? 'Traveler ' + (i + 1) : primary)) +
    ' · ' + person.accommodation).join(', ') || primary + ' · ' + item.accommodation
}

function Confirmation({ action, busy, dismiss, confirm, error, reason, setReason }: {
  action: JourneyAction; busy: boolean; dismiss: () => void; confirm: () => void; error?: string;
  reason: string; setReason: (value: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('button')?.focus()
    return () => node.close()
  }, [])
  const { item, hold } = action
  return <dialog className="rv-confirm" ref={dialog} aria-labelledby="rv-question" aria-describedby="rv-effect"
    onCancel={event => { event.preventDefault(); if (!busy) dismiss() }}>
    <h2 id="rv-question">{hold ? 'Release hold?' : 'Cancel reservation?'}</h2>
    <p>{item.mission.name} · {utcDate(item.departureAt)}</p>
    {item.reference && <strong>{item.reference}</strong>}
    <ul>{item.travelers?.map((person, i) => <li key={person.position}>{person.name || 'Traveler ' + (i + 1)} · {person.accommodation}</li>)}</ul>
    <p id="rv-effect">{hold ? 'Releasing this hold removes all selected accommodations.' :
      'Cancellation applies to everyone listed and releases all accommodations immediately. Successful simulated payments follow the displayed cancellation policy. Boarding prevents cancellation.'} This cannot be undone.</p>
    {!hold && <>
      <p>{((item.cancellationRefundBasisPoints ?? 0) / 100).toFixed(0)}% of successful sandbox payments is refundable under the current policy. Estimated refund: {money(item.estimatedRefundMinor ?? '0', item.currency)}. Refunds are simulated; no money is transferred.</p>
      <label htmlFor="rv-cancellation-reason">Cancellation reason</label>
      <input id="rv-cancellation-reason" maxLength={240} minLength={3} value={reason} disabled={busy}
        onChange={event => setReason(event.target.value)} />
    </>}
    {error && <p role="alert">{error}</p>}
    <div className="rv-row">
      <button type="button" className="dx-primary" disabled={busy} onClick={dismiss}>{hold ? 'Keep hold' : 'Keep reservation'}</button>
      <button type="button" className="dx-chip" disabled={busy || (!hold && reason.trim().length < 3)} onClick={confirm}>{hold ? 'Confirm release' : 'Confirm cancellation'}</button>
    </div>
  </dialog>
}

export function MyJourneys({ passengerId, passengerName }: { passengerId: string; passengerName: string }) {
  const catalog = useReservationData<{ items: Reservation[] }>(reservationApi)
  const pending = useReservationData<{ hold: Reservation | null }>(reservationApi + '/holds/current')
  const [params, setParams] = useSearchParams()
  const cancellation = params.get('panel') === 'cancellation'
  const panel = cancellation ? 'cancellation' : 'journeys'
  const ticket = params.get('ticket')
  const detail = useReservationData<Reservation>(ticket && /^ORV-[A-F0-9]{24}$/.test(ticket) ? reservationApi + '/' + ticket : null)
  const [confirmation, setConfirmation] = useState<JourneyAction>()
  const [rescheduling, setRescheduling] = useState<Reservation>()
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()
  const [busy, setBusy] = useState(false)
  const [cancelReason, setCancelReason] = useState('Passenger requested cancellation.')
  const cancelRequestId = useRef('')
  const hold = pending.data?.hold
  const draft = readReservationDraft(passengerId)
  const reservations = catalog.data?.items ?? []
  const history = cancellation && params.get('section') === 'history'
  const journeys = reservations.filter(item => item.status === 'CONFIRMED')
  const active = journeys.filter(item => journeyStatus(item) === 'In progress')
  const upcoming = journeys.filter(item => journeyStatus(item) === 'Confirmed')
  const completed = journeys.filter(item => journeyStatus(item) === 'Completed')
  const unavailable = journeys.filter(item => journeyStatus(item) === 'Departure unavailable')
  const eligible = journeys.filter(item => item.canCancel && item.reference)
  const cancelled = reservations.filter(item => item.status === 'CANCELLED')
    .sort((a, b) => (b.cancelledAt ? Date.parse(b.cancelledAt) : 0) - (a.cancelledAt ? Date.parse(a.cancelledAt) : 0))
  const groups: [string, Reservation[]][] = [
    ['Active journeys', active], ['Upcoming journeys', upcoming], ['Completed journeys', completed],
    ['Unavailable departures', unavailable],
  ]

  async function cancel() {
    if (!confirmation || busy) return
    setBusy(true)
    setFeedback(undefined)
    try {
      if (confirmation.hold) {
        const result = await protectedRequest<{ released: boolean }>(reservationApi + '/holds/' + confirmation.key, 'DELETE')
        if (!result.released) throw Error('This hold has already been confirmed. Review it in My Journeys.')
        if (draft?.get('hold') === confirmation.key) saveReservationDraft(passengerId)
      } else {
        if (!cancelRequestId.current) cancelRequestId.current = crypto.randomUUID()
        await protectedRequest(reservationApi + '/' + confirmation.key + '/cancel', 'POST', {
          requestId: cancelRequestId.current,
          reason: cancelReason.trim(),
        })
        cancelRequestId.current = ''
        setParams({ panel: 'cancellation', section: 'history' }, { replace: true })
      }
      setFeedback({ error: false, message: confirmation.hold ? 'Hold released. All accommodations are available again.' : 'Reservation cancelled. Accommodation is available again.' })
      setConfirmation(undefined)
    } catch (error) {
      setFeedback({ error: true, message: errorMessage(error) })
    } finally {
      catalog.retry()
      pending.retry()
      setBusy(false)
    }
  }

  const controls = confirmation && <Confirmation action={confirmation} busy={busy} confirm={() => void cancel()}
    error={feedback?.error ? feedback.message : undefined} reason={cancelReason} setReason={setCancelReason}
    dismiss={() => { setConfirmation(undefined); setFeedback(undefined); cancelRequestId.current = '' }} />

  function card(item: Reservation) {
    const status = journeyStatus(item)
    return <li className="rv-journey-card" key={item.id} data-status={status}>
      <div className="rv-journey-cover">
        <img src={destinationArtwork(item.destination.slug, true)} width={320} height={180} alt="" />
        <span>{item.destination.name}</span>
      </div>
      <div className="rv-journey-content">
        <div className="rv-row"><span className="rv-journey-status">{status}</span><small className="rv-reference">{item.reference}</small></div>
        <h3>{item.mission.name}</h3>
        <dl className="rv-ticket-metrics">
          <div><dt>Departure</dt><dd>{utcDate(item.departureAt)}</dd></div>
          <div><dt>Spacecraft</dt><dd>{item.spacecraft.name}</dd></div>
          <div><dt>Class and travelers</dt><dd>{item.travelClass.name} · {item.passengerCount}</dd></div>
          <div><dt>Simulated total</dt><dd>{money(item.amountMinor, item.currency)}</dd></div>
        </dl>
        <div className="rv-row">
          <button type="button" className="dx-chip" onClick={() => {
            setConfirmation(undefined)
            setParams({ panel, ticket: item.reference ?? '' })
          }}>View ticket</button>
          {import.meta.env.VITE_SANDBOX_PAYMENTS === 'true' && status === 'Confirmed' &&
            <button className="dx-chip" type="button" onClick={() => setParams({panel:'billing', pay:item.id})}>Sandbox payments</button>}
            {status === 'Confirmed' && <button type="button" className="dx-chip"
              onClick={() => setParams({panel:'training', journey:item.reference ?? ''})}>Training readiness</button>}
          {item.canCancel && item.reference && <button type="button" className="rv-text-action"
            onClick={() => setConfirmation({ key: item.reference!, item, hold: false })}>Cancel reservation</button>}
          {item.canCancel && item.reference && !cancellation && <button type="button" className="rv-text-action"
            onClick={() => setRescheduling(item)}>Reschedule journey</button>}
        </div>
      </div>
    </li>
  }

  const message = feedback && !confirmation && <p className={feedback.error ? 'rv-error' : 'rv-feedback'} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>
  if (rescheduling) return <RescheduleExperience item={rescheduling} close={() => setRescheduling(undefined)} complete={reference => {
    setRescheduling(undefined)
    catalog.retry()
    setParams({ panel: 'journeys', ticket: reference })
  }} />
  if (ticket) return <div className="rv-journeys">
    <div className="rv-row"><button type="button" className="dx-chip" onClick={() => {
      setConfirmation(undefined); setParams(history ? { panel, section: 'history' } : { panel })
    }}>Back to {cancellation ? 'Cancellation' : 'My Journeys'}</button>
      {detail.data?.canCancel && <button type="button" className="rv-text-action"
        onClick={() => setConfirmation({ key: ticket, item: detail.data!, hold: false })}>Cancel reservation</button>}
      {detail.data?.canCancel && !cancellation && <button type="button" className="rv-text-action"
        onClick={() => setRescheduling(detail.data!)}>Reschedule journey</button>}
    </div>
    {controls}
    {detail.data?.rescheduledFrom && <p className="rv-feedback">Replacement reservation for {detail.data.rescheduledFrom}.</p>}
    {detail.data?.rescheduledTo && <p className="rv-feedback">This historical reservation was replaced by {detail.data.rescheduledTo}.</p>}
    {detail.error ? <p role="alert">{detail.error} <button type="button" className="dx-chip" onClick={detail.retry}>Retry ticket</button></p>
      : detail.data ? <JourneyTicket key={ticket} initialTraveler={Number(params.get('traveler'))} item={detail.data} passengerName={passengerName} />
      : <p role="status">{/^ORV-[A-F0-9]{24}$/.test(ticket) ? 'Loading your simulation pass…' : 'Reservation reference unavailable.'}</p>}
  </div>

  return <div className="rv-journeys">
    <PassengerHeader id="rv-journeys" title={cancellation ? 'Cancellation' : 'My Journeys'} description={cancellation
      ? 'Manage cancellations for your entire travel party.'
      : 'Your travel schedule and passenger tickets.'} />
    {cancellation ? <nav className="rv-cancel-nav" aria-label="Cancellation sections">
      <Link onClick={() => setFeedback(undefined)} to="?panel=cancellation" aria-current={!history ? 'page' : undefined}>Cancel reservation</Link>
      <Link onClick={() => setFeedback(undefined)} to="?panel=cancellation&section=history" aria-current={history ? 'page' : undefined}>Cancellation history</Link>
    </nav> : <div className="rv-row">
      <span className="dx-kicker">Travel overview</span>
      <Link className="rv-text-action" to="?panel=cancellation&section=history">Cancellation history</Link>
    </div>}
    {message}{controls}
    {!cancellation && !hold && draft && <section className="rv-card rv-row">
      <p>Saved reservation selections</p>
      <button className="dx-primary" type="button" onClick={() => setParams(draft)}>Resume reservation</button>
    </section>}
    {!history && hold && <section className="rv-hold-card" aria-labelledby="rv-active-hold">
      <div className="rv-journey-cover"><img src={destinationArtwork(hold.destination.slug, true)} alt="" /><span>{hold.destination.name}</span></div>
      <div><p className="dx-kicker">Active hold</p><h2 id="rv-active-hold">{hold.mission.name}</h2>
        <p>Departure · {utcDate(hold.departureAt)}</p><p>{hold.passengerCount} {hold.passengerCount === 1 ? 'traveler' : 'travelers'} · expires {utcDate(hold.expiresAt)}</p></div>
      <div className="rv-row"><button className="dx-primary" type="button" onClick={() => setParams({
        panel: 'reservation', step: 'review', destination: hold.destination.slug, mission: hold.mission.slug,
        departure: hold.departureId, travelClass: hold.travelClass.slug, hold: hold.id, party: String(hold.passengerCount),
      })}>Resume reservation</button>
        <button type="button" className="rv-text-action" onClick={() => setConfirmation({
          key: hold.id, item: hold, hold: true,
        })}>Release hold</button></div>

    </section>}
    {!history && pending.error && <p role="alert">{pending.error} <button type="button" className="dx-chip" onClick={pending.retry}>Retry holds</button></p>}
    {catalog.error ? <p role="alert">{catalog.error} <button type="button" className="dx-chip" onClick={catalog.retry}>Retry journeys</button></p>
      : !catalog.data ? <p role="status">Loading reservations…</p>
      : history ? <section className="rv-records" aria-label="Cancellation history">
        <h2>Cancellation history</h2>
        {cancelled.length === 0 ? <p>No cancellations yet.</p> : <ul>{cancelled.map(item =>
          <li key={item.id} className="rv-record">
            <div className="rv-row">
              <span className="rv-void">CANCELLED</span>
              {item.cancelledAt && <time dateTime={item.cancelledAt}>Cancelled on {utcDate(item.cancelledAt)}</time>}
            </div>
            <h3>{item.mission.name} · {item.destination.name}</h3>
            <p>{item.cancellationReason || 'Passenger requested cancellation.'}</p>
            <dl>
              <div><dt>Original departure</dt><dd>{utcDate(item.departureAt)}</dd></div>
              <div><dt>Reservation reference</dt><dd>{item.reference}</dd></div>
              <div><dt>Passengers</dt><dd>{passengers(item, passengerName)}</dd></div>
              <div><dt>Simulated refunds</dt><dd>{money(item.refundAmountMinor ?? '0', item.currency)}</dd></div>
            </dl>
            <CancelledTicketActions item={item} passengerName={passengerName} view={index => {
              setFeedback(undefined)
              setParams({ panel, section: 'history', ticket: item.reference!, traveler: String(index) })
            }} />
          </li>)}</ul>}
      </section>
      : cancellation ? <section className="rv-records" aria-label="Eligible reservations">
        <h2>Cancel reservation</h2>
        {eligible.length === 0 ? <p>No reservations are eligible for cancellation.</p> : <>
          <p>Choose a reservation to review before cancelling. All travelers will lose their accommodations.</p>
          <ul>{eligible.map(item => <li key={item.id} className="rv-eligible">
            <div><h3>{item.mission.name} · {item.destination.name}</h3>
              <p>{passengers(item, passengerName)}</p></div>
            <div><time dateTime={item.departureAt}>{utcDate(item.departureAt)}</time>
              <p>{item.reference}</p></div>
            <button type="button" className="dx-chip" onClick={() =>
              setConfirmation({ key: item.reference!, item, hold: false })}>Cancel reservation</button>
          </li>)}</ul>
        </>}
      </section>
      : journeys.length === 0 ? <div className="rv-card"><h2>No confirmed reservations</h2>
        <button type="button" className="dx-primary" onClick={() => setParams({ panel: 'destinations' })}>Explore destinations</button></div>
      : groups.map(([label, items]) => items.length > 0 && <section key={label} className="rv-journey-section" aria-label={label}>
          <h2>{label}</h2><ul>{items.map(card)}</ul>
        </section>)}
  </div>
}

export function UpcomingReservationCount() {
  const catalog = useReservationData<{ items: Reservation[] }>(reservationApi)
  const upcoming = catalog.data?.items.filter(item =>
    item.status === 'CONFIRMED' && item.departureStatus === 'SCHEDULED' && new Date(item.departureAt) > new Date()).length
  return <><strong>{upcoming ?? (catalog.error ? 'Unavailable' : 'Loading')}</strong>
    <span>Confirmed simulated journeys</span></>
}
