import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, ArrowRight, Check, Clock3, ShieldCheck } from 'lucide-react'
import { errorMessage, protectedRequest } from '@/lib/auth'
import type { PassengerProfile } from '@/lib/passenger'
import { destinationArtwork } from '@/components/destinations/destination-artwork'
import { duration } from '@/components/destinations/destination'
import { localDate, money, useCatalog, utcDate, type Departure, type MissionCard, type Page } from '@/components/destinations/mission-catalog'
import { CatalogMessage } from '@/components/destinations/spacecraft-catalog'
import { CabinImage, JourneyArtwork, UnitMap } from './reservation-experience'
import {
  reservationApi, saveReservationDraft, useReservationData,
  type Accommodation, type Availability, type Reservation,
} from './reservation-data'
import './reservation-workspace.css'

const steps = [
  { id: 'mission', label: 'Mission', short: 'Mission', title: 'Choose your mission' },
  { id: 'departure', label: 'Departure', short: 'Depart', title: 'Choose your departure' },
  { id: 'cabin', label: 'Cabin', short: 'Cabin', title: 'Select a cabin' },
  { id: 'accommodation', label: 'Accommodation', short: 'Seat', title: 'Select accommodation' },
  { id: 'review', label: 'Review', short: 'Review', title: 'Review your journey' },
  { id: 'confirmation', label: 'Confirmation', short: 'Confirm', title: 'Simulated reservation confirmed' },
] as const
const slug = /^[a-z0-9-]{1,80}$/
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

function useCountdown(hold: Reservation | null, onExpire: () => void) {
  const [clock, setClock] = useState<{ key: string; seconds: number }>()
  const expiry = hold?.status === 'HELD' ? hold.expiresAt : undefined
  const serverTime = hold?.serverTime
  const key = expiry + ':' + serverTime
  const expire = useRef(onExpire)
  useLayoutEffect(() => { expire.current = onExpire }, [onExpire])
  useEffect(() => {
    if (!expiry || !serverTime) return
    const deadline = performance.now() + Date.parse(expiry) - Date.parse(serverTime)
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000))
      setClock({ key, seconds })
      if (seconds === 0) {
        window.clearInterval(timer)
        expire.current()
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [expiry, serverTime, key])
  return clock?.key === key ? clock.seconds : null
}

function Summary({ destinationSlug, name, mission, departure, cabin, accommodation, confirmed, edit, timezone, step, readOnly, partySize }: {
  destinationSlug: string;
  name?: string; mission?: MissionCard; departure?: Departure; cabin?: Accommodation; accommodation?: string;
  confirmed?: Reservation | null; edit: (step: number) => void; timezone?: string; step: number; readOnly: boolean; partySize: number;
}) {
  const destination = confirmed?.destination ?? mission?.destination
  const artwork = destinationArtwork(destination?.slug ?? destinationSlug, true)
  const className = confirmed?.travelClass.name ?? cabin?.travelClass.name
  const amount = confirmed?.amountMinor ?? (cabin && (BigInt(cabin.amountMinor) * BigInt(partySize)).toString())
  const currency = confirmed?.currency ?? cabin?.currency
  const fields: [string, ReactNode, number?][] = [
    ['Mission', confirmed?.mission.name ?? mission?.name, 0],
    ['Spacecraft', confirmed?.spacecraft.name ?? mission?.spacecraft.name],
    ['Departure', (confirmed?.departureAt ?? departure?.departureAt) && localDate((confirmed?.departureAt ?? departure?.departureAt)!, timezone), 1],
    ['Simulated arrival', (confirmed?.arrivalAt ?? departure?.arrivalAt) && localDate((confirmed?.arrivalAt ?? departure?.arrivalAt)!, timezone)],
    ['Travel class', className, 2],
    ['Accommodation', confirmed?.travelers?.map(item => item.accommodation).join(', ') ?? confirmed?.accommodation ?? accommodation, 3],
    ['Travelers', confirmed?.passengerCount ?? partySize, 0],
  ]
  return <>
    {(artwork || name) && <div className="rw-summary-destination">
      {artwork && <img src={artwork} alt="" width="320" height="180" />}
      <strong>{confirmed?.destination.name ?? name}</strong>
    </div>}
    <dl className="rw-facts">
      {fields.filter(([, value]) => value != null).map(([label, value, target]) => <div key={label}>
        <dt>{label}</dt><dd>{value}
          {!readOnly && target !== undefined && target < step &&
            <button type="button" className="rw-inline" onClick={() => edit(target)} aria-label={'Edit ' + label.toLowerCase()}>Edit</button>}
        </dd>
      </div>)}
    </dl>
    {amount && currency && <div className="rw-price"><span>Simulated total</span><strong>{money(amount, currency)}</strong></div>}
  </>
}

