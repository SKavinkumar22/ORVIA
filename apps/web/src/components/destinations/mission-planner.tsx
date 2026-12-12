import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { duration } from './destination'
import {
  localDate, money, useCatalog, utcDate,
  type Departure, type MissionCard, type MissionDetail, type Page, type Stop, type TravelClass,
} from './mission-catalog'
import { CatalogMessage, CatalogPagination, SpacecraftProfile, SpacecraftThumbnail } from './spacecraft-catalog'
import './missions.css'

type Choice = { mission?: string; departure?: string; travelClass?: string }
const choiceKeys = ['mission', 'departure', 'travelClass'] as const

function displayDuration(minutes: number) {
  return minutes < 60 ? `${minutes} min` : duration(minutes / 60)
}

function Itinerary({ base }: { base: string }) {
  const { state, retry } = useCatalog<Stop[]>(base + '/itinerary')
  return <details className="mc-card">
    <summary>Mission itinerary</summary>
    {state.status === 'ready' ? state.data.length
      ? <ol>{state.data.map(stop => <li key={stop.position}><strong>{stop.title}</strong><p>{stop.detail}</p></li>)}</ol>
      : <p>No itinerary published.</p>
      : <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="mission itinerary" />}
  </details>
}

function DepartureSchedule({ base, chosen, select }: { base: string; chosen?: string; select: (id: string) => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page) })
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const { state, retry } = useCatalog<Page<Departure>>(`${base}/departures?${params}`)
  return <section className="mc-stack" aria-labelledby="mc-departures-title">
    <h3 id="mc-departures-title">Departure schedule</h3>
    <div className="mc-filters">
      <label>From date (UTC)<input type="date" value={from} max={to || undefined} onChange={event => { setFrom(event.target.value); setPage(1) }} /></label>
      <label>To date (UTC)<input type="date" value={to} min={from || undefined} onChange={event => { setTo(event.target.value); setPage(1) }} /></label>
    </div>
    {state.status === 'ready' ? <>
      {state.data.items.length > 0 ? <div className="mc-grid">
        {state.data.items.map(row => <article key={row.id} className="mc-card">
          <time dateTime={row.departureAt}>{utcDate(row.departureAt)}</time>
          <p>{localDate(row.departureAt)} · your local time</p>
          <p>Arrival <time dateTime={row.arrivalAt}>{utcDate(row.arrivalAt)}</time></p>
          <p>{displayDuration(row.durationMinutes)} · {row.available ? 'Simulated spaces available' : row.status === 'CANCELLED' ? 'Cancelled' : 'Unavailable'}</p>
          <label className="od-button de-button"><input type="radio" name="schedule" disabled={!row.available}
            checked={chosen === row.id} onChange={() => select(row.id)} />Choose {utcDate(row.departureAt)}</label>
        </article>)}
      </div> : <p role="status">No departures match these dates.</p>}
      <CatalogPagination {...state.data} select={setPage} />
    </> : <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="departure schedule" />}
  </section>
}

