import { useEffect, useState } from 'react'
import { ApiError, protectedRequest } from '@/lib/auth'

export const reservationsEnabled = import.meta.env.VITE_RESERVATIONS_ENABLED === 'true'
export const reservationApi = '/api/reservations'

export type Unit = {
  position: number
  label: string
  state: 'AVAILABLE' | 'HELD_BY_YOU' | 'HELD' | 'RESERVED' | 'UNAVAILABLE' | 'RESTRICTED'
}

type Named = { name: string; slug: string }
export type Cabin = {
  departureId: string
  departureAt: string
  arrivalAt: string
  departureStatus: string
  spacecraft: Named & { facilities: { label: string; detail: string }[] }
  mission: Named
  destination: Named
  travelClass: Named & {
    rank: number; accommodation: string; privacy: string; observation: string; hospitality: string; concierge: string; storage: string
  }
  layout: { name: string; columns: number; sectionSize: number } | null
  kind: 'SEAT' | 'BERTH' | 'PRIVATE CABIN'
  capacity: number
  amountMinor: string
  currency: string
  requirements: string[]
}

export type Reservation = Cabin & {
  id: string
  reference: string | null
  accommodation: string
  position: number
  passengerCount: number
  status: 'HELD' | 'RELEASED' | 'EXPIRED' | 'CONFIRMED' | 'CANCELLED'
  travelers?: { primary: boolean; name: string | null; position: number; accommodation: string }[]
  canCancel?: boolean
  confirmedAt?: string | null
  cancelledAt?: string | null
  cancellationReason?: string | null
  cancellationRefundBasisPoints?: number
  estimatedRefundMinor?: string
  refundAmountMinor?: string
  rescheduledFrom?: string | null
  rescheduledTo?: string | null
  serverTime: string
  expiresAt: string
}
export type Accommodation = Cabin & { units: Unit[] }
export type Availability = { classes: Accommodation[] }

export function reservationParams(destination: string, mission?: string) {
  const params = new URLSearchParams({ panel: 'reservation', step: 'mission', destination })
  if (mission) params.set('mission', mission)
  return params
}

export function readReservationDraft(passengerId: string) {
  try {
    const draft = sessionStorage.getItem('orvia-reservation-draft:' + passengerId)
    return draft ? new URLSearchParams(draft) : null
  } catch { return null }
}

export function saveReservationDraft(passengerId: string, params?: URLSearchParams) {
  try {
    const key = 'orvia-reservation-draft:' + passengerId
    if (params) sessionStorage.setItem(key, params.toString())
    else sessionStorage.removeItem(key)
  } catch { /* The URL and server-side hold remain available. */ }
}

export function useReservationData<T>(path: string | null) {
  const [attempt, setAttempt] = useState(0)
  const key = path + ':' + attempt
  const [outcome, setOutcome] = useState<{ key: string; data?: T; error?: string }>()
  useEffect(() => {
    if (!path) return
    let active = true
    protectedRequest<T>(path).then(
      data => { if (active) setOutcome({ key, data }) },
      error => { if (active) setOutcome({ key, error: error instanceof ApiError ? error.message : 'The reservation service could not be reached.' }) },
    )
    return () => { active = false }
  }, [key, path])
  return { data: outcome?.key === key ? outcome.data : undefined, error: outcome?.key === key ? outcome.error : undefined, retry: () => setAttempt(value => value + 1) }
}
