import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { reservationParams, reservationsEnabled } from '@/components/reservations/reservation-data'
import { readPublic } from '@/lib/auth'
import { CatalogSelector, CinematicHero, ComparisonPanel, FilterChips, MetricGrid, PassengerHeader, PremiumSearch } from '@/components/passenger/premium-catalog'
import { ArrowRight, Armchair, Antenna, BatteryCharging, Flame, HeartPulse, Orbit, Rocket, Shield, Users, UserRound } from 'lucide-react'
import { useCatalog, type CatalogFailure, type MissionCard, type Page, type Spacecraft, type SpacecraftDetail } from './mission-catalog'
import './missions.css'

const spacecraftArtwork: Record<string, string> = {
  'aura-01': 'AURA-01 pressurized capsule with two solar arrays above an orange Earth sunrise',
  'selene-02': 'SELENE-02 lunar transfer vehicle with gold insulation and solar arrays above the Moon',
  'ares-03': 'ARES-03 metallic expedition vehicle above the red Martian terrain',
  'helios-04': 'HELIOS-04 thermal-shielded observation craft against orange planetary clouds',
  'infinity-05': 'INFINITY-05 modular expedition vehicle with solar arrays and a dish antenna in orange light',
}

function SpacecraftArtwork({ craft, priority = false }: { craft: Spacecraft; priority?: boolean }) {
  const [failed, setFailed] = useState(false)
  const alt = Object.hasOwn(spacecraftArtwork, craft.slug) ? spacecraftArtwork[craft.slug] : undefined
  const source = `/media/spacecraft/${craft.slug}`
  return alt && !failed
    ? <img className="mc-craft-image" src={`${source}-836.webp`}
        srcSet={`${source}-836.webp 836w, ${source}-1672.webp 1672w`}
        sizes="(max-width: 900px) calc(100vw - 36px), (max-width: 1139px) calc(100vw - 320px), (max-width: 1520px) 57vw, 1100px"
        width={1672} height={941} alt={alt} loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined} decoding="async"
        onError={() => setFailed(true)} />
    : <div className="mc-craft-image mc-craft-placeholder" role="img" aria-label={`${craft.name} concept image unavailable`}>
        <Rocket aria-hidden="true" size={32} />
      </div>
}

export function SpacecraftThumbnail({ slug }: { slug: string }) {
  const [failed, setFailed] = useState(false)
  return !failed && Object.hasOwn(spacecraftArtwork, slug)
    ? <img className="de-thumbnail" src={`/media/spacecraft/${slug}-320.webp`} alt="" width={64} height={40} loading="lazy" onError={() => setFailed(true)} />
    : <Rocket className="de-thumbnail" aria-hidden="true" />
}

export function CatalogMessage({ status, retry, label, reason }: {
  status: 'loading' | 'error'; retry: () => void; label: string; reason?: CatalogFailure
}) {
  const detail = reason === 'missing' ? 'This selection may have changed. Choose another item or retry.'
    : reason === 'rate-limit' ? 'The catalog is temporarily busy. Wait a moment before retrying.'
    : reason === 'network' ? 'Check your connection and try again.'
    : 'Try again to request the latest catalog data.'
  return status === 'loading' ? <p role="status">Loading {label}…</p> : <div className="de-notice">
    <p role="alert">Could not load {label}. {detail}</p>
    <button type="button" className="od-button de-button" onClick={retry}>Try again</button>
  </div>
}

export function CatalogPagination({ page, limit, total, select }: { page: number; limit: number; total: number; select: (page: number) => void }) {
  if (page === 1 && total <= limit) return null
  return <div className="de-actions" role="group" aria-label="Catalog pages">
    <button className="od-button de-button" type="button" disabled={page <= 1} onClick={() => select(page - 1)}>Previous page</button>
    <span aria-live="polite">Page {page}</span>
    <button className="od-button de-button" type="button" disabled={page * limit >= total} onClick={() => select(page + 1)}>Next page</button>
  </div>
}

export function SpacecraftProfile({ slug }: { slug: string }) {
  const { state, retry } = useCatalog<SpacecraftDetail>('/api/spacecraft/' + encodeURIComponent(slug))
  if (state.status !== 'ready') return <CatalogMessage status={state.status} reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="spacecraft details" />
  const craft = state.data
  return <article className="mc-card mc-craft">
    <SpacecraftArtwork key={craft.slug} craft={craft} />
    <p className="de-eyebrow">Fictional aerospace concept · {craft.category}</p>
    <h3>{craft.name}</h3>
    <MetricGrid items={[
      { icon: <Users aria-hidden="true" />, label: 'Passengers', value: craft.passengerCapacity },
      { icon: <UserRound aria-hidden="true" />, label: 'Crew', value: craft.crewCapacity },
      ...technicalMetrics(craft),
    ]} />
    <TechDisclosure craft={craft} />
    <details>
      <summary>Cabin facilities</summary>
      <dl className="mc-facts">{craft.facilities.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.detail}</dd></div>)}</dl>
    </details>
    <details>
      <summary>Compatible missions</summary>
      {craft.missions.length ? <ul>{craft.missions.map(item => <li key={item.slug}>{item.name} · {item.destination.name}</li>)}</ul> : <p>No missions in the catalog.</p>}
    </details>
  </article>
}