function ClassCard({ travelClass, currency, active, select }: {
  travelClass: TravelClass; currency: string; active: boolean; select: () => void
}) {
  return <article className="mc-card">
    <h4>{travelClass.name}</h4>
    <p>{money(travelClass.priceMinor, currency)} simulated per passenger</p>
    <p>{travelClass.available ? `${travelClass.available} simulated spaces` : 'Unavailable'}</p>
    <dl className="mc-facts">
      {[
        ['Accommodation', travelClass.accommodation], ['Privacy', travelClass.privacy], ['Observation', travelClass.observation],
        ['Hospitality', travelClass.hospitality], ['Concierge', travelClass.concierge], ['Storage', travelClass.storage],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <label className="od-button de-button"><input type="radio" name="fare" disabled={!travelClass.available}
      checked={active} onChange={select} />Choose {travelClass.name}</label>
  </article>
}

function JourneySummary({ mission, departure, travelClass, handoff, reservation }: {
  mission: MissionDetail; departure: Departure; travelClass: TravelClass
  handoff: () => void; reservation: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [travelClass.slug, reservation])
  return <section className="mc-card mc-summary" aria-labelledby="mc-summary-title">
    <h3 id="mc-summary-title" tabIndex={-1} ref={heading}>{reservation ? 'Reservation preview' : 'Journey summary'}</h3>
    <dl className="de-facts">
      <div><dt>Destination</dt><dd>{mission.destination.name}</dd></div>
      <div><dt>Mission</dt><dd>{mission.name}</dd></div>
      <div><dt>Departure</dt><dd><time dateTime={departure.departureAt}>{utcDate(departure.departureAt)}</time>{localDate(departure.departureAt)} · local</dd></div>
      <div><dt>Estimated arrival</dt><dd><time dateTime={departure.arrivalAt}>{utcDate(departure.arrivalAt)}</time></dd></div>
      <div><dt>Spacecraft</dt><dd>{mission.spacecraft.name}</dd></div>
      <div><dt>Travel class</dt><dd>{travelClass.name}</dd></div>
      <div><dt>Simulated price per passenger</dt><dd>{money(travelClass.priceMinor, departure.currency)}</dd></div>
      <div><dt>Simulated duration</dt><dd>{displayDuration(departure.durationMinutes)}</dd></div>
    </dl>
    {(mission.requirements.length > 0 || departure.requirements.length > 0) && <div>
      <h4>Simulated eligibility requirements</h4>
      <ul>{[...mission.requirements, ...departure.requirements].map((item, index) => <li key={`${item.code}-${index}`}>{item.detail}</li>)}</ul>
    </div>}
    <p>ORVIA is a fictional travel simulation. This itinerary and its prices are illustrative.</p>
    {!reservation && <button type="button" className="od-button od-primary de-button" onClick={handoff}>
      Continue to reservation preview
    </button>}
  </section>
}

function SelectedDeparture({ base, mission, id, chosen, select, handoff, reservation }: {
  base: string; mission: MissionDetail; id: string; chosen?: string; select: (value: string) => void
  handoff: () => void; reservation: boolean
}) {
  const { state, retry } = useCatalog<Page<Departure>>(`${base}/departures?departureId=${encodeURIComponent(id)}`)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [state.status, id])
  if (state.status !== 'ready') return <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="selected departure" />
  const row = state.data.items[0]
  if (!row?.available) return <p role="status">This departure is no longer available. Choose another date.</p>
  const travelClass = row.classes.find(item => item.slug === chosen && item.available > 0)
  return <div className="mc-stack">
    {!reservation && <>
      <section className="mc-stack" aria-labelledby="mc-assignment-title">
        <h3 id="mc-assignment-title" ref={heading} tabIndex={-1}>Assigned spacecraft</h3>
        <SpacecraftProfile slug={mission.spacecraft.slug} />
      </section>
      <section className="mc-stack" aria-labelledby="mc-classes-title">
        <h3 id="mc-classes-title">Travel classes</h3>
        <div className="mc-grid">{row.classes.map(item => <ClassCard key={item.slug} travelClass={item} currency={row.currency}
          active={chosen === item.slug} select={() => select(item.slug)} />)}</div>
      </section>
    </>}
    {chosen && !travelClass && <p role="status">The selected class is unavailable for this departure.</p>}
    {travelClass && <JourneySummary mission={mission} departure={row} travelClass={travelClass} handoff={handoff} reservation={reservation} />}
  </div>
}

function SelectedMission({ destination, choice, update, handoff, reservation }: {
  destination: string; choice: Choice; update: (choice: Choice) => void
  handoff: () => void; reservation: boolean
}) {
  const base = '/api/missions/' + encodeURIComponent(choice.mission ?? '')
  const { state, retry } = useCatalog<MissionDetail>(base)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (!choice.departure) heading.current?.focus() }, [state.status, choice.departure])
  if (state.status !== 'ready') return <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="mission details" />
  const mission = state.data
  if (mission.destination.slug !== destination) return <p role="alert">This mission does not serve the selected destination.</p>
  return <div className="mc-stack">
    {!reservation && <>
      <h3 tabIndex={-1} ref={heading}>{mission.name}</h3>
      <p>{mission.description}</p>
      <Itinerary base={base} />
      <DepartureSchedule base={base} chosen={choice.departure} select={departure => update({ mission: choice.mission, departure })} />
    </>}
    {choice.departure && <SelectedDeparture key={choice.departure} base={base} mission={mission} id={choice.departure}
      chosen={choice.travelClass} select={travelClass => update({ ...choice, travelClass })} handoff={handoff} reservation={reservation} />}
  </div>
}

