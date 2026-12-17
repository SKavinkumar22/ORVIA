import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage, protectedRequest } from '@/lib/auth'
import type { AdminRecord } from '@/lib/administration'

type Mode = 'destination-create' | 'destination-update' | 'spacecraft' | 'travel-class' | 'mission' | 'departure'
type Field = { key: string; label: string; kind?: 'textarea' | 'select'; options?: string[]; hint?: string }
type CatalogueList = { items: AdminRecord[] }

const fields: Record<Mode, Field[]> = {
  'destination-create': [
    { key: 'slug', label: 'Destination slug' }, { key: 'name', label: 'Name' },
    { key: 'category', label: 'Category', kind: 'select', options: ['ORBIT', 'MOON', 'TERRESTRIAL', 'GAS_GIANT', 'ICE_GIANT', 'STATION'] },
    { key: 'description', label: 'Description', kind: 'textarea' }, { key: 'radiusKm', label: 'Radius (km)' },
    { key: 'gravityMs2', label: 'Gravity (m/s²)' }, { key: 'atmosphere', label: 'Atmosphere' },
    { key: 'temperature', label: 'Temperature' }, { key: 'referenceDistanceKm', label: 'Reference distance (km)' },
    { key: 'distanceBasis', label: 'Distance basis' }, { key: 'scienceSources', label: 'HTTPS science sources', kind: 'textarea', hint: 'One URL per line' },
    { key: 'photoPath', label: 'Photo path' }, { key: 'texturePath', label: 'Texture path' },
    { key: 'simulatedDurationHours', label: 'Simulated duration (hours)' },
    { key: 'experiences', label: 'Experiences', kind: 'textarea', hint: 'One experience per line' },
    { key: 'status', label: 'Status', kind: 'select', options: ['CONCEPT', 'SIMULATION'] },
    { key: 'featured', label: 'Featured', kind: 'select', options: ['false', 'true'] },
  ],
  'destination-update': [
    { key: 'slug', label: 'Destination slug' },
    { key: 'status', label: 'Status', kind: 'select', options: ['CONCEPT', 'SIMULATION'] },
    { key: 'featured', label: 'Featured', kind: 'select', options: ['false', 'true'] },
  ],
  spacecraft: [
    { key: 'slug', label: 'Spacecraft slug' }, { key: 'name', label: 'Name' },
    { key: 'category', label: 'Category' }, { key: 'description', label: 'Description', kind: 'textarea' },
    { key: 'passengerCapacity', label: 'Passenger capacity' }, { key: 'crewCapacity', label: 'Crew capacity' },
    { key: 'specifications', label: 'Specifications', kind: 'textarea', hint: 'One label | detail entry per line' },
    { key: 'facilities', label: 'Facilities', kind: 'textarea', hint: 'One label | detail entry per line' },
  ],
  'travel-class': [
    { key: 'slug', label: 'Travel-class slug' }, { key: 'name', label: 'Name' }, { key: 'rank', label: 'Rank' },
    { key: 'accommodation', label: 'Accommodation', kind: 'textarea' }, { key: 'privacy', label: 'Privacy', kind: 'textarea' },
    { key: 'observation', label: 'Observation', kind: 'textarea' }, { key: 'hospitality', label: 'Hospitality', kind: 'textarea' },
    { key: 'concierge', label: 'Concierge', kind: 'textarea' }, { key: 'storage', label: 'Storage', kind: 'textarea' },
  ],
  mission: [
    { key: 'slug', label: 'Mission slug' }, { key: 'name', label: 'Name' },
    { key: 'description', label: 'Description', kind: 'textarea' }, { key: 'destination', label: 'Destination slug' },
    { key: 'spacecraft', label: 'Spacecraft slug' }, { key: 'status', label: 'Status', kind: 'select', options: ['CONCEPT', 'SIMULATION', 'ARCHIVED'] },
    { key: 'itinerary', label: 'Itinerary', kind: 'textarea', hint: 'One title | detail entry per line' },
    { key: 'requirements', label: 'Requirements', kind: 'textarea', hint: 'One code | detail entry per line' },
    { key: 'classes', label: 'Class compatibility', kind: 'textarea', hint: 'One travel-class slug | accommodation entry per line' },
  ],
  departure: [
    { key: 'slug', label: 'Mission slug' }, { key: 'departureId', label: 'Departure ID (blank to schedule new)' },
    { key: 'departureAt', label: 'Departure time (UTC)', hint: 'Choose a UTC date and time' },
    { key: 'durationMinutes', label: 'Duration (minutes)' },
    { key: 'status', label: 'Status', kind: 'select', options: ['SCHEDULED', 'UNAVAILABLE', 'CANCELLED'] },
    { key: 'currency', label: 'Currency code' },
    { key: 'inventory', label: 'Class inventory', kind: 'textarea', hint: 'One travel-class slug | capacity | price in minor units per line' },
    { key: 'requirements', label: 'Departure requirements', kind: 'textarea', hint: 'One code | detail entry per line' },
  ],
}