type FleetFilter = 'all' | 'orbital' | 'lunar' | 'interplanetary' | 'deep'
const fleetFilters: readonly (readonly [FleetFilter, string])[] = [
  ['all', 'All spacecraft'], ['orbital', 'Orbital'], ['lunar', 'Lunar'],
  ['interplanetary', 'Interplanetary'], ['deep', 'Deep space'],
]

function classification(category: string): FleetFilter {
  const value = category.toLowerCase()
  if (value.includes('earth orbital')) return 'orbital'
  if (value.includes('lunar')) return 'lunar'
  if (value.includes('outer solar system')) return 'deep'
  if (value.includes('mars') || value.includes('inner solar system')) return 'interplanetary'
  return 'all'
}

function technicalMetrics(craft: SpacecraftDetail) {
  const spec = (label: string) => craft.specifications.find(row => row.label === label)?.detail
  const facility = (label: string) => craft.facilities.find(row => row.label === label)?.detail
  return [
    { icon: <Flame aria-hidden="true" />, label: 'Propulsion', value: spec('Propulsion') ?? 'Unpublished' },
    { icon: <BatteryCharging aria-hidden="true" />, label: 'Power systems', value: spec('Power') ?? 'Unpublished' },
    { icon: <Antenna aria-hidden="true" />, label: 'Communications', value: spec('Communications') ?? 'Unpublished' },
    { icon: <Shield aria-hidden="true" />, label: 'Thermal protection', value: spec('Thermal protection') ?? spec('Structure') ?? 'Unpublished' },
    { icon: <HeartPulse aria-hidden="true" />, label: 'Life support', value: facility('Life support') ?? 'Unpublished' },
    { icon: <Armchair aria-hidden="true" />, label: 'Cabin configuration', value: facility('Accommodation') ?? 'Unpublished' },
  ]
}

function TechDisclosure({ craft }: { craft: SpacecraftDetail }) {
  return <details className="dx-details">
    <summary>Technical details and safety concepts</summary>
    <dl className="dx-records">{craft.specifications.map(item =>
      <div key={item.label}><dt>{item.label}</dt><dd>{item.detail}</dd></div>)}</dl>
  </details>
}

function destinationsFor(missions: { destination: { name: string } }[]) {
  return [...new Set(missions.map(mission => mission.destination.name))]
}

function MissionLinks({ missions }: { missions: MissionCard[] }) {
  const [params] = useSearchParams()
  return <ul className="dx-fleet-missions">
    {missions.map(mission => {
      const next = reservationsEnabled ? reservationParams(mission.destination.slug, mission.slug) : new URLSearchParams(params)
      if (!reservationsEnabled) next.set('panel', 'destinations')
      next.set('destination', mission.destination.slug)
      next.set('world', mission.destination.slug)
      next.set('mission', mission.slug)
      for (const key of ['departure', 'travelClass', 'stage']) next.delete(key)
      return <li key={mission.slug}>
        <Link to={`/dashboard?${next}`}>
          <span><strong>{mission.name}</strong><small>{mission.destination.name}</small></span>
          <span className="dx-tag">{mission.nextDeparture ? 'Simulated dates' : mission.status === 'CONCEPT' ? 'Concept' : 'Unavailable'}</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </li>
    })}
  </ul>
}

