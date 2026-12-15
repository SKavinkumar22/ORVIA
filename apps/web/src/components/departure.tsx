import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router'
import {
  Rocket, ShieldCheck, Clock, Luggage,
  Ticket, Armchair, Utensils,
  RefreshCw, Download, ArrowUpRight,
} from 'lucide-react'
import { protectedRequest, errorMessage } from '@/lib/auth'
import './departure.css'

const base = '/api/departure'

type Checklist = {
  simulationAcknowledged: boolean
  itineraryReviewed: boolean
  departureInstructionsReviewed: boolean
}

type Preferences = {
  meal: string
  beverage: string
  lighting: string
  temperature: string
  entertainment: string
  quietRest: boolean
}

type TimeWindow = {
  opensAt: string
  closesAt: string
  open: boolean
  state: string
}

type Traveller = {
  id: string
  name: string
  accommodation: string
  checklist: Checklist
  preparationComplete: boolean
  readiness: {
    percent: number
    ready: boolean
    checks: { code: string; label: string; complete: boolean }[]
  }
  programmes: { code: string; title: string; complete: boolean }[]
  assessment: string
  canCheckIn: boolean
  checkIn: { reference: string; checkedInAt: string; valid: boolean } | null
  baggage: {
    bags: number
    weightGrams: number
    acknowledged: boolean
    complete: boolean
    allowance: { bags: number; weightGrams: number } | null
  }
  boardingPass: {
    reference: string
    state: string
    valid: boolean
    issuedAt: string
  } | null
  canIssueBoardingPass: boolean
  preferences: Preferences
  preferencesSaved: boolean
  canEditPreferences: boolean
  experience: {
    code: string
    title: string
    description: string
    included: boolean
    access: string
  }[]
  hospitality: {
    code: string
    title: string
    included: boolean
    canRequest: boolean
  }[]
  hospitalityRequests: {
    id: string
    serviceCode: string
    status: string
    createdAt: string
  }[]
}

type Journey = {
  id: string
  reference: string
  mission: string
  destination: string
  spacecraft: string
  departureAt: string
  arrivalAt: string
  active: boolean
  cancelled: boolean
  travelClass: { name: string; slug: string; rank: number }
  payment: { total: string; balance: string; complete: boolean }
  window: TimeWindow
  boardingWindow: TimeWindow
  spaceport: {
    name: string
    description: string
    timeline: { code: string; title: string; at: string }[]
  }
  itinerary: { position: number; title: string; detail: string }[]
  cabin: {
    configuration: string | null
    accommodation: string
    privacy: string
    observation: string
    hospitality: string
    concierge: string
    storage: string
  }
  facilities: { label: string; detail: string }[]
  travellers: Traveller[]
}

type Snapshot = {
  simulation: boolean
  serverTime: string
  items: Journey[]
}

type Pass = {
  reference: string
  state: string
  qrPayload: string | null
  passenger: string
  accommodation: string
  mission: string
  destination: string
  spacecraft: string
  travelClass: string
  departureAt: string
}

const label = (value: string) =>
  value.replaceAll('_', ' ').replaceAll('-', ' ')
    .toLowerCase().replace(/^./, c => c.toUpperCase())

const date = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }) + ' UTC'

const money = (value: string) => {
  const amount = BigInt(value)
  const absolute = amount < 0n ? -amount : amount
  return (amount < 0n ? '-' : '') + '$' +
    (absolute / 100n).toLocaleString('en-US') + '.' +
    String(absolute % 100n).padStart(2, '0')
}

const preferenceOptions: {
  key: Exclude<keyof Preferences, 'quietRest'>
  title: string
  values: string[]
}[] = [
  { key: 'meal', title: 'Meal preference', values: ['NO_PREFERENCE', 'STANDARD', 'VEGETARIAN', 'VEGAN'] },
  { key: 'beverage', title: 'Beverage', values: ['NO_PREFERENCE', 'WATER', 'JUICE', 'TEA', 'COFFEE'] },
  { key: 'lighting', title: 'Cabin lighting', values: ['STANDARD', 'SOFT', 'REST'] },
  { key: 'temperature', title: 'Temperature', values: ['STANDARD', 'COOL', 'WARM'] },
  { key: 'entertainment', title: 'Entertainment', values: ['NO_PREFERENCE', 'OBSERVATION', 'EDUCATIONAL', 'ENTERTAINMENT', 'QUIET'] },
]

