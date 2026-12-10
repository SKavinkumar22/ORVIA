import {
  protectedRequest,
  type Passenger,
} from './auth'

export interface PassengerProfile extends Passenger {
  nationality: string | null
  country: string | null
  city: string | null
  timezone: string | null
  language: string
  createdAt: string
  updatedAt: string
}

export interface ProfileCompletion {
  percentage: number
  completed: number
  total: number
  missing: string[]
  isComplete: boolean
}

export interface ProfileResponse {
  success: boolean
  profile: PassengerProfile
  completion: ProfileCompletion
}

export interface PassengerUpdate {
  firstName?: string
  lastName?: string
  phone?: string
  nationality?: string
  country?: string
  city?: string
  timezone?: string
  language?: string
}

export function getPassengerProfile() {
  return protectedRequest<ProfileResponse>(
    '/api/passengers/me',
  )
}

export function updatePassengerProfile(
  body: PassengerUpdate,
) {
  return protectedRequest<ProfileResponse>(
    '/api/passengers/me',
    'PATCH',
    body,
  )
}

export function getProfileCompletion() {
  return protectedRequest<{
    success: boolean
    completion: ProfileCompletion
  }>('/api/passengers/me/completion')
}