const labels: Record<Mode, string> = {
  'destination-create': 'Create destination', 'destination-update': 'Update destination status',
  spacecraft: 'Spacecraft configuration', 'travel-class': 'Travel-class configuration',
  mission: 'Create or update mission', departure: 'Schedule or update departure',
}

function lines(value = '') {
  return value.split('\n').map((line) => line.trim()).filter(Boolean)
}

function pairs(value = '', columns = 2) {
  return lines(value).map((line) => {
    const values = line.split('|').map((part) => part.trim())
    if (values.length !== columns || values.some((part) => !part)) throw new Error('Each row needs exactly ' + columns + ' non-empty fields separated by |.')
    return values
  })
}

function payload(mode: Mode, values: Record<string, string>) {
  if (mode === 'destination-create') return {
    ...values,
    photoPath: values.photoPath || undefined,
    texturePath: values.texturePath || undefined,
    radiusKm: values.radiusKm ? Number(values.radiusKm) : null,
    gravityMs2: values.gravityMs2 ? Number(values.gravityMs2) : null,
    referenceDistanceKm: Number(values.referenceDistanceKm),
    simulatedDurationHours: Number(values.simulatedDurationHours),
    scienceSources: lines(values.scienceSources),
    experiences: lines(values.experiences),
    featured: values.featured === 'true',
  }
  if (mode === 'destination-update') return {
    status: values.status,
    featured: values.featured === 'true',
  }
  if (mode === 'spacecraft') return {
    name: values.name, category: values.category, description: values.description,
    passengerCapacity: Number(values.passengerCapacity), crewCapacity: Number(values.crewCapacity),
    specifications: pairs(values.specifications).map(([label, detail]) => ({ label, detail })),
    facilities: pairs(values.facilities).map(([label, detail]) => ({ label, detail })),
  }
  if (mode === 'travel-class') return {
    name: values.name, rank: Number(values.rank), accommodation: values.accommodation,
    privacy: values.privacy, observation: values.observation, hospitality: values.hospitality,
    concierge: values.concierge, storage: values.storage,
  }
  if (mode === 'mission') return {
    name: values.name, description: values.description, destination: values.destination,
    spacecraft: values.spacecraft, status: values.status,
    itinerary: pairs(values.itinerary).map(([title, detail]) => ({ title, detail })),
    requirements: pairs(values.requirements).map(([code, detail]) => ({ code, detail })),
    classes: pairs(values.classes).map(([travelClass, accommodation]) => ({ travelClass, accommodation })),
  }
  const date = new Date(values.departureAt + 'Z')
  if (!Number.isFinite(date.getTime())) throw new Error('Select a valid departure date and time.')
  return {
    departureAt: date.toISOString(), durationMinutes: Number(values.durationMinutes), status: values.status,
    currency: values.currency.toUpperCase(),
    inventory: lines(values.inventory).map((line) => {
      const [travelClass, capacity, priceMinor, ...rest] = line.split('|').map((part) => part.trim())
      if (!travelClass || !capacity || !priceMinor || rest.length) throw new Error('Inventory rows need travel-class slug | capacity | price in minor units.')
      return { travelClass, capacity: Number(capacity), priceMinor }
    }),
    requirements: pairs(values.requirements).map(([code, detail]) => ({ code, detail })),
  }
}