const cabinImages: Record<number, string> = {
  1: 'explorer-class',
  2: 'business-orbital',
  3: 'first-class',
  4: 'elite-suite',
  5: 'sovereign-suite',
}

export function Departure() {
  const [data, setData] = useState<Snapshot>()
  const [error, setError] = useState('')
  const [version, refresh] = useState(0)
  const [journeyId, chooseJourney] = useState('')
  const [personId, choosePerson] = useState('')
  const [tab, setTab] = useState('Preparation')
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    let live = true
    protectedRequest<Snapshot>(base).then(result => {
      if (live) {
        setData(result)
        setRefreshing(false)
        setError('')
      }
    }).catch(failure => {
      if (live) {
        setError(errorMessage(failure))
        setRefreshing(false)
      }
    })
    return () => { live = false }
  }, [version])

  const journey = data?.items.find(j => j.id === journeyId)
    ?? data?.items.find(j => j.active) ?? data?.items[0]
  const person = journey?.travellers.find(p => p.id === personId)
    ?? journey?.travellers[0]

  return (
    <section className="dp" aria-labelledby="departure-title">
      <header className="dp-heading">
        <span className="dp-eyebrow">PASSENGER EXPERIENCE</span>
        <h1 id="departure-title">Departure & hospitality</h1>
        <p>Prepare for every moment of your journey beyond Earth.</p>
        <span className="dp-tag">SIMULATION ONLY</span>
      </header>

      {error && <div className="dp-panel" role="alert">
        <p>{error}</p>
        <button onClick={() => refresh(v => v + 1)}>Retry</button>
      </div>}

      {!data && !error && <p role="status">Loading departure experience...</p>}

      {data && (!journey || !person) && <div className="dp-panel">
        <Rocket aria-hidden="true" />
        <h2>Your next adventure awaits</h2>
        <p>No confirmed journeys are available.</p>
        <Link to="?panel=journeys">View My Journeys</Link>
      </div>}

      {journey && person && <>
        <div className="dp-switch">
          <label>Journey
            <select value={journey.id} onChange={e => {
              chooseJourney(e.target.value)
              choosePerson('')
            }}>
              {data?.items.map(j => <option key={j.id} value={j.id}>
                {j.mission} {j.cancelled ? ' / Cancelled' : ''}
              </option>)}
            </select>
          </label>
          <label>Traveller
            <select value={person.id} onChange={e => choosePerson(e.target.value)}>
              {journey.travellers.map(p =>
                <option key={p.id} value={p.id}>{p.name}</option>
              )}
            </select>
          </label>
                    <button type="button" disabled={refreshing} onClick={() => {
            setRefreshing(true)
            refresh(v => v + 1)
          }}>
            <RefreshCw aria-hidden="true" /> Refresh status
          </button>
        </div>
        {data && <small>Server status at {date(data.serverTime)}</small>}
        <TravellerWorkspace
          key={person.id + ':' + (data?.serverTime ?? '')}
          tab={tab}
          setTab={setTab}
          refreshing={refreshing || Boolean(error)}
          journey={journey}
          person={person}
          onRefresh={() => {
            setRefreshing(true)
            refresh(v => v + 1)
          }}
        />
      </>}
    </section>
  )
}

