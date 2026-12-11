import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Minus, Plus, RotateCcw } from 'lucide-react'
import { readPublic } from '@/lib/auth'
import { categories, duration, number, type Category, type Destination } from './destination'
import './destination-explorer.css'

const SolarSystem = lazy(() => import('./solar-system'))

type Catalog = { items: Destination[]; total: number }
type CatalogState = { status: 'loading' | 'error' } | { status: 'ready'; catalog: Catalog }

const mediaCredits: Record<string, string> = {
  '/media/explorer/earth-photo.webp': 'Apollo 17 photograph · NASA',
  '/media/explorer/moon-map.webp': 'LRO scientific mosaic · NASA’s Scientific Visualization Studio',
  '/media/explorer/mars-photo.webp': 'Viking Orbiter mosaic · NASA/JPL-Caltech',
  '/media/explorer/mercury-photo.webp': 'MESSENGER enhanced-color composite · NASA/Johns Hopkins University Applied Physics Laboratory/Carnegie Institution of Washington',
  '/media/explorer/venus-photo.webp': 'Magellan radar and elevation visualization · NASA/JPL/USGS',
  '/media/explorer/jupiter-photo.webp': 'Voyager 2 processed-color image · NASA/JPL/USGS',
  '/media/explorer/saturn-photo.webp': 'Cassini natural-color composite · NASA/JPL/Space Science Institute',
  '/media/explorer/uranus-photo.webp': 'Voyager 2 photograph · NASA/JPL',
  '/media/explorer/neptune-photo.webp': 'Voyager 2 filtered-image composite · NASA/JPL',
}

class ViewportBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
}

function DestinationImage({ destination }: { destination: Destination }) {
  const [failed, setFailed] = useState(false)
  if (!destination.photoPath || failed) {
    return <div className="de-image-placeholder">
      <span>{failed ? 'Reference image unavailable' : 'Reference imagery pending'}</span>
    </div>
  }
  return <figure className="de-figure">
    <img src={destination.photoPath} alt={`Scientific reference image of ${destination.name === 'Earth Orbit' ? 'Earth' : destination.name}`}
      loading="lazy" decoding="async" onError={() => setFailed(true)} />
    {mediaCredits[destination.photoPath] && <figcaption>{mediaCredits[destination.photoPath]}</figcaption>}
  </figure>
}

function Comparison({ items, onRemove }: { items: Destination[]; onRemove: (slug: string) => void }) {
  if (!items.length) return null
  return <section className="de-comparison" aria-labelledby="de-comparison-title">
    <h2 id="de-comparison-title">Destination comparison</h2>
    <p>Reference distances use different origins. Journey durations are fictional.</p>
    <div className="de-compare-grid">
      {items.map(item => <div key={item.slug} className="de-compare-item">
        <h3>{item.name}</h3>
        <dl>
          <dt>Category</dt><dd>{categories[item.category]}</dd>
          <dt>Gravity reference</dt><dd>{item.gravityMs2 === null ? 'Unavailable' : `${number.format(item.gravityMs2)} m/s²`}</dd>
          <dt>Reference distance</dt><dd>{number.format(item.referenceDistanceKm)} km<br />{item.distanceBasis}</dd>
          <dt>Simulated duration</dt><dd>{duration(item.simulatedDurationHours)}</dd>
        </dl>
        <button type="button" className="od-button de-button" onClick={() => onRemove(item.slug)}>Remove {item.name}</button>
      </div>)}
    </div>
  </section>
}

