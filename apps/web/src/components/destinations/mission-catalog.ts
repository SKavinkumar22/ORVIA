import { useEffect, useState } from 'react'
import { ApiError, readPublic } from '@/lib/auth'

export type Page<T> = { items: T[]; total: number; page: number; limit: number }
export type Requirement = { code: string; detail: string }
export type Spacecraft = {
  slug: string; name: string; category: string; description: string
  passengerCapacity: number; crewCapacity: number
}
export type SpacecraftDetail = Spacecraft & {
  specifications: { label: string; detail: string }[]
  facilities: { label: string; detail: string }[]
  missions: { slug: string; name: string; destination: { slug: string; name: string } }[]
}
export type Mission = {
  slug: string; name: string; description: string; status: 'CONCEPT' | 'SIMULATION'
  destination: { slug: string; name: string }
  spacecraft: Spacecraft
}
export type MissionCard = Mission & {
  nextDeparture: null | {
    departureAt: string; durationMinutes: number
    startingPrice: { currency: string; priceMinor: string }
  }
}
export type MissionDetail = Mission & { requirements: Requirement[] }
export type Stop = { position: number; title: string; detail: string }
export type TravelClass = {
  slug: string; name: string; accommodation: string; privacy: string; observation: string
  hospitality: string; concierge: string; storage: string; capacity: number; available: number; priceMinor: string
}
export type Departure = {
  id: string; departureAt: string; arrivalAt: string; durationMinutes: number
  status: 'SCHEDULED' | 'UNAVAILABLE' | 'CANCELLED'
  currency: string; available: boolean; classes: TravelClass[]; requirements: Requirement[]
}

export type CatalogFailure = 'missing' | 'rate-limit' | 'response' | 'network'
type Load<T> = { status: 'loading' } | { status: 'error'; reason: CatalogFailure } | { status: 'ready'; data: T }

function catalogFailure(error: unknown): CatalogFailure {
  if (!(error instanceof ApiError)) return 'network'
  if (error.status === 404) return 'missing'
  if (error.status === 429) return 'rate-limit'
  return 'response'
}

export function useCatalog<T>(path: string | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: Load<T> }>()
  const key = path + ':' + attempt
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    readPublic<T>(path, controller.signal).then(
      data => { if (!controller.signal.aborted) setResult({ key, state: { status: 'ready', data } }) },
      error => {
        if (!controller.signal.aborted) setResult({ key, state: { status: 'error', reason: catalogFailure(error) } })
      },
    )
    return () => controller.abort()
  }, [key, path])
  const state: Load<T> = result?.key === key ? result.state : { status: 'loading' }
  return { state, retry: () => setAttempt(value => value + 1) }
}

export function money(priceMinor: string, currency: string) {
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'code' })
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 0
  const amount = BigInt(priceMinor)
  const scale = 10n ** BigInt(digits)
  const fraction = new Intl.NumberFormat(undefined, { minimumIntegerDigits: Math.max(1, digits), useGrouping: false })
    .format(amount % scale)
  return formatter.formatToParts(amount / scale).map(part => part.type === 'fraction' ? fraction : part.value).join('')
}

export function utcDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
    .format(new Date(value)) + ' UTC'
}

export function localDate(value: string, timeZone?: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: 'numeric', timeZoneName: 'short', timeZone,
  }).format(new Date(value))
}