function FleetSpotlight({ craft, missions, availabilityKnown, compared, canCompare, toggleCompare }: {
  craft: Spacecraft; missions: MissionCard[]; availabilityKnown: boolean;
  compared: boolean; canCompare: boolean; toggleCompare: () => void
}) {
  const { state, retry } = useCatalog<SpacecraftDetail>('/api/spacecraft/' + encodeURIComponent(craft.slug))
  const [showMissions, setShowMissions] = useState(false)
  const missionTitle = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (showMissions) missionTitle.current?.focus() }, [showMissions])
  const detail = state.status === 'ready' ? state.data : undefined
  const destinations = destinationsFor(detail?.missions ?? missions)
  return <article className="dx-spotlight" aria-labelledby="fleet-craft-title">
    <CinematicHero id="fleet-craft-title" title={craft.name} eyebrow={craft.category}
      image={<SpacecraftArtwork craft={craft} priority />} variant="dx-fleet-art" caption="Fictional spacecraft concept" />
    <div className="dx-world-content">
      <p>{craft.description}</p>
      <div className="dx-actions">
        <button type="button" className="dx-primary" aria-expanded={showMissions} aria-controls="fleet-missions"
          onClick={() => setShowMissions(value => !value)}>Explore missions <ArrowRight size={16} aria-hidden="true" /></button>
        <button type="button" className="dx-chip" aria-pressed={compared} disabled={!canCompare && !compared}
          onClick={toggleCompare}>Compare {craft.name}</button>
      </div>
      <MetricGrid className="dx-fleet-summary" items={[
        { icon: <Users aria-hidden="true" />, label: 'Passengers', value: craft.passengerCapacity },
        { icon: <UserRound aria-hidden="true" />, label: 'Crew', value: craft.crewCapacity },
        { icon: <Orbit aria-hidden="true" />, label: 'Destinations', value: destinations.join(', ') || (availabilityKnown ? 'None published' : 'Unavailable') },
      ]} />
      <section id="fleet-missions" hidden={!showMissions}>
        <h3 id="fleet-mission-title" ref={missionTitle} tabIndex={-1}>Missions aboard {craft.name}</h3>
        {missions.length ? <MissionLinks missions={missions} /> :
          <p role="status">{availabilityKnown ? 'No passenger missions are published for this spacecraft.' : 'Mission availability is currently unavailable.'}</p>}
      </section>
      {detail ? <>
        <section className="dx-spec-section" aria-labelledby="fleet-spec-title">
          <h3 id="fleet-spec-title">Technical specifications</h3>
          <MetricGrid items={technicalMetrics(detail)} />
          <TechDisclosure craft={detail} />
        </section>
        <details className="dx-details dx-cabin">
          <summary><Armchair size={17} aria-hidden="true" /> Cabin experience</summary>
          <dl className="dx-records">{detail.facilities.map(item =>
            <div key={item.label}><dt>{item.label}</dt><dd>{item.detail}</dd></div>)}</dl>
          <p>Cabin imagery and interactive layouts are planned for a future passenger preview.</p>
        </details>
      </> : <CatalogMessage status={state.status === 'error' ? 'error' : 'loading'}
        reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="spacecraft specifications" />}
    </div>
  </article>
}

function SupportedClasses({ missionSlugs }: { missionSlugs: string[] }) {
  const key = missionSlugs.join(',')
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{ key: string; values: string[] | null }>()
  const request = key + ':' + attempt
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    Promise.all(key.split(',').map(slug => readPublic<{ name: string }[]>(
      `/api/missions/${encodeURIComponent(slug)}/classes`, controller.signal,
    ))).then(
      values => { if (!controller.signal.aborted) setResult({ key: request, values: [...new Set(values.flatMap(list => list.map(row => row.name)))] }) },
      () => { if (!controller.signal.aborted) setResult({ key: request, values: null }) },
    )
    return () => controller.abort()
  }, [key, request])
  if (!key) return 'None published'
  if (result?.key !== request) return <span role="status">Loading classes…</span>
  if (!result.values) return <button type="button" className="dx-chip" onClick={() => retry(value => value + 1)}>Retry classes</button>
  return result.values.join(', ') || 'None published'
}

function FleetComparisonCard({ craft, remove }: { craft: Spacecraft; remove: () => void }) {
  const { state, retry } = useCatalog<SpacecraftDetail>('/api/spacecraft/' + encodeURIComponent(craft.slug))
  const detail = state.status === 'ready' ? state.data : undefined
  return <article className="dx-fleet-compare">
    <SpacecraftThumbnail slug={craft.slug} /><h3>{craft.name}</h3>
    <p>{craft.category}</p>
    <dl className="dx-records">
      <div><dt>Capacity</dt><dd>{craft.passengerCapacity} passengers · {craft.crewCapacity} crew</dd></div>
      {detail && <>
        <div><dt>Destinations</dt><dd>{destinationsFor(detail.missions).join(', ') || 'None published'}</dd></div>
        <div><dt>Propulsion</dt><dd>{detail.specifications.find(item => item.label === 'Propulsion')?.detail ?? 'Unpublished'}</dd></div>
        <div><dt>Cabin facilities</dt><dd>{detail.facilities.map(item => item.label).join(', ') || 'Unpublished'}</dd></div>
        <div><dt>Supported classes</dt><dd><SupportedClasses missionSlugs={detail.missions.map(item => item.slug)} /></dd></div>
      </>}
    </dl>
    {!detail && <CatalogMessage status={state.status === 'error' ? 'error' : 'loading'}
      reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="comparison details" />}
    <button type="button" className="dx-chip" onClick={remove}>Remove {craft.name}</button>
  </article>
}

