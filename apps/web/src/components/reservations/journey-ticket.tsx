import { useRef, useState } from 'react'
import { Armchair, CalendarDays, CircleCheck, CircleX, Crosshair, Orbit, Sparkle, Ticket as TicketIcon, UserRound, type LucideIcon } from 'lucide-react'
import { money, utcDate } from '@/components/destinations/mission-catalog'
import type { Reservation } from './reservation-data'
import './journey-ticket.css'

type Traveler = { name: string | null; accommodation: string; position: number }

function Field({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return <div className="ot-field">
    <dt><Icon aria-hidden="true" strokeWidth={1.55} />{label}</dt>
    <dd>{value}</dd>
  </div>
}

const departureFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

function Ticket({ item, traveler }: { item: Reservation; traveler: Traveler }) {
  const cancelled = item.status === 'CANCELLED'
  const StatusIcon = cancelled ? CircleX : CircleCheck
  const departure = departureFormat.format(new Date(item.departureAt)) + ' UTC'
  const passenger = <Field icon={UserRound} label="Passenger" value={traveler.name ?? ''} />
  const assignment = <Field icon={Armchair} label={item.kind} value={traveler.accommodation} />
  const date = <Field icon={CalendarDays} label="Departure" value={departure} />
  return <article className="ot-ticket" aria-label={'Simulation ticket for ' + traveler.name}>
    <header className="ot-head">
      <b><span>ORVIA</span></b>
      <span><Orbit aria-hidden="true" /> Passenger ticket</span>
      <span>Passenger stub</span>
    </header>
    <div className="ot-main">
      {cancelled && <span className="ot-watermark" aria-hidden="true">CANCELLED</span>}
      <div className="ot-route">
        {/* Every route in the current mission catalog departs from Earth. */}
        <strong className="eyebrow">EARTH</strong>
        <span aria-hidden="true"><i /><i /><i /></span>
        <strong className="eyebrow">{item.destination.name.toUpperCase()}</strong>
      </div>
      <dl className="ot-primary" data-long={(traveler.name?.length ?? 0) > 24}>
        {passenger}
        <Field icon={Crosshair} label="Mission" value={item.mission.name} />
        <Field icon={Orbit} label="Spacecraft" value={item.spacecraft.name} />
        {assignment}
      </dl>
      <dl className="ot-secondary">
        {date}
        <Field icon={Sparkle} label="Travel class" value={item.travelClass.name} />
        <Field icon={TicketIcon} label="Reservation reference" value={item.reference ?? ''} />
      </dl>
    </div>
    <div className="ot-stub">
      <div className="ot-status" data-cancelled={cancelled}>
        <strong><StatusIcon aria-hidden="true" />{cancelled ? 'CANCELLED' : 'CONFIRMED'}</strong>
      </div>
      <dl>{passenger}{assignment}{date}</dl>
      <div className="ot-decoration">
        <div className="ot-stripes" aria-hidden="true" />
        Decorative only · Non-scannable
      </div>
    </div>
    <div className="ot-perforation" aria-hidden="true" />
    <footer>SIMULATION ONLY — NOT VALID FOR BOARDING</footer>
  </article>
}

function useTicketExport(item: Reservation, passengerName: string) {
  const people = item.travelers ?? [{ name: passengerName, accommodation: item.accommodation, position: item.position }]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function exportTickets(indices: number[], print = false) {
    setError(false)
    setBusy(true)
    try {
      const { exportItinerary } = await import('./ticket-pdf')
      await exportItinerary(item, indices.map(i => people[i]), print)
    } catch {
      setError(true)
    } finally { setBusy(false) }
  }
  return { people, busy, error, exportTickets }
}

export function CancelledTicketActions({ item, passengerName, view }: {
  item: Reservation; passengerName: string; view: (index: number) => void
}) {
  const { people, busy, error, exportTickets } = useTicketExport(item, passengerName)
  const [index, setIndex] = useState(0)
  return <div className="rv-record-actions">
    {people.length > 1 && <label>Passenger
      <select value={index} onChange={event => setIndex(Number(event.target.value))}>
        {people.map((person, i) => <option key={person.position} value={i}>{person.name} · {person.accommodation}</option>)}
      </select>
    </label>}
    <div className="rv-row">
      <button type="button" className="dx-chip" onClick={() => view(index)}>View cancelled ticket</button>
      <button type="button" className="rv-text-action" disabled={busy} onClick={() => void exportTickets([index])}>Download cancelled ticket PDF</button>
      <button type="button" className="rv-text-action" disabled={busy} onClick={() => void exportTickets([index], true)}>Print cancelled ticket</button>
      {people.length > 1 && <button type="button" className="rv-text-action" disabled={busy}
        onClick={() => void exportTickets(people.map((_, i) => i))}>Download all tickets</button>}
    </div>
    {busy && <p role="status">Preparing tickets…</p>}
    {error && <p role="alert">Ticket export failed. Please try again.</p>}
  </div>
}

export function JourneyTicket({ item, passengerName, initialTraveler = 0 }: {
  item: Reservation; passengerName: string; initialTraveler?: number
}) {
  const { people, busy, error, exportTickets } = useTicketExport(item, passengerName)
  const [selected, select] = useState(Number.isInteger(initialTraveler) && people[initialTraveler] ? initialTraveler : 0)
  const preview = useRef<HTMLDivElement>(null)
  function viewTraveler(index: number) {
    select(index)
    requestAnimationFrame(() => {
      preview.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    })
  }
  return <section className="ot-view" aria-label="Passenger tickets">
    <div className="rv-row">
      <h1>{item.status === 'CANCELLED' ? 'Cancelled tickets' : 'Passenger tickets'}</h1>
      {people.length > 1 && <button type="button" className="dx-chip" disabled={busy}
        onClick={() => void exportTickets(people.map((_, i) => i))}>Download all tickets</button>}
    </div>
    <p>Simulated reservation total · {money(item.amountMinor, item.currency)}</p>
    <div className="ot-people">
      {people.map((person, i) => <div key={person.position} className="ot-person" data-active={selected === i}>
        <strong>{person.name} · {person.accommodation}</strong>
        <div role="group" aria-label={'Tickets for ' + person.name}>
          <label><input type="radio" name="traveler-ticket" checked={selected === i} onChange={() => viewTraveler(i)} />View ticket</label>
          <button type="button" disabled={busy} onClick={() => void exportTickets([i])}>Download ticket PDF</button>
          <button type="button" disabled={busy} onClick={() => void exportTickets([i], true)}>Print ticket</button>
        </div>
      </div>)}
    </div>
    {busy && <p role="status">Preparing tickets…</p>}
    {error && <p role="alert">Ticket export failed. Check your connection and try again.</p>}
    <div ref={preview} className="ot-preview" aria-live="polite"><Ticket item={item} traveler={people[selected]} /></div>
    <p>{item.confirmedAt && 'Confirmed on ' + utcDate(item.confirmedAt)}
      {item.cancelledAt && ' · Cancelled on ' + utcDate(item.cancelledAt)}</p>
  </section>
}