function Cabinet({ cabin }: { cabin?: Accommodation }) {
  const gallery = useRef<HTMLDialogElement>(null)
  const [zoomed, setZoomed] = useState(false)
  if (!cabin) return null
  return <div className="rw-cabin-feature">
    <div className="rw-cabin-hero">
      <CabinImage cabin={cabin} />
      <button type="button" className="dx-chip" onClick={() => gallery.current?.showModal()}>Expand cabin image</button>
    </div>
    <dialog ref={gallery} className="rw-gallery" onClose={() => setZoomed(false)} aria-label={cabin.travelClass.name + ' cabin gallery'}>
      <form method="dialog">
        <button type="button" className="dx-chip" onClick={() => setZoomed(value => !value)}>
          {zoomed ? 'Fit image' : 'Zoom in'}
        </button>
        <button className="dx-chip" autoFocus>Close gallery</button>
      </form>
      <div className="rw-gallery-view" role="region" aria-label="Cabin photograph" tabIndex={zoomed ? 0 : undefined}>
        <CabinImage cabin={cabin} expanded />
      </div>
    </dialog>
    <div className="rw-cabin-caption">
      <div><p className="dx-kicker">Cabin concept</p><h2>{cabin.travelClass.name}</h2></div>
      <strong>{money(cabin.amountMinor, cabin.currency)} <small>per traveler</small></strong>
    </div>
    <p>{cabin.travelClass.accommodation}</p>
    <dl className="rw-cabin-facts"><div><dt>Privacy</dt><dd>{cabin.travelClass.privacy}</dd></div>
      <div><dt>Accommodation</dt><dd>{cabin.kind.toLowerCase()}</dd></div>
      <div><dt>Cabin service</dt><dd>{cabin.travelClass.hospitality}</dd></div></dl>
    <details className="rw-disclosure"><summary>Cabin facilities and privacy</summary>
      <ul><li>{cabin.travelClass.privacy}</li><li>{cabin.travelClass.observation}</li>
        {cabin.spacecraft.facilities.map(item => <li key={item.label}>{item.label} · {item.detail}</li>)}</ul>
    </details>
  </div>
}

