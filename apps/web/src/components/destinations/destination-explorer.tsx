import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Circle, Clock3, Gauge, Info, Orbit, Rocket, Ruler, Thermometer, X,
} from 'lucide-react'
import { useSearchParams } from 'react-router'
import { categories, duration, number, type Destination } from './destination'
import { destinationArtwork, isScientificArtwork } from './destination-artwork'
import { localDate, money, useCatalog, type MissionCard, type Page } from './mission-catalog'
import MissionPlanner from './mission-planner'
import { reservationParams, reservationsEnabled } from '@/components/reservations/reservation-data'
import { CatalogSelector, CinematicHero, ComparisonPanel, FilterChips, MetricGrid, PassengerHeader, PremiumSearch } from '@/components/passenger/premium-catalog'
import { CatalogMessage, SpacecraftThumbnail } from './spacecraft-catalog'
import './destination-explorer.css'


const filters = [
  ['all', 'All destinations'], ['featured', 'Featured'], ['planets', 'Planets'],
  ['moons', 'Moons'], ['orbital', 'Orbital destinations'],
] as const
type Filter = (typeof filters)[number][0]

const photoCredits: Record<string, string> = {
  'earth-orbit': 'Apollo 17 photograph · NASA',
  moon: 'LRO mosaic · NASA Scientific Visualization Studio',
  mars: 'Viking mosaic · NASA/JPL-Caltech',
  mercury: 'MESSENGER enhanced-colour composite · NASA/JHUAPL/Carnegie Institution of Washington',
  venus: 'Magellan radar and elevation composite · NASA/JPL/USGS',
  jupiter: 'Voyager 2 processed-colour image · NASA/JPL/USGS',
  saturn: 'Cassini natural-colour composite · NASA/JPL/Space Science Institute',
  uranus: 'Voyager 2 photograph · NASA/JPL',
  neptune: 'Voyager 2 filtered-image composite · NASA/JPL',
}

function PlanetArt({ destination, small = false }: { destination: Destination; small?: boolean }) {
  const [failed, setFailed] = useState(false)
  const primary = destinationArtwork(destination.slug, small)
  const source = failed ? destination.photoPath : primary ?? destination.photoPath
  return source ? <img src={source} alt="" width={small ? 320 : 840} height={small ? 180 : 470}
    loading={small ? 'lazy' : 'eager'} decoding="async" onError={event => {
      if (source === destination.photoPath) event.currentTarget.style.visibility = 'hidden'
      else setFailed(true)
    }} /> : null
}

const gravity = (value: Destination['gravityMs2']) => value === null
  ? 'Unavailable' : `${value.toLocaleString(undefined, { maximumFractionDigits: 3 })} m/s²`

function SciencePanel({ destination, close }: { destination: Destination; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { if (element?.open) element.close() }
  }, [])
  return <dialog className="dx-science" ref={dialog} onCancel={event => { event.preventDefault(); close() }}
    aria-labelledby="dx-science-title">
    <header><div><p className="dx-kicker">Science and sources</p><h2 id="dx-science-title">{destination.name}</h2></div>
      <button type="button" className="dx-icon" aria-label="Close science and sources" onClick={close}><X size={19} aria-hidden="true" /></button>
    </header>
    {destination.photoPath && <figure><img src={destination.photoPath} alt={`Scientific reference for ${destination.name}`} />
      {photoCredits[destination.slug] && <figcaption>{photoCredits[destination.slug]}</figcaption>}</figure>}
    <dl className="dx-source-data">
      <div><dt>Distance basis</dt><dd>{destination.distanceBasis} · kilometres</dd></div>
      <div><dt>Gravity</dt><dd>{gravity(destination.gravityMs2)} · surface reference</dd></div>
      <div><dt>Atmosphere</dt><dd>{destination.atmosphere}</dd></div>
    </dl>
    <ul>{destination.scienceSources.map((url, index) => {
      const hostname = new URL(url).hostname
      return <li key={url}><a href={url} target="_blank" rel="noreferrer">Reference {index + 1} · {hostname}</a></li>
    })}</ul>
  </dialog>
}