export default function SpacecraftCatalog() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FleetFilter>('all')
  const [comparison, setComparison] = useState<string[]>([])
  const comparisonTitle = useRef<HTMLDivElement>(null)
  const { state, retry } = useCatalog<Page<Spacecraft>>('/api/spacecraft?limit=50')
  const missionCatalog = useCatalog<Page<MissionCard>>('/api/missions?limit=50')
  const items = state.status === 'ready' ? state.data.items : []
  const missionItems = missionCatalog.state.status === 'ready' ? missionCatalog.state.data.items : []
  const missionsFor = (slug: string) => missionItems.filter(mission => mission.spacecraft.slug === slug)
  const term = query.trim().toLocaleLowerCase()
  const visible = items.filter(craft => {
    if (filter !== 'all' && classification(craft.category) !== filter) return false
    const matches = [craft.name, craft.category, craft.description,
      ...missionsFor(craft.slug).flatMap(mission => [mission.name, mission.destination.name, mission.description])]
    return matches.some(value => value.toLocaleLowerCase().includes(term))
  })
  const selected = visible.find(craft => craft.slug === params.get('craft')) ?? visible[0]
  const compared = comparison.flatMap(slug => items.filter(craft => craft.slug === slug))
  function select(slug: string) {
    const next = new URLSearchParams(params)
    next.set('craft', slug)
    setParams(next)
  }
  function toggleComparison(slug: string) {
    setComparison(items => items.includes(slug) ? items.filter(item => item !== slug) :
      items.length < 3 ? [...items, slug] : items)
  }

  return <section className="de-explorer dx-explorer dx-fleet" aria-labelledby="mc-fleet-title">
    <PassengerHeader id="mc-fleet-title" title="Spacecraft Fleet" eyebrow={<><Rocket size={16} aria-hidden="true" /> ORVIA fleet</>}
      description="Explore the fictional spacecraft, mission profiles, and cabin concepts behind ORVIA." />
    {state.status !== 'ready' ? <CatalogMessage status={state.status}
      reason={state.status === 'error' ? state.reason : undefined} retry={retry} label="spacecraft" /> : <>
      <div className="dx-toolbar">
        <PremiumSearch id="fleet-search" listId="fleet-results" label="Search spacecraft"
          placeholder="Search spacecraft, destinations or missions" query={query} change={setQuery} first={visible[0]?.slug} select={select} />
        <FilterChips label="Filter spacecraft" options={fleetFilters} selected={filter} change={setFilter} />
        {compared.length > 0 && <button type="button" className="dx-chip"
          onClick={() => comparisonTitle.current?.focus()}>View comparison ({compared.length})</button>}
      </div>
      {missionCatalog.state.status === 'error' && <CatalogMessage status="error" reason={missionCatalog.state.reason}
        retry={missionCatalog.retry} label="fleet mission availability" />}
      <div className="dx-layout">
        <CatalogSelector title="Fleet catalog" searchId="fleet-search" listId="fleet-results"
          empty="No spacecraft match. Try another term or filter." selected={selected?.slug} select={select}
          items={visible.map(craft => {
            const missions = missionsFor(craft.slug)
            const availability = missionCatalog.state.status !== 'ready' ? 'Schedules unavailable'
              : missions.some(mission => mission.nextDeparture) ? 'Simulated dates'
              : missions.length ? 'Mission preview' : 'No published missions'
            return { slug: craft.slug, title: craft.name, detail: <>{craft.category}<span className="dx-fleet-status">{availability}</span></>,
              artwork: <SpacecraftThumbnail slug={craft.slug} /> }
          })} />
        {selected && <FleetSpotlight key={selected.slug} craft={selected} missions={missionsFor(selected.slug)}
          availabilityKnown={missionCatalog.state.status === 'ready'} compared={comparison.includes(selected.slug)}
          canCompare={comparison.length < 3} toggleCompare={() => toggleComparison(selected.slug)} />}
      </div>
      <span className="dx-sr" role="status">{compared.length} spacecraft selected for comparison</span>
      {compared.length > 0 && <div ref={comparisonTitle} tabIndex={-1}>
        <ComparisonPanel id="fleet-compare-title" title="Spacecraft comparison" note="Simulated capacities and mission configurations.">
          {compared.map(craft => <FleetComparisonCard key={craft.slug} craft={craft} remove={() => {
            toggleComparison(craft.slug)
            if (compared.length > 1) comparisonTitle.current?.focus()
            else document.querySelector<HTMLButtonElement>('.dx-fleet .dx-actions button[aria-pressed]')?.focus()
          }} />)}
        </ComparisonPanel>
      </div>}
    </>}
  </section>
}