export function AdminCatalogueManagement({ onChanged }: { onChanged: () => void }) {
  const [mode, setMode] = useState<Mode>('destination-create')
  const [values, setValues] = useState<Record<string, string>>({})
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [catalogues, setCatalogues] = useState<Record<string, AdminRecord[]>>({})
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([
      protectedRequest<CatalogueList>('/api/destinations/admin/catalog?limit=50'),
      protectedRequest<CatalogueList>('/api/admin/missions?limit=50'),
      protectedRequest<CatalogueList>('/api/spacecraft?limit=50'),
      protectedRequest<CatalogueList>('/api/travel-classes?limit=50'),
    ]).then(([destinations, missions, spacecraft, classes]) => {
      if (live) setCatalogues({ destinations: destinations.items, missions: missions.items, spacecraft: spacecraft.items, classes: classes.items })
    }).catch((failure: unknown) => {
      if (live) setError(errorMessage(failure))
    })
    return () => { live = false }
  }, [revision])

  function changeMode(value: Mode) {
    setMode(value)
    setValues({})
    setConfirmed(false)
    setError('')
    setMessage('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !confirmed) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const body = payload(mode, values)
      if (mode === 'destination-create') {
        await protectedRequest('/api/destinations', 'POST', body)
      } else if (mode === 'destination-update') {
        await protectedRequest(`/api/destinations/${encodeURIComponent(values.slug)}`, 'PATCH', body)
      } else if (mode === 'spacecraft') {
        await protectedRequest(`/api/admin/spacecraft/${encodeURIComponent(values.slug)}`, 'PUT', body)
      } else if (mode === 'travel-class') {
        await protectedRequest(`/api/admin/travel-classes/${encodeURIComponent(values.slug)}`, 'PUT', body)
      } else if (mode === 'mission') {
        await protectedRequest(`/api/admin/missions/${encodeURIComponent(values.slug)}`, 'PUT', body)
      } else {
        const path = `/api/admin/missions/${encodeURIComponent(values.slug)}/departures`
        if (values.departureId) await protectedRequest(`${path}/${encodeURIComponent(values.departureId)}`, 'PUT', body)
        else await protectedRequest(path, 'POST', body)
      }
      setMessage('Catalogue change saved and audited.')
      setConfirmed(false)
      setRevision((value) => value + 1)
      onChanged()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <section className="oaw-surface oaw-catalogue" aria-labelledby="catalogue-title">
    <div className="oaw-section-heading"><h2 id="catalogue-title">Catalogue configuration</h2><span>ADMIN only</span></div>
    <label>Configuration area
      <select disabled={busy} value={mode} onChange={(event) => changeMode(event.target.value as Mode)}>
        {(Object.keys(labels) as Mode[]).map((key) => <option value={key} key={key}>{labels[key]}</option>)}
      </select>
    </label>
    {error && <p className="oaw-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <form className="oaw-catalogue-form" onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy} className="oaw-fieldset">
      {fields[mode].map((field) => <label key={field.key}>{field.label}
        {field.kind === 'select'
          ? <select required value={values[field.key] ?? ''} onChange={(event) => { setValues((current) => ({ ...current, [field.key]: event.target.value })); setConfirmed(false) }}>
              <option value="">Select</option>{field.options?.map((option) => <option key={option} value={option}>{option.replaceAll('_', ' ')}</option>)}
            </select>
          : field.kind === 'textarea'
            ? <textarea required={!['scienceSources', 'experiences', 'specifications', 'facilities', 'itinerary', 'requirements', 'classes'].includes(field.key)} maxLength={4000} value={values[field.key] ?? ''} placeholder={field.hint} onChange={(event) => { setValues((current) => ({ ...current, [field.key]: event.target.value })); setConfirmed(false) }} />
            : <input required={!['photoPath', 'texturePath', 'radiusKm', 'gravityMs2', 'departureId'].includes(field.key)} type={field.key === 'departureAt' ? 'datetime-local' : ['radiusKm', 'gravityMs2', 'referenceDistanceKm', 'simulatedDurationHours', 'passengerCapacity', 'crewCapacity', 'rank', 'durationMinutes'].includes(field.key) ? 'number' : 'text'} min={field.key === 'departureAt' ? undefined : '0'} step={['radiusKm', 'gravityMs2', 'referenceDistanceKm'].includes(field.key) ? 'any' : '1'} maxLength={field.key === 'slug' ? 80 : undefined} value={values[field.key] ?? ''} onChange={(event) => { setValues((current) => ({ ...current, [field.key]: event.target.value })); setConfirmed(false) }} />}
  </label>)}
      <label className="oaw-confirmation"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I confirm this catalogue change.</label>
      <button type="submit" disabled={busy || !confirmed}>{busy ? 'Saving...' : 'Save catalogue change'}</button>
      </fieldset>
      </form>
    <div className="oaw-catalogue-index">
      {Object.entries(catalogues).map(([key, records]) => <div key={key}><h3>{key.replaceAll('_', ' ')}</h3><span>{records.length} loaded</span></div>)}
    </div>
  </section>
}