function MissionFacts({ destination }: { destination: Destination }) {
  const { state, retry } = useCatalog<Page<MissionCard>>(`/api/missions?destination=${encodeURIComponent(destination.slug)}&limit=20`)
  if (state.status !== 'ready') return <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="mission overview" />
  const mission = state.data.items.find(item => item.nextDeparture) ?? state.data.items[0]
  if (!mission) return <p className="dx-mission-note" role="status">No mission is published for this destination.</p>
  const departure = mission.nextDeparture
  return <div className="dx-mission-strip">
    <div className="dx-assignment"><SpacecraftThumbnail slug={mission.spacecraft.slug} />
      <div><span className="dx-kicker"><Rocket size={15} aria-hidden="true" /> Assigned spacecraft</span><strong>{mission.spacecraft.name}</strong><span>{mission.name}</span></div>
    </div>
    <div><span className="dx-kicker"><Clock3 size={15} aria-hidden="true" /> Simulated journey</span>
      <strong>{duration(departure ? departure.durationMinutes / 60 : destination.simulatedDurationHours)}</strong>
      <span>{departure ? localDate(departure.departureAt) : mission.status === 'CONCEPT' ? 'Concept · no departures' : 'No departures open'}</span>
    </div>
    {departure && <div><span className="dx-kicker">Simulated price from</span><strong>{money(departure.startingPrice.priceMinor, departure.startingPrice.currency)}</strong></div>}
  </div>
}

function Comparison({ items, remove }: { items: Destination[]; remove: (slug: string) => void }) {
  if (!items.length) return null
  return <ComparisonPanel id="dx-compare-title" title="Destination comparison" note="Reference points differ. Journey durations are simulated.">{items.map(item => <article key={item.slug}>
      <h3>{item.name}</h3>
      <dl><dt>Gravity</dt><dd>{gravity(item.gravityMs2)}</dd><dt>Distance</dt>
        <dd>{number.format(item.referenceDistanceKm)} km · {item.distanceBasis}</dd>
        <dt>Duration</dt><dd>{duration(item.simulatedDurationHours)}</dd></dl>
      <button type="button" className="dx-chip" onClick={() => remove(item.slug)}>Remove {item.name}</button>
    </article>)}
  </ComparisonPanel>
}

function matchesFilter(item: Destination, filter: Filter) {
  switch (filter) {
    case 'featured': return item.featured
    case 'planets': return ['TERRESTRIAL', 'GAS_GIANT', 'ICE_GIANT'].includes(item.category)
    case 'moons': return item.category === 'MOON'
    case 'orbital': return item.category === 'ORBIT' || item.category === 'STATION'
    default: return true
  }
}