export default function DestinationExplorer() {
  const reduced = Boolean(useReducedMotion())
  const [state, setState] = useState<CatalogState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [show3D, setShow3D] = useState(false)
  const [available, setAvailable] = useState(hasWebGL)
  const [paused, setPaused] = useState(false)
  const [reset, setReset] = useState(0)
  const [zoom, setZoom] = useState(0)
  const [rotate, setRotate] = useState(0)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | ''>('')
  const [featuredOnly, setFeaturedOnly] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState('earth-orbit')
  const [compare, setCompare] = useState<string[]>([])
  const [plan, setPlan] = useState<Destination | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const planHeading = useRef<HTMLHeadingElement>(null)
  const selectButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const request = new AbortController()
    readPublic<Catalog>('/api/destinations?limit=50', request.signal)
      .then(catalog => {
        if (!request.signal.aborted) setState({ status: 'ready', catalog })
      })
      .catch(() => {
        if (!request.signal.aborted) setState({ status: 'error' })
      })
    return () => request.abort()
  }, [attempt])

  useEffect(() => {
    if (plan) planHeading.current?.focus()
  }, [plan])

  const items = state.status === 'ready' ? state.catalog.items : []
  const filtered = items.filter(item =>
    (!category || item.category === category)
    && (!featuredOnly || item.featured)
    && item.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const selected = items.find(item => item.slug === selectedSlug) ?? items[0]
  const compared = compare.flatMap(slug => items.filter(item => item.slug === slug))

  function toggleCompare(slug: string) {
    setCompare(existing => existing.includes(slug)
      ? existing.filter(value => value !== slug)
      : existing.length < 3 ? [...existing, slug] : existing)
  }

  return <section className="de-explorer" aria-labelledby="de-title">
    <header className="de-intro">
      <div>
        <h1 id="de-title" ref={heading} tabIndex={-1}>Destination explorer</h1>
        <p>Explore the solar system and choose a destination for a simulated mission.</p>
      </div>
      {available && items.length > 0 && <button type="button" className="od-button de-button"
        aria-pressed={show3D} onClick={() => setShow3D(value => !value)}>
        3D view
      </button>}
    </header>

    {state.status === 'loading' && <p role="status">Loading destinations…</p>}
    {state.status === 'error' && <div className="de-notice">
      <p role="alert">The destination catalog is unavailable.</p>
      <button type="button" className="od-button de-button" onClick={() => {
        setState({ status: 'loading' })
        setAttempt(value => value + 1)
      }}>Try again</button>
    </div>}
    {state.status === 'ready' && !items.length && <p role="status">No destinations are available in the catalog.</p>}

    {items.length > 0 && <>
      {show3D && available && <section className="de-orbit" aria-label="Solar system viewport">
        <div className="de-viewport" aria-hidden="true">
          <ViewportBoundary onError={() => setAvailable(false)}>
            <Suspense fallback={<p>Loading 3D view…</p>}>
              <SolarSystem destinations={items} selected={selected?.slug ?? ''} onSelect={slug => {
                setSelectedSlug(slug)
                setPlan(null)
              }}
                onUnavailable={() => setAvailable(false)} paused={paused || reduced} reduced={reduced} reset={reset} zoom={zoom} rotate={rotate} />
            </Suspense>
          </ViewportBoundary>
        </div>
        <div className="de-orbit-footer">
          <p>Drag to rotate or use the viewport controls. Sizes, distances and orbital speeds are adjusted for viewing. The other 3D worlds use illustrative surfaces. Earth map by NASA/Goddard Space Flight Center Scientific Visualization Studio. Moon map by NASA’s Scientific Visualization Studio.</p>
          <div className="de-tools" role="group" aria-label="Viewport controls">
            <button type="button" className="od-button de-button" aria-label="Zoom in" onClick={() => setZoom(value => value - 1)}><Plus aria-hidden="true" /></button>
            <button type="button" className="od-button de-button" aria-label="Zoom out" onClick={() => setZoom(value => value + 1)}><Minus aria-hidden="true" /></button>
            <button type="button" className="od-button de-button" aria-label="Rotate left" onClick={() => setRotate(value => value - 1)}><ArrowLeft aria-hidden="true" /></button>
            <button type="button" className="od-button de-button" aria-label="Rotate right" onClick={() => setRotate(value => value + 1)}><ArrowRight aria-hidden="true" /></button>
            <button type="button" className="od-button de-button" onClick={() => setReset(value => value + 1)}><RotateCcw aria-hidden="true" /> Reset view</button>
            {reduced ? <span>Reduced motion</span> : <button type="button" className="od-button de-button" onClick={() => setPaused(value => !value)}>
              {paused ? 'Resume animation' : 'Pause animation'}
            </button>}
          </div>
        </div>
      </section>}
      {!available && <p className="de-notice" role="status">3D rendering is unavailable. All destinations and controls for comparison and selection are available in the list.</p>}

      <div className="de-catalog">
        <section className="de-navigation" aria-labelledby="de-nav-title">
          <h2 id="de-nav-title">Destinations</h2>
          <label htmlFor="de-search">Search by name</label>
          <input id="de-search" type="search" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
          <label htmlFor="de-category">Category</label>
          <select id="de-category" value={category} onChange={event => setCategory(event.target.value as Category | '')}>
            <option value="">All categories</option>
            {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <label className="de-featured"><input type="checkbox" checked={featuredOnly} onChange={event => setFeaturedOnly(event.target.checked)} /> Featured only</label>
          <p role="status" className="de-count">{filtered.length} {filtered.length === 1 ? 'destination' : 'destinations'}</p>
          {filtered.length ? <ul className="de-results">
            {filtered.map(item => <li key={item.slug}>
              <button type="button" aria-pressed={selected?.slug === item.slug} onClick={() => {
                setSelectedSlug(item.slug)
                setPlan(null)
              }}>
                <span>{item.name}<small>{categories[item.category]}</small></span>
                <ArrowRight aria-hidden="true" />
              </button>
            </li>)}
          </ul> : <p>No destinations match these filters.</p>}
          {state.status === 'ready' && state.catalog.total > items.length && <p>Showing the first {items.length} catalog entries.</p>}
        </section>

        {selected && <section className="de-detail" aria-labelledby="de-detail-title">
          <DestinationImage key={selected.slug} destination={selected} />
          <div className="de-detail-copy">
            <span className="de-category">{categories[selected.category]} · {selected.status === 'SIMULATION' ? 'Simulation concept' : 'In concept'}</span>
            <h2 id="de-detail-title">{selected.name}</h2>
            <p>{selected.description}</p>
            <h3>Scientific reference</h3>
            <dl className="de-facts">
              <div><dt>{selected.category === 'ORBIT' ? 'Earth radius reference' : 'Radius reference'}</dt><dd>{selected.radiusKm === null ? 'Unavailable' : `${number.format(selected.radiusKm)} km`}</dd></div>
              <div><dt>Gravity reference</dt><dd>{selected.gravityMs2 === null ? 'Unavailable' : `${number.format(selected.gravityMs2)} m/s²`}</dd></div>
              <div><dt>Atmosphere</dt><dd>{selected.atmosphere}</dd></div>
              <div><dt>Temperature</dt><dd>{selected.temperature}</dd></div>
              <div><dt>Reference distance</dt><dd>{number.format(selected.referenceDistanceKm)} km<small>{selected.distanceBasis}</small></dd></div>
            </dl>
            <p className="de-source">{selected.scienceSources.map((url, index) => <a key={index} href={url}>Scientific source {index + 1}</a>)}</p>
            <h3>Simulated journey</h3>
            <p><strong>{duration(selected.simulatedDurationHours)}</strong> fictional travel duration. Experiences are planned simulation concepts.</p>
            <ul className="de-experiences">{selected.experiences.map((item, index) => <li key={index}>{item}</li>)}</ul>
            <div className="de-actions">
              <button ref={selectButton} type="button" className="od-button od-primary de-button" onClick={() => setPlan(selected)}>
                Select {selected.name} <ArrowRight aria-hidden="true" />
              </button>
              <button type="button" className="od-button de-button" aria-pressed={compare.includes(selected.slug)}
                disabled={!compare.includes(selected.slug) && compare.length >= 3}
                onClick={() => toggleCompare(selected.slug)}>Compare {selected.name}</button>
              {compare.length >= 3 && <small>Remove one destination to compare another.</small>}
            </div>
          </div>
        </section>}
      </div>

      {plan && <section className="de-plan" aria-labelledby="de-plan-title">
        <h2 id="de-plan-title" ref={planHeading} tabIndex={-1}>Mission planning preview</h2>
        <p>{plan.name} is selected for this preview. Mission and spacecraft selection are planned for a future module.</p>
        <button type="button" className="od-button de-button" onClick={() => {
          setPlan(null)
          selectButton.current?.focus()
        }}>Back to destination details</button>
      </section>}

      <Comparison items={compared} onRemove={slug => {
        toggleCompare(slug)
        selectButton.current?.focus()
      }} />
    </>}
  </section>
}