function TravellerWorkspace({ journey: j, person: p, onRefresh, tab, setTab, refreshing }: {
  journey: Journey
  person: Traveller
  onRefresh: () => void
  tab: string
  setTab: (tab: string) => void
  refreshing: boolean
}) {
  // Active section is preserved by the parent workspace.
  const [checklist, setChecklist] = useState(p.checklist)
  const [preferences, setPreferences] = useState(p.preferences)
  const [bags, setBags] = useState(String(p.baggage.bags))
  const [weight, setWeight] = useState(String(p.baggage.weightGrams / 1000))
  const [ack, setAck] = useState(p.baggage.acknowledged)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pass, setPass] = useState<Pass>()
  const [qr, setQr] = useState('')
  const [showPass, setShowPass] = useState(false)
  const lock = useRef(false)
  const requestIds = useRef<Record<string, string>>({})
  const path = base + '/' + encodeURIComponent(p.id)
  const tabs = ['Preparation', 'Boarding', 'Spaceport', 'Cabin', 'Dining & services']

  async function perform(
    operation: () => Promise<unknown>,
    success: string,
    reload = true,
  ) {
    if (lock.current || refreshing) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await operation()
      setNotice(success)
      if (reload) onRefresh()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  function write(action: string, method: string, body?: object) {
    return perform(
      () => protectedRequest(path + '/' + action, method, body),
      'Your journey has been updated.',
    )
  }

  function viewPass() {
    return perform(async () => {
      const result = await protectedRequest<Pass>(path + '/boarding-pass')
      const qrModule = await import('qrcode')
      const image = result.qrPayload
        ? await qrModule.toDataURL(result.qrPayload, {
          width: 320, margin: 4, errorCorrectionLevel: 'M',
        }) : ''
      setPass(result)
      setQr(image)
      setShowPass(true)
    }, 'Boarding pass retrieved.', false)
  }

  function downloadPass() {
    return perform(async () => {
      const fresh = await protectedRequest<Pass>(
        path + '/boarding-pass',
      )

      if (!fresh.qrPayload || fresh.state !== 'ISSUED') {
        setQr('')
        setPass(fresh)
        throw new Error('This boarding credential is no longer valid.')
      }

      const pdf = await import('./boarding-pass-pdf')

      await pdf.downloadBoardingPass(
        fresh,
        j.boardingWindow.opensAt,
        j.boardingWindow.closesAt,
      )
    }, 'Signature boarding pass downloaded.', false)
  }

  async function requestService(code: string) {
    const requestId = requestIds.current[code] ?? crypto.randomUUID()
    requestIds.current[code] = requestId
    await perform(async () => {
      await protectedRequest(path + '/hospitality', 'POST', {
        serviceCode: code, requestId,
      })
      delete requestIds.current[code]
    }, 'Hospitality request submitted.')
  }

  const allowance = p.baggage.allowance
  const bagCount = Number(bags)
  const grams = Math.round(Number(weight) * 1000)
  const validBag = allowance !== null &&
    bags.trim() !== '' && weight.trim() !== '' &&
    Number.isSafeInteger(bagCount) && bagCount >= 0 &&
    Number.isSafeInteger(grams) && grams >= 0 &&
    bagCount <= allowance.bags &&
    grams <= allowance.weightGrams &&
    (bagCount === 0) === (grams === 0)

  return <>
    <article className="dp-hero">
      <img src="/media/hospitality/spacecraft-boarding.png"
        alt="" decoding="async" />
      <div className="dp-hero-content">
        <span className="dp-eyebrow">YOUR INTERPLANETARY JOURNEY</span>
        <h2>{j.mission}</h2>
        <p>{j.destination} / {j.spacecraft}</p>
        <p>{j.travelClass.name} · {p.accommodation}</p>
        <p>{date(j.departureAt)}</p>
        <span className="dp-tag">{j.cancelled ? 'Cancelled' : j.active ? 'Upcoming simulation' : 'Unavailable'}</span>
      </div>
    </article>

    <div className="dp-grid dp-metrics">
      <article className="dp-panel">
        <ShieldCheck aria-hidden="true" />
        <span>Base mission readiness</span>
        <strong>{p.readiness.percent}%</strong>
        <progress value={p.readiness.percent} max={100}
          aria-label="Base mission readiness" />
      </article>
      <article className="dp-panel">
        <Ticket aria-hidden="true" />
        <span>Digital check-in</span>
        <strong>{p.checkIn ? p.checkIn.valid ? 'Completed' : 'Not valid' : label(j.window.state)}</strong>
      </article>
      <article className="dp-panel">
        <Luggage aria-hidden="true" />
        <span>Baggage declaration</span>
        <strong>{p.baggage.complete ? 'Confirmed' : 'Pending'}</strong>
      </article>
    </div>

    <nav className="dp-tabs" aria-label="Departure sections">
      {tabs.map(item => <button key={item}
        aria-pressed={tab === item}
        disabled={busy}
        onClick={() => setTab(item)}>{item}</button>)}
    </nav>

    {error && <p role="alert" className="dp-error">{error}</p>}
    {notice && <p role="status" className="dp-notice">{notice}</p>}

    <fieldset disabled={busy || refreshing} className="dp-fieldset">
      {tab === 'Preparation' && <div className="dp-grid dp-preparation-grid">
        <article className="dp-panel">
          <h2>Mission readiness</h2>
          {p.readiness.checks.map(check =>
            <div className="dp-row" key={check.code}>
              <span>{check.label}</span>
              <span className={check.complete ? 'dp-ok' : 'dp-pending'}>
                {check.complete ? 'Complete' : 'Pending'}
              </span>
            </div>
          )}
          <p>Outstanding balance: {money(j.payment.balance)}</p>
          <Link to="?panel=billing">Manage payments <ArrowUpRight aria-hidden="true" /></Link>
          <Link to="?panel=training">Manage training <ArrowUpRight aria-hidden="true" /></Link>
          {p.programmes.map(item =>
            <small key={item.code}>{item.title}: {item.complete ? 'Complete' : 'Pending'}</small>
          )}
          <small>Assessment: {label(p.assessment)}</small>
        </article>

        <article className="dp-panel">
          <h2>Preparation checklist</h2>
          {([
            ['simulationAcknowledged', 'I understand this is a fictional simulation.'],
            ['itineraryReviewed', 'I have reviewed the mission itinerary.'],
            ['departureInstructionsReviewed', 'I have reviewed departure instructions.'],
          ] as const).map(([key, title]) =>
            <label className="dp-check" key={key}>
              <input type="checkbox" checked={checklist[key]}
                disabled={!j.active || Boolean(p.checkIn)}
                onChange={e => setChecklist(old => ({
                  ...old, [key]: e.target.checked,
                }))} />
              {title}
            </label>
          )}
          <button disabled={!j.active || Boolean(p.checkIn)}
            onClick={() => void write('checklist', 'PUT', checklist)}>
            Save checklist
          </button>
          <small>{p.preparationComplete ? 'Preparation saved and completed.' : 'Save all three acknowledgements before check-in.'}</small>
        </article>

        <article className="dp-panel">
          <h2>Digital check-in</h2>
          <p>Opens {date(j.window.opensAt)}</p>
          <p>Closes {date(j.window.closesAt)}</p>
          {p.checkIn && <p>Check-in reference: {p.checkIn.reference}</p>}
          <button className="dp-primary" disabled={!p.canCheckIn}
            onClick={() => void write('check-in', 'POST')}>
            Complete simulated check-in
          </button>
          {!p.canCheckIn && !p.checkIn &&
            <div className="dp-requirements">
              <strong>Before checking in</strong>
              {!j.active && <small>This journey is unavailable.</small>}
              {!p.readiness.ready && <small>Complete all mission readiness requirements.</small>}
              {!p.preparationComplete && <small>Save the preparation checklist.</small>}
              {j.window.state === 'UPCOMING' && <small>Check-in opens {date(j.window.opensAt)}.</small>}
              {j.window.state === 'CLOSED' && <small>The check-in window has closed.</small>}
            </div>}
        </article>

        <article className="dp-panel dp-itinerary">
          <h2>Mission itinerary</h2>
          {j.itinerary.map(stop => <div className="dp-itinerary-stop" key={stop.position}>
            <h3>{stop.position}. {stop.title}</h3>
            <p>{stop.detail}</p>
          </div>)}
        </article>
      </div>}

      {tab === 'Boarding' && <div className="dp-grid">
        <article className="dp-panel">
          <Luggage aria-hidden="true" />
          <h2>Baggage manager</h2>
          <p>Allowance: {allowance?.bags ?? 0} bags / {(allowance?.weightGrams ?? 0) / 1000} kg</p>
          <label>Number of bags
            <input type="number" min="0" max={allowance?.bags}
              step="1" value={bags}
              disabled={Boolean(p.boardingPass) || !j.active}
              onChange={e => setBags(e.target.value)} />
          </label>
          <label>Total weight in kilograms
            <input type="number" min="0" max={(allowance?.weightGrams ?? 0) / 1000}
              step="0.001" value={weight}
              disabled={Boolean(p.boardingPass) || !j.active}
              onChange={e => setWeight(e.target.value)} />
          </label>
          <label className="dp-check">
            <input type="checkbox" checked={ack}
              disabled={Boolean(p.boardingPass) || !j.active}
              onChange={e => setAck(e.target.checked)} />
            I confirm the simulated baggage declaration.
          </label>
          {!validBag && <small>Enter a valid baggage count and weight within your allowance.</small>}
          <button disabled={!validBag || !j.active || Boolean(p.boardingPass) || j.boardingWindow.state === 'CLOSED'}
            onClick={() => void write('baggage', 'PUT', {
              bags: bagCount, weightGrams: grams, acknowledged: ack,
            })}>Save baggage declaration</button>
        </article>

        <article className="dp-panel">
          <Ticket aria-hidden="true" />
          <h2>Digital boarding pass</h2>
          <p>Boarding opens {date(j.boardingWindow.opensAt)}</p>
          <p>Boarding closes {date(j.boardingWindow.closesAt)}</p>
          <span className="dp-tag">{p.boardingPass ? label(p.boardingPass.state) : 'Not issued'}</span>
          <button className="dp-primary" disabled={!p.canIssueBoardingPass}
            onClick={() => void write('boarding-pass', 'POST')}>
            Issue boarding pass
          </button>
          {p.boardingPass && <button onClick={() => void viewPass()}>
            View boarding credential
          </button>}
          {!p.canIssueBoardingPass && !p.boardingPass &&
            <div className="dp-requirements">
              <strong>Before issuing your pass</strong>
              {!j.active && <small>This journey is unavailable.</small>}
              {!p.readiness.ready && <small>Complete mission readiness.</small>}
              {!p.preparationComplete && <small>Complete the preparation checklist.</small>}
              {!p.checkIn?.valid && <small>Complete digital check-in.</small>}
              {!p.baggage.complete && <small>Confirm your baggage declaration.</small>}
              {j.boardingWindow.state === 'CLOSED' && <small>Boarding pass issuance has closed.</small>}
            </div>}
          <small>Valid for ORVIA simulation only.</small>
        </article>

        {showPass && pass && <article className={"dp-panel dp-pass dp-signature dp-class-" + j.travelClass.rank}>
          <div className="dp-signature-header">
            <strong className="dp-signature-wordmark">ORVIA</strong>
            <small>BEYOND THE ORDINARY</small>
            <span>PERSONAL BOARDING CREDENTIAL</span>
          </div>

          <div className="dp-signature-person">
            <small>PREPARED EXCLUSIVELY FOR</small>
            <h2>{pass.passenger}</h2>
            <span className="dp-signature-class">{pass.travelClass}</span>
          </div>

          <div className="dp-signature-route">
            <div>
              <small>ORIGIN</small>
              <strong>Earth</strong>
            </div>
            <Rocket aria-hidden="true" />
            <div>
              <small>DESTINATION</small>
              <strong>{pass.destination}</strong>
            </div>
          </div>

          <div className="dp-signature-fields">
            {[
              ['Mission', pass.mission],
              ['Spacecraft', pass.spacecraft],
              ['Accommodation', pass.accommodation],
              ['Departure', date(pass.departureAt)],
              ['Boarding opens', date(j.boardingWindow.opensAt)],
              ['Boarding closes', date(j.boardingWindow.closesAt)],
              ['Credential status', label(pass.state)],
            ].map(([title, value]) => (
              <div key={title}>
                <small>{title}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          <span className="dp-signature-disclaimer">
            SIMULATION ONLY - NOT VALID FOR REAL TRAVEL
          </span>
          {qr && <div className="dp-qr">
            <img src={qr} alt="Simulated boarding credential QR code" width="200" height="200" />
            <code>{pass.reference}</code>
            <span className="dp-signature-class">EXCLUSIVE ACCESS</span>

            <button className="dp-primary"
              onClick={() => void downloadPass()}>
              <Download aria-hidden="true" /> Download Signature Boarding Pass
            </button>

            <a download="ORVIA-simulated-boarding-QR.png" href={qr}>
              <Download aria-hidden="true" /> Download QR image
            </a>

            <small>Keep your credential private. Staff must verify current validity.</small>
          </div>}
          {!qr && <p>No currently valid QR credential is available.</p>}
          <button onClick={() => {
            setShowPass(false)
            setQr('')
            setPass(undefined)
          }}>Close boarding pass</button>
        </article>}
      </div>}

      {tab === 'Spaceport' && <>
        <article className="dp-panel dp-image-panel">
          <img src="/media/hospitality/spaceport-lounge.png" alt="Conceptual ORVIA spaceport lounge" loading="lazy" />
          <div>
            <Armchair aria-hidden="true" />
            <h2>{j.spaceport.name}</h2>
            <p>{j.spaceport.description}</p>
          </div>
        </article>
        <div className="dp-grid">
          <article className="dp-panel">
            <Clock aria-hidden="true" />
            <h2>Departure timeline</h2>
            {j.spaceport.timeline.map(event =>
              <div className="dp-timeline" key={event.code}>
                <strong>{event.title}</strong>
                <small>{date(event.at)}</small>
              </div>
            )}
          </article>
          <article className="dp-panel">
            <h2>Your spaceport privileges</h2>
            {p.experience.filter(item => item.included).map(item => <div className="dp-service" key={item.code}>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <span className="dp-tag">{label(item.access)}</span>
            </div>)}
            {p.experience.some(item => !item.included) &&
              <details className="dp-details">
                <summary>Other travel-class privileges</summary>
                {p.experience.filter(item => !item.included).map(item =>
                  <div className="dp-service" key={item.code}>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <span className="dp-tag dp-muted-tag">{label(item.access)}</span>
                  </div>
                )}
              </details>}
          </article>
        </div>
      </>}

      {tab === 'Cabin' && <>
        <article className="dp-panel dp-image-panel">
          {cabinImages[j.travelClass.rank] &&
            <img src={'/media/cabins/' + cabinImages[j.travelClass.rank] + '-1120.webp'}
              alt={j.travelClass.name + ' conceptual cabin'} loading="lazy" />}
          <div>
            <h2>{j.travelClass.name}</h2>
            <p>{j.cabin.configuration}</p>
            <p>Accommodation {p.accommodation}</p>
            <p>{j.cabin.accommodation}</p>
          </div>
        </article>
        <div className="dp-grid">
          {(['privacy', 'observation', 'hospitality', 'concierge', 'storage'] as const)
            .map(key => <article className="dp-panel" key={key}>
              <h3>{label(key)}</h3><p>{j.cabin[key]}</p>
            </article>)}
          {j.facilities.map(item => <article className="dp-panel" key={item.label}>
            <h3>{item.label}</h3><p>{item.detail}</p>
          </article>)}
        </div>
      </>}

      {tab === 'Dining & services' && <div className="dp-grid dp-dining-grid">
        <article className="dp-panel">
          <Utensils aria-hidden="true" />
          <h2>Personal preferences</h2>
          <p>Preferences are simulated requests, not guaranteed accommodations.</p>
          {preferenceOptions.map(option => <label key={option.key}>
            {option.title}
            <select disabled={!p.canEditPreferences}
              value={preferences[option.key]}
              onChange={e => setPreferences(old => ({
                ...old, [option.key]: e.target.value,
              }))}>
              {option.values.map(value =>
                <option key={value} value={value}>{label(value)}</option>)}
            </select>
          </label>)}
          <label className="dp-check">
            <input type="checkbox" checked={preferences.quietRest}
              disabled={!p.canEditPreferences}
              onChange={e => setPreferences(old => ({
                ...old, quietRest: e.target.checked,
              }))} />
            Prefer quiet rest
          </label>
          <button className="dp-primary" disabled={!p.canEditPreferences}
            onClick={() => void write('preferences', 'PUT', preferences)}>
            Save preferences
          </button>
          {p.preferencesSaved && <small>Passenger preferences saved.</small>}
        </article>

        <article className="dp-panel">
          <h2>Hospitality services</h2>
          <p>Included services become requestable after eligible digital check-in and preparation, during the pre-departure period.</p>
          {p.hospitality.map(item => <div key={item.code} className="dp-service">
            <h3>{item.title}</h3>
            <p>{item.included ? 'Included in your class' : 'Not included in your class'}</p>
            {item.included ? (
              <button disabled={!item.canRequest}
                onClick={() => void requestService(item.code)}>
                {item.canRequest ? 'Request service' : 'Currently unavailable'}
              </button>
            ) : (
              <span className="dp-tag dp-muted-tag">Not included</span>
            )}
          </div>)}
        </article>

        <article className="dp-panel">
          <h2>Service request history</h2>
          {!p.hospitalityRequests.length && <p>No requests yet.</p>}
          {p.hospitalityRequests.map(request => <div key={request.id} className="dp-service">
            <h3>{label(request.serviceCode)}</h3>
            <span className="dp-tag">{label(request.status)}</span>
            <small>{date(request.createdAt)}</small>
            {request.status === 'REQUESTED' && <button
              onClick={() => void write('hospitality/cancel', 'POST', { id: request.id })}>
              Cancel request
            </button>}
          </div>)}
        </article>
      </div>}
    </fieldset>


  </>
}