export default function ReservationWorkspace({ profile }: { profile: PassengerProfile }) {
  const [params, setParams] = useSearchParams()
  const destination = params.get('destination') ?? ''
  const missionSlug = params.get('mission') ?? ''
  const departureId = params.get('departure') ?? ''
  const classSlug = params.get('travelClass') ?? ''
  const holdId = params.get('hold') ?? ''
  const rawSeats = params.get('seat')
  const requested = Math.max(0, steps.findIndex(item =>
    item.id === (params.get('step') ?? (params.get('stage') === 'reservation' ? (holdId ? 'review' : 'accommodation') : 'mission'))))
  const catalog = useCatalog<Page<MissionCard>>(slug.test(destination) ? '/api/missions?limit=50&destination=' + destination : null)
  const missions = catalog.state.status === 'ready' ? catalog.state.data.items : []
  const mission = missions.find(item => item.slug === missionSlug)
  const schedule = useCatalog<Page<Departure>>(mission?.status === 'SIMULATION' ? '/api/missions/' + mission.slug + '/departures?limit=50' : null)
  const departures = schedule.state.status === 'ready' ? schedule.state.data.items.filter(item => item.status === 'SCHEDULED') : []
  const departure = departures.find(item => item.id === departureId)
  const inventory = useReservationData<Availability>(departure && uuid.test(departureId)
    ? reservationApi + '/departures/' + departureId + '/accommodation' : null)
  const current = useReservationData<{ hold: Reservation | null; partyLimit?: number }>(reservationApi + '/holds/current')
  const previous = useReservationData<Reservation>(uuid.test(holdId) ? reservationApi + '/holds/' + holdId : null)
  const [changed, setChanged] = useState<Reservation | null>()
  const [busy, setBusy] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [travelerNames, setTravelerNames] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [change, setPendingChange] = useState<{ field: string; value: string; context: string }>()
  const pendingChange = change?.context === params.toString() ? change : undefined
  const [mobileSummary, setMobileSummary] = useState(false)
  const requestKey = useRef<{ context: string; id: string } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scrollport = useRef<HTMLElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)
  const changePrompt = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const latest = changed === undefined ? current.data?.hold : changed
  const fallback = previous.data
  const serverHold = latest?.status === 'HELD' ? latest
    : changed === undefined && fallback?.status === 'HELD' ? fallback : null
  const receipt = requested >= 4 && holdId
    ? (changed?.id === holdId && changed.status === 'CONFIRMED' ? changed
      : fallback?.id === holdId && fallback.status === 'CONFIRMED' ? fallback : null)
    : null
  const seconds = useCountdown(serverHold, () => {
    setNotice('Your accommodation hold expired. Choose an available accommodation to continue.')
    setPendingChange(undefined)
    setReviewed(false)
    if (departure) inventory.retry()
    current.retry()
  })
  const activeHold = serverHold && seconds !== 0 ? serverHold : null
  const partyLimit = current.data?.partyLimit ?? (current.data ? 1 : 6)
  const partySize = Math.min(partyLimit, Math.max(1, Number.parseInt(params.get('party') ?? String(activeHold?.passengerCount ?? 1), 10) || 1))
  const sameDeparture = activeHold?.departureId === departureId
  const sameClass = sameDeparture && activeHold?.travelClass.slug === classSlug
  const classes = inventory.data?.classes.filter(item => item.mission.slug === missionSlug) ?? []
  const cabin = classes.find(item => item.travelClass.slug === classSlug)
  const heldPositions = sameClass ? activeHold.travelers?.map(item => item.position) ?? [activeHold.position] : []
  const positions = rawSeats === null ? heldPositions : [...new Set(rawSeats.split(',').map(Number))]
    .filter(value => Number.isInteger(value) && value > 0 && value <= 10000).slice(0, partyLimit)
  const units = cabin?.units.filter(item => positions.includes(item.position) &&
    (item.state === 'AVAILABLE' || (item.state === 'HELD_BY_YOU' && heldPositions.includes(item.position)))) ?? []
  const ownsUnit = Boolean(sameClass && positions[0] === activeHold.position && positions.length === partySize && heldPositions.length === positions.length &&
    heldPositions.every(position => positions.includes(position)))
  const accommodation = units.length > 0 ? units.map(item => item.label).join(', ') : undefined
  const validMission = mission?.status === 'SIMULATION' && (Boolean(mission.nextDeparture) || activeHold?.mission.slug === mission.slug)
  const classAvailability = (item: Accommodation) => item.units.filter(unit =>
    unit.state === 'AVAILABLE' || (sameDeparture && unit.state === 'HELD_BY_YOU')).length
  const validDeparture = Boolean(departure && (departure.classes.some(item => item.available >= partySize) || sameDeparture))
  const validClass = Boolean(cabin?.layout && classAvailability(cabin) >= partySize)
  const furthest = !validMission ? 0 : !validDeparture ? 1 : !validClass ? 2 : sameClass && activeHold.passengerCount === partySize ? 4 : 3
  const awaiting = !receipt && slug.test(destination) && (catalog.state.status === 'loading' ||
    (requested >= 2 && validMission && schedule.state.status === 'loading') ||
    (requested >= 3 && validDeparture && !inventory.data && !inventory.error) ||
    (requested >= 4 && uuid.test(holdId) && !fallback && !previous.error && changed?.id !== holdId))
  const step = receipt ? 5 : awaiting ? requested : Math.min(requested, furthest)
  const expired = requested >= 4 && step === 3 && !activeHold &&
    (fallback?.status === 'EXPIRED' || seconds === 0 || Boolean(notice))
  const recoverExpired = uuid.test(holdId) && !receipt && !activeHold &&
    (fallback?.status === 'EXPIRED' || seconds === 0)
  const profileTimezone = profile.timezone ?? undefined

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    scrollport.current?.scrollTo({ top: 0, behavior: 'instant' })
    heading.current?.focus({ preventScroll: true })
  }, [step, destination])
  useEffect(() => { if (failure) alert.current?.focus() }, [failure])
  useEffect(() => { if (pendingChange) changePrompt.current?.focus() }, [pendingChange])
  useEffect(() => {
    if (!recoverExpired) return
    const next = new URLSearchParams(params)
    next.set('panel', 'reservation')
    next.set('step', steps[Math.min(step, 3)].id)
    next.delete('stage')
    next.delete('hold')
    next.delete('seat')
    next.set('recovery', 'expired')
    setParams(next, { replace: true })
  }, [params, recoverExpired, setParams, step])

  function update(patch: Record<string, string | null>, replace = false) {
    const next = new URLSearchParams(params)
    next.set('panel', 'reservation')
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    next.delete('stage')
    next.delete('recovery')
    setParams(next, { replace })
  }

  function move(next: number, patch: Record<string, string | null> = {}, replace = false) {
    setFailure('')
    setPendingChange(undefined)
    setReviewed(false)
    setMobileSummary(false)
    update({ ...patch, step: steps[next].id }, replace)
  }

  function commitSelection(field: string, value: string) {
    const ordered = ['mission', 'departure', 'travelClass', 'seat', 'hold']
    const patch: Record<string, string | null> = { [field]: value }
    for (const key of (field === 'party' ? ['seat', 'hold'] : ordered.slice(ordered.indexOf(field) + 1))) patch[key] = null
    if (activeHold && field === 'seat') patch.hold = activeHold.id
    setReviewed(false)
    setPendingChange(undefined)
    setFailure('')
    update(patch, true)
  }

  function choose(field: string, value: string) {
    if (params.get(field) === value) return
    if (busy || (!current.data && changed === undefined)) return
    const held = field === 'party' ? String(activeHold?.passengerCount) : field === 'mission' ? activeHold?.mission.slug
      : field === 'departure' ? activeHold?.departureId : activeHold?.travelClass.slug
    if (field !== 'seat' && activeHold && held !== value) setPendingChange({ field, value, context: params.toString() })
    else commitSelection(field, value)
  }

  function togglePosition(position: number) {
    if (positions.includes(position)) {
      choose('seat', positions.filter(item => item !== position).join(','))
    } else if (positions.length < partySize) {
      choose('seat', [...positions, position].join(','))
    } else if (partySize === 1) {
      choose('seat', String(position))
    } else {
      setFailure('Remove a selected accommodation before choosing another.')
    }
  }

  async function act(todo: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setFailure('')
    try { await todo() }
    catch (error) {
      if (alive.current) {
        setFailure(errorMessage(error))
        if (departure) inventory.retry()
      }
    } finally { if (alive.current) setBusy(false) }
  }

  async function release(id: string) {
    const url = reservationApi + '/holds/' + id
    const released = await protectedRequest<{ released: boolean }>(url, 'DELETE')
    if (!released.released) {
      const result = await protectedRequest<Reservation>(url)
      setChanged(result)
      move(5, { hold: id }, true)
      return false
    }
    setChanged(null)
    inventory.retry()
    return true
  }

  function advance() {
    if (step < 3) { move(step + 1); return }
    if (step === 3 && ownsUnit && activeHold) { move(4, { hold: activeHold.id }); return }
    if (step === 3 && units.length === partySize) {
      const context = [departureId, classSlug, ...positions].join('/')
      if (requestKey.current?.context !== context) requestKey.current = { context, id: crypto.randomUUID() }
      const requestId = requestKey.current.id
      void act(async () => {
        const hold = await protectedRequest<Reservation>(reservationApi + '/holds', 'POST', {
          departureId, travelClass: classSlug, position: positions[0], positions: partySize > 1 ? positions : undefined, requestId,
        })
        if (!alive.current) return
        setChanged(hold)
        setTravelerNames([])
        requestKey.current = null
        setNotice('')
        inventory.retry()
        move(4, { hold: hold.id, seat: positions.join(',') })
      })
      return
    }
    if (step !== 4 || !activeHold || !sameClass || !reviewed) return
    void act(async () => {
      const path = reservationApi + '/holds/' + activeHold.id
      try {
        const result = await protectedRequest<Reservation>(path + '/confirm', 'POST', {
          passengerReviewed: true, expectedPriceMinor: activeHold.amountMinor, expectedCurrency: activeHold.currency,
          travelerNames: activeHold.passengerCount > 1 ? travelerNames : undefined,
        })
        if (!alive.current) return
        setChanged(result)
        saveReservationDraft(profile.id)
        move(5, { hold: result.id }, true)
      } catch (error) {
        const result = await protectedRequest<Reservation>(path)
        if (!alive.current) return
        setChanged(result)
        setReviewed(false)
        throw error
      }
    })
  }

  function saveAndExit() {
    const draft = new URLSearchParams(params)
    draft.set('panel', 'reservation')
    draft.set('step', steps[step].id)
    saveReservationDraft(profile.id, draft)
    setParams({ panel: 'journeys' })
  }

  const selectionBusy = busy || (!current.data && changed === undefined)
  const namesReady = partySize === 1 || Array.from({ length: partySize - 1 }, (_, index) => travelerNames[index]?.trim()).every(Boolean)
  const disabled = selectionBusy || awaiting || Boolean(pendingChange) || (
    step === 0 ? !validMission : step === 1 ? !validDeparture : step === 2 ? !validClass
      : step === 3 ? units.length !== partySize : !reviewed || !sameClass || !namesReady)
  const guidance = selectionBusy || awaiting ? 'Checking availability…' : pendingChange ? 'Choose whether to release your hold.' :
    [missions.length && missions.every(item => !item.nextDeparture) ? 'Preview only. Choose another destination to book.' : 'Select one mission to continue.',
      'Select one departure to continue.', 'Select your preferred cabin and travel class.',
      partySize === 1 ? 'Select one accommodation.' : 'Select ' + partySize + ' distinct accommodations.',
      !namesReady ? 'Enter a name for each traveler.' : 'Check the review box to confirm.'][step]
  const primary = ['Continue to departure', 'Continue to cabin', 'Continue to accommodation',
    'Hold and review', 'Confirm simulated reservation'][step]
  const name = mission?.destination.name ?? missions[0]?.destination.name ?? receipt?.destination.name
  const summary = <Summary destinationSlug={destination} name={name} mission={mission} departure={departure} cabin={cabin}
    confirmed={receipt ?? (step === 4 ? activeHold : null)} readOnly={Boolean(receipt)} step={step}
    accommodation={accommodation} partySize={partySize} timezone={profileTimezone} edit={target => move(target)} />

  return <div className="od-workspace rw-workspace">
    <header className="rw-header">
      <Link className="wordmark" to="/dashboard" aria-label="ORVIA passenger dashboard">ORVIA<span>.</span></Link>
      {!receipt && <button type="button" className="rw-exit" disabled={busy}
        aria-describedby={activeHold ? 'rw-exit-hold' : undefined} onClick={saveAndExit}>Save and exit</button>}
      {activeHold && <span className="dx-sr" id="rw-exit-hold">Your hold keeps its original expiry when you leave.</span>}
    </header>
    <main className="rw-scrollport" ref={scrollport} tabIndex={0} aria-label="Reservation workspace">
      <div className="rw-shell">
        <nav aria-label="Reservation progress" className="rw-progress">
          <ol>{steps.map((item, index) => <li key={item.id} aria-current={step === index ? 'step' : undefined}
            data-complete={index < step}>
            {index < step && !receipt ? <button type="button" disabled={busy} onClick={() => move(index)}
              aria-label={item.short === item.label ? item.label : item.short + ' · ' + item.label}>
              <Check size={13} aria-hidden="true" /><span className="rw-step-full">{item.label}</span><span className="rw-step-short" aria-hidden="true">{item.short}</span>
            </button> : <span className="rw-step-label"><span className="rw-step-number">{index + 1}</span>
              <span className="rw-step-full">{item.label}</span><span className="rw-step-short" aria-hidden="true">{item.short}</span>
            </span>}
          </li>)}</ol>
        </nav>
        <div className="rw-grid">
          <div className="rw-stage">
            <div className="rw-stage-heading">
              <p className="dx-kicker">{receipt ? 'Reservation complete' : 'Step ' + (step + 1) + ' of ' + steps.length}</p>
              <h1 ref={heading} tabIndex={-1}>{steps[step].title}</h1>
            </div>
            <div className="rw-mobile-summary">
              <button type="button" className="rw-inline" aria-expanded={mobileSummary} aria-controls="rw-mobile-details"
                onClick={() => setMobileSummary(value => !value)}>{mobileSummary ? 'Hide journey summary' : 'Show journey summary'}</button>
              <div id="rw-mobile-details" hidden={!mobileSummary}>{summary}</div>
            </div>
            {failure && <p className="rv-error" ref={alert} tabIndex={-1} role="alert">{failure}</p>}
            {!receipt && (expired || notice || params.get('recovery') === 'expired') &&
              <p className="rw-notice" role="status">{notice || 'Your accommodation hold expired. Choose an available accommodation to continue.'}</p>}
            {current.error && !receipt && <p role="alert">{current.error} <button type="button" className="rw-inline" onClick={current.retry}>Retry hold</button></p>}
            {pendingChange && activeHold && <div className="rw-notice" role="status" ref={changePrompt} tabIndex={-1}>
              <p>Changing this selection will release {activeHold.travelers?.map(item => item.accommodation).join(', ') ?? activeHold.accommodation} and clear the hold.</p>
              <div className="rw-confirm-change">
                <button type="button" className="dx-chip" disabled={busy} onClick={() => { setPendingChange(undefined); heading.current?.focus() }}>Keep hold</button>
                <button type="button" className="dx-primary" disabled={busy} onClick={() => void act(async () => {
                  if (await release(activeHold.id)) commitSelection(pendingChange.field, pendingChange.value)
                })}>Release hold and change</button>
              </div>
            </div>}
            {awaiting ? <p role="status">Loading your journey…</p> : <>
              {step === 0 && <section aria-label="Mission selection" className="rw-stage-panel">
                {current.data?.partyLimit && <fieldset className="rw-count"><legend>Travelers</legend>
                  {Array.from({ length: partyLimit }, (_, index) => <label key={index}>
                    <input type="radio" name="party" value={index + 1} checked={partySize === index + 1}
                      disabled={selectionBusy} onChange={event => choose('party', event.target.value)} />
                    {index + 1}
                  </label>)}
                </fieldset>}
                {!slug.test(destination) ? <p>Choose a destination from the <Link to="/dashboard?panel=destinations">Destination Explorer</Link>.</p>
                  : catalog.state.status === 'error' ? <CatalogMessage status="error" reason={catalog.state.reason} retry={catalog.retry} label="missions" />
                  : missions.length === 0 ? <p>No missions are available for this destination.</p>
                  : <div className="rw-missions">{missions.map(item => <article key={item.slug} className="rw-mission"
                    data-concept={item.status === 'CONCEPT'}>
                    <div className="rw-mission-image">
                      <img src={destinationArtwork(item.destination.slug)} alt="" width="840" height="470" />
                      <span className="rw-image-label">{item.destination.name} · {item.status === 'CONCEPT' ? 'Future route study' : 'Simulated journey'}</span>
                    </div>
                    <div className="rw-mission-info">
                      <div><h2>{item.name}</h2><p>{item.spacecraft.name}{item.nextDeparture ? ' · ' + duration(item.nextDeparture.durationMinutes / 60) : ''}</p>
                        {item.status === 'CONCEPT' && <p>{item.description}</p>}</div>
                      {item.nextDeparture || activeHold?.mission.slug === item.slug
                        ? <label className="dx-chip rw-pick">
                          <input type="radio" name="mission" checked={missionSlug === item.slug} disabled={selectionBusy}
                            aria-label={'Select mission ' + item.name} onChange={() => choose('mission', item.slug)} />
                          {missionSlug === item.slug ? 'Selected mission' : 'Select mission'}
                        </label>
                        : <span className="rw-availability">{item.status === 'CONCEPT' ? 'Exploration concept · preview only' : 'No selectable departures'}</span>}
                    </div>
                  </article>)}</div>}
              </section>}
              {step === 1 && <section aria-label="Departure selection" className="rw-stage-panel">
                <p className="rw-context">{mission?.spacecraft.name} · Times shown in {profileTimezone ?? 'your local time zone'}</p>
                {schedule.state.status === 'error' ? <CatalogMessage status="error" reason={schedule.state.reason} retry={schedule.retry} label="departures" /> :
                  <div className="rw-options">{departures.length === 0 && <p>No scheduled departures.</p>}
                    {departures.map(item => <label key={item.id} className="rw-option">
                      <input type="radio" name="departure" checked={item.id === departureId} disabled={selectionBusy || (!item.classes.some(c => c.available >= partySize) && activeHold?.departureId !== item.id)}
                      onChange={() => choose('departure', item.id)} />
                      <strong>{localDate(item.departureAt, profileTimezone)}</strong>
                      <span>Arrive {localDate(item.arrivalAt, profileTimezone)}</span>
                      <small>{item.classes.some(c => c.available >= partySize)
                        ? item.classes.filter(c => c.available >= partySize).length + ' classes available'
                        : 'No class can accommodate this party'}</small>
                    </label>)}</div>}
              </section>}
              {step === 2 && <section aria-label="Cabin selection" className="rw-stage-panel">
                {inventory.error && <p role="alert">{inventory.error} <button type="button" className="rw-inline" onClick={inventory.retry}>Retry</button></p>}
                {!inventory.data && !inventory.error && <p role="status">Loading cabin availability…</p>}
                <div className="rw-options rw-class-options">{classes.map(item => {
                  const available = classAvailability(item)
                  return <label className="rw-option" key={item.travelClass.slug}>
                    <input type="radio" name="cabin" checked={item.travelClass.slug === classSlug}
                    disabled={selectionBusy || !item.layout || available < partySize}
                    onChange={() => choose('travelClass', item.travelClass.slug)} />
                    <strong>{item.travelClass.name}</strong><span>{money(item.amountMinor, item.currency)}</span>
                    <small>{available} available · {item.kind.toLowerCase()}</small>
                  </label>
                })}</div>
                <Cabinet cabin={cabin ?? classes[0]} />
              </section>}
              {step === 3 && cabin && <section aria-label="Accommodation selection" className="rw-stage-panel">
                <p className="rw-context" role="status">{units.length} of {partySize} accommodations selected</p>
                <UnitMap multiple={partySize > 1} key={departureId + classSlug} cabin={cabin} selected={positions} disabled={selectionBusy}
                  select={togglePosition} />
              </section>}
              {step === 4 && activeHold && <section aria-label="Passenger review" className="rw-stage-panel rw-review">
                <div className="rw-review-passenger"><div><p className="dx-kicker">Passenger</p>
                  <h2>{profile.firstName} {profile.lastName}</h2></div>
                  <span><ShieldCheck size={16} aria-hidden="true" /> Primary account holder</span></div>
                {activeHold.travelers && activeHold.travelers.length > 1 && <fieldset className="rw-traveler-details">
                  <legend>Additional travelers</legend>
                  {activeHold.travelers.slice(1).map((traveler, index) => <label key={traveler.position}>
                    Traveler {index + 2} · {traveler.accommodation}
                    <input type="text" maxLength={100} autoComplete="off" value={travelerNames[index] ?? ''}
                      onChange={event => {
                        const value = event.target.value
                        setTravelerNames(previous => {
                          const next = [...previous]
                          next[index] = value
                          return next
                        })
                        setReviewed(false)
                      }} />
                  </label>)}
                </fieldset>}
                <p>The quoted amount is simulated. Your accommodation is held until {utcDate(activeHold.expiresAt)}.</p>
                {activeHold.requirements.length > 0 && <details className="rw-disclosure">
                  <summary>Reservation conditions</summary><ul>{activeHold.requirements.map(text => <li key={text}>{text}</li>)}</ul>
                </details>}
                <label className="rv-profile"><input type="checkbox" checked={reviewed}
                  onChange={event => setReviewed(event.target.checked)} /> I reviewed the passenger name, itinerary and simulated total.</label>
              </section>}
              {receipt && <section aria-label="Reservation confirmation" className="rw-stage-panel rw-confirmation">
                <p className="dx-kicker"><Check size={17} aria-hidden="true" /> Confirmed</p>
                <strong className="rv-reference">{receipt.reference}</strong>
                <JourneyArtwork item={receipt} />
              {receipt.travelers && <ul className="rw-confirmed-travelers">{receipt.travelers.map(item =>
                <li key={item.position}>{item.name} · {item.accommodation}</li>)}</ul>}
                <p>Your simulated journey is saved in My Journeys.</p>
              </section>}
            </>}
          </div>
          <aside className="rw-summary" aria-label="Journey summary">
            <h2>Journey summary</h2>
            {summary}
          </aside>
        </div>
      </div>
    </main>
    <footer className="rw-footer">
      <div className="rw-footer-inner">
        {receipt ? <><Link className="dx-chip" to="/dashboard">Passenger dashboard</Link>
          <Link className="dx-chip" to={'/dashboard?panel=journeys&ticket=' + receipt.reference}>View ticket</Link>
          <Link className="dx-primary" to={'/dashboard?panel=journeys&reference=' + receipt.reference}>View My Journeys</Link></> : <>
          <button type="button" className="dx-chip rw-back" disabled={busy} onClick={() => {
            if (step > 0) move(step - 1)
            else setParams({panel: 'destinations', world: destination})
          }}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
          <div className="rw-footer-context">
            {disabled && <span role="status" id="rw-guidance">{guidance}</span>}
            {activeHold && <span className="rv-timer" role="timer" aria-label="Time remaining on accommodation hold">
              <Clock3 size={16} aria-hidden="true" />{activeHold.passengerCount > 1 ? activeHold.passengerCount + ' accommodations' : activeHold.accommodation} held · {seconds === null ? '…' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')}
            </span>}
            {step === 3 && accommodation && !ownsUnit && <span>{accommodation}{activeHold ? ' · replaces current hold' : ''}</span>}
          </div>
          <button type="button" className="dx-primary rw-continue" onClick={advance} aria-describedby={disabled ? "rw-guidance" : undefined} disabled={disabled}>
            {step === 3 && ownsUnit ? 'Continue to review' : step === 3 && activeHold ? 'Replace hold and review' : primary}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </>}
      </div>
    </footer>
  </div>
}