export default function MissionPlanner({ destination, name, close }: { destination: string; name: string; close: () => void }) {
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const choice: Choice = { mission: params.get('mission') ?? undefined, departure: params.get('departure') ?? undefined, travelClass: params.get('travelClass') ?? undefined }
  const reservation = params.get('stage') === 'reservation' && Boolean(choice.mission && choice.departure && choice.travelClass)
  const currentStep = reservation ? 4 : choice.travelClass ? 3 : choice.departure ? 2 : choice.mission ? 1 : 0
  const request = new URLSearchParams({ destination, page: String(page) })
  const { state, retry } = useCatalog<Page<MissionCard>>('/api/missions?' + request.toString())
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [destination])

  function update(next: Choice) {
    const query = new URLSearchParams(params)
    query.delete('stage')
    query.delete('hold')
    for (const key of choiceKeys) {
      const value = next[key]
      if (value) query.set(key, value)
      else query.delete(key)
    }
    setParams(query)
  }

  function showReservation() {
    const next = new URLSearchParams(params)
    next.set('stage', 'reservation')
    setParams(next)
  }

  return <section className="de-plan mc-planner" aria-labelledby="mc-title">
    <h2 id="mc-title" tabIndex={-1} ref={heading}>{name} · Mission planning</h2>
    <ol className="mc-progress" aria-label="Journey progress">
      {['Mission', 'Departure', 'Spacecraft & class', 'Summary', 'Reservation preview'].map((label, index) =>
        <li key={label} aria-current={index === currentStep ? 'step' : undefined} data-complete={index < currentStep}>
          <span aria-hidden="true">{index + 1}</span>{label}
        </li>,
      )}
    </ol>
    <div className="de-actions">
      <button type="button" className="od-button de-button" onClick={close}>Back to destination details</button>
      {reservation && <button type="button" className="od-button de-button" onClick={() => update(choice)}>Back to journey selections</button>}
    </div>
    {!reservation && (state.status === 'ready' ? <>
      {state.data.items.length ? <div className="mc-grid">{state.data.items.map(item => <article key={item.slug} className="mc-card">
        <h3>{item.name}</h3>
        <p>{item.description}</p>
        <div className="mc-assignment"><SpacecraftThumbnail slug={item.spacecraft.slug} /><p>{item.spacecraft.name} · {item.status === 'SIMULATION' ? 'Simulation' : 'Concept only'}</p></div>
        {item.nextDeparture ? <p>{displayDuration(item.nextDeparture.durationMinutes)} · from {money(item.nextDeparture.startingPrice.priceMinor, item.nextDeparture.startingPrice.currency)}<br />
          Next simulated departure {utcDate(item.nextDeparture.departureAt)}</p> : <p>No selectable departures.</p>}
        <label className="od-button de-button"><input type="radio" name="route" checked={choice.mission === item.slug}
          onChange={() => update({ mission: item.slug })} />Explore {item.name}</label>
      </article>)}</div> : <p role="status">No matching missions are published for this destination.</p>}
      <CatalogPagination {...state.data} select={setPage} />
    </> : <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="missions" />)}
    {choice.mission && <SelectedMission key={choice.mission} destination={destination} choice={choice} update={update}
      handoff={showReservation} reservation={reservation} />}
  </section>
}