export default function DestinationExplorer() {
  const { state, retry } = useCatalog<Page<Destination>>('/api/destinations?limit=50')
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [comparison, setComparison] = useState<string[]>([])
  const [science, setScience] = useState(false)
  const explore = useRef<HTMLButtonElement>(null)
  const scienceButton = useRef<HTMLButtonElement>(null)
  const items = state.status === 'ready' ? state.data.items : []
  const plan = items.find(item => item.slug === params.get('destination'))
  const selected = plan ?? items.find(item => item.slug === params.get('world')) ?? items.find(item => item.slug === 'earth-orbit') ?? items[0]
  const term = query.trim().toLocaleLowerCase()
  const visible = items.filter(item => matchesFilter(item, filter) &&
    (!term || `${item.name} ${categories[item.category]}`.toLocaleLowerCase().includes(term)))
  const compared = comparison.flatMap(slug => items.filter(item => item.slug === slug))

  function choose(slug: string, planner = false) {
    const next = new URLSearchParams(params)
    if (slug !== params.get('world') || !planner) {
      for (const key of ['destination', 'mission', 'departure', 'travelClass', 'stage', 'hold']) next.delete(key)
    }
    next.set('world', slug)
    if (planner) next.set('destination', slug)
    setParams(next)
  }

  function compare(slug: string) {
    setComparison(saved => saved.includes(slug) ? saved.filter(item => item !== slug) : saved.length < 3 ? [...saved, slug] : saved)
  }

  return <section className="de-explorer dx-explorer" aria-labelledby="dx-title">
    <PassengerHeader id="dx-title" title="Destination explorer"
      description="Discover real worlds and the fictional missions they inspire."
      eyebrow={<><Orbit size={16} aria-hidden="true" /> Solar system catalog</>} />
    {state.status !== 'ready' ? <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="destinations" /> : <>
      <div className="dx-toolbar">
        <PremiumSearch id="dx-search" listId="dx-results" label="Search destinations" placeholder="Search destinations"
          query={query} change={setQuery} first={visible[0]?.slug} select={choose} />
        <FilterChips label="Filter destinations" options={filters} selected={filter} change={setFilter} />
      </div>
      {!items.length && <p role="status">The public destination catalog is empty.</p>}
      <div className="dx-layout">
        <CatalogSelector title="Destinations" searchId="dx-search" listId="dx-results" selected={selected?.slug} select={choose}
          empty="No destinations match. Try another search or category."
          items={visible.map(item => ({ slug: item.slug, title: item.name, detail: categories[item.category],
            scientific: isScientificArtwork(item.slug), artwork: <PlanetArt destination={item} small /> }))} />
        {selected && <section className="dx-spotlight" aria-labelledby="dx-world-title">
          <CinematicHero id="dx-world-title" title={selected.name}
            variant={isScientificArtwork(selected.slug) ? 'dx-scientific-art' : ''}
            image={<PlanetArt key={selected.slug} destination={selected} />}
            eyebrow={categories[selected.category] + (selected.status === 'CONCEPT' ? ' · Mission concept' : ' · Simulated mission')}
            caption={isScientificArtwork(selected.slug) ? 'Scientific reference image' : 'Cinematic concept illustration'} />
          <div className="dx-world-content">
            <p>{selected.description}</p>
            <div className="dx-actions">
              <button ref={explore} className="dx-primary" type="button" onClick={() => {
                if (reservationsEnabled) setParams(reservationParams(selected.slug))
                else if (plan?.slug === selected.slug) document.getElementById('mc-title')?.focus()
                else choose(selected.slug, true)
              }}>Explore missions <ArrowRight size={16} aria-hidden="true" /></button>
              <button className="dx-chip" type="button" aria-pressed={comparison.includes(selected.slug)}
                disabled={!comparison.includes(selected.slug) && comparison.length === 3} onClick={() => compare(selected.slug)}>Compare {selected.name}</button>
              <button ref={scienceButton} type="button" className="dx-icon" title="Science and sources" aria-label="Science and sources" onClick={() => setScience(true)}><Info size={19} aria-hidden="true" /></button>
            </div>
            <MetricGrid items={[
              { label: selected.category === 'ORBIT' ? 'Earth radius' : 'Radius', icon: <Circle aria-hidden="true" />, value: selected.radiusKm === null ? 'Unavailable' : `${number.format(selected.radiusKm)} km` },
              { label: 'Gravity', icon: <Gauge aria-hidden="true" />, value: gravity(selected.gravityMs2) },
              { label: 'Temperature', icon: <Thermometer aria-hidden="true" />, value: selected.temperature },
              { label: 'Reference distance', icon: <Ruler aria-hidden="true" />, value: <>{number.format(selected.referenceDistanceKm)} km<small>{selected.distanceBasis}</small></> },
            ]} />
            <MissionFacts key={selected.slug} destination={selected} />
          </div>
        </section>}
      </div>
      {selected && science && <SciencePanel destination={selected} close={() => {
        setScience(false)
        requestAnimationFrame(() => scienceButton.current?.focus())
      }} />}
      {plan && !reservationsEnabled && <MissionPlanner key={plan.slug} destination={plan.slug} name={plan.name} close={() => {
        choose(plan.slug)
        explore.current?.focus()
      }} />}
      <Comparison items={compared} remove={slug => { compare(slug); explore.current?.focus() }} />
    </>}
  </section>
}
