const API = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? 'http://localhost:5001'
    : window.location.origin)
).replace(/\/+$/, '')

export interface Passenger {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  role: string
  status: string
  emailVerifiedAt: string
}

export interface DeviceSession {
  id: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string
  current: boolean
}

interface AuthResponse {
  success: boolean
  accessToken: string
  authenticated: boolean
  expiresIn: number
}

export class ApiError extends Error {
  public readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let accessToken: string | null = null
let accessExpiresAt = 0
let accessRenewAt = 0

function discardAccessToken() {
  accessToken = null
  accessExpiresAt = 0
  accessRenewAt = 0
}

function acceptAccessToken(
  response: AuthResponse,
  requestStartedAt: number,
): boolean {
  if (
    typeof response.accessToken !== 'string' ||
    !response.accessToken ||
    !Number.isSafeInteger(response.expiresIn) ||
    response.expiresIn <= 0
  ) {
    discardAccessToken()
    return false
  }

  const lifetime = response.expiresIn * 1000
  const renewalMargin = Math.min(
    30_000,
    Math.floor(lifetime / 5),
  )

  const expiresAt = requestStartedAt + lifetime

  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Date.now()
  ) {
    discardAccessToken()
    return false
  }

  accessToken = response.accessToken
  accessExpiresAt = expiresAt
  accessRenewAt = expiresAt - renewalMargin

  return true
}

function hasUsableAccessToken(): boolean {
  return Boolean(
    accessToken &&
    Date.now() < accessRenewAt &&
    Date.now() < accessExpiresAt,
  )
}
let refreshPromise: Promise<boolean> | null = null
let generation = 0

const channel = typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('orvia-auth-events')
  : null

channel?.addEventListener('message', (event) => {
  if (event.data === 'logout') {
    discardAccessToken()
    generation++
    window.dispatchEvent(new Event('orvia:logout'))
  }
})

async function authLock<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (navigator.locks) {
    return navigator.locks.request(
      'orvia-auth-session',
      operation,
    )
  }

  return operation()
}

async function send<T>(
  path: string,
  method = 'GET',
  body?: object,
  token?: string | null,
  signal?: AbortSignal,
): Promise<T> {
  const headers = new Headers()

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(
    `${API}${path.startsWith('/api/') ? path : `/api/auth${path}`}`,
    {
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: body === undefined
        ? undefined
        : JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
    },
  )

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message = Array.isArray(data?.message)
      ? data.message.join(' ')
      : typeof data?.message === 'string'
        ? data.message
        : 'Request could not be completed.'

    throw new ApiError(message, response.status)
  }

  if (method === 'GET' && data === null && response.status !== 204) {
    throw new ApiError('The server did not return catalog data.', 502)
  }
  return (data ?? {}) as T
}

export function publicRequest<T>(
  path: string,
  body: object,
) {
  return send<T>(path, 'POST', body)
}

export function readPublic<T>(path: string, signal?: AbortSignal) {
  return send<T>(path, 'GET', undefined, undefined, signal)
}

export async function login(
  email: string,
  password: string,
) {
  return authLock(async () => {
    const requestStartedAt = Date.now()

    const response = await send<AuthResponse>(
      '/login',
      'POST',
      { email, password },
    )

    generation++

    if (!acceptAccessToken(response, requestStartedAt)) {
      throw new Error('Authentication failed.')
    }
  })
}

export function restoreSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise

  if (hasUsableAccessToken()) {
    return Promise.resolve(true)
  }

  return refreshSession()
}

function refreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise

  const currentGeneration = generation

  refreshPromise = authLock(async () => {
    if (currentGeneration !== generation) {
      return false
    }

    try {
      const requestStartedAt = Date.now()

      const response = await send<AuthResponse>(
        '/refresh',
        'POST',
      )

      if (currentGeneration !== generation) {
        return false
      }

      return acceptAccessToken(response, requestStartedAt)
    } catch (error) {
      if (currentGeneration !== generation) {
        return false
      }

      discardAccessToken()

      if (
        error instanceof ApiError &&
        error.status === 401
      ) {
        return false
      }

      throw error
    }
  }).finally(() => {
    refreshPromise = null
  })

  return refreshPromise
}

export async function protectedRequest<T>(
  path: string,
  method = 'GET',
  body?: object,
): Promise<T> {
  const currentGeneration = generation

  if (
    !await restoreSession() ||
    currentGeneration !== generation ||
    !accessToken
  ) {
    throw new ApiError(
      'Please sign in to continue.',
      401,
    )
  }

  const previousToken = accessToken

  try {
    return await send<T>(
      path,
      method,
      body,
      previousToken,
    )
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      currentGeneration !== generation
    ) {
      throw error
    }

    if (
      accessToken === previousToken &&
      !await refreshSession()
    ) {
      throw error
    }

    if (
      currentGeneration !== generation ||
      !accessToken
    ) {
      throw error
    }

    return send<T>(
      path,
      method,
      body,
      accessToken,
    )
  }
}

export async function protectedDownload(
  path: string,
  filename: 'orvia-simulated-payments.csv' | 'orvia-simulated-refunds.csv',
): Promise<void> {
  const currentGeneration = generation
  if (
    !await restoreSession() ||
    currentGeneration !== generation ||
    !accessToken
  ) {
    throw new ApiError('Please sign in to continue.', 401)
  }

  const request = (token: string) => fetch(`${API}${path}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  const failure = async (response: Response) => {
    const data = await response.clone().json().catch(() => null)
    const message = Array.isArray(data?.message)
      ? data.message.join(' ')
      : typeof data?.message === 'string'
        ? data.message
        : 'Request could not be completed.'
    return new ApiError(message, response.status)
  }

  const previousToken = accessToken
  let response = await request(previousToken)
  if (!response.ok) {
    const error = await failure(response)
    if (error.status !== 401 || currentGeneration !== generation) throw error
    if (accessToken === previousToken && !await refreshSession()) throw error
    if (currentGeneration !== generation || !accessToken) throw error
    response = await request(accessToken)
  }
  if (!response.ok) throw await failure(response)
  if (currentGeneration !== generation) {
    throw new ApiError('Please sign in to continue.', 401)
  }
  if (!response.headers.get('content-type')?.toLowerCase().includes('text/csv')) {
    throw new ApiError('The server did not return a CSV export.', 502)
  }

  const blob = await response.blob()
  if (currentGeneration !== generation) {
    throw new ApiError('Please sign in to continue.', 401)
  }
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.hidden = true
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function clearSession() {
  discardAccessToken()
  generation++
  channel?.postMessage('logout')
  window.dispatchEvent(new Event('orvia:logout'))
}

export async function logout() {
  await authLock(async () => {
    await send('/logout', 'POST')
    clearSession()
  })
}

export async function logoutAll() {
  await protectedRequest(
    '/logout-all',
    'POST',
  )

  clearSession()
}

export async function revokeSession(
  id: string,
  current: boolean,
) {
  await protectedRequest(
    `/sessions/${encodeURIComponent(id)}`,
    'DELETE',
  )

  if (current) clearSession()
}

export function getProfile() {
  return protectedRequest<{
    success: boolean
    user: Passenger
  }>('/me')
}

export function getSessions() {
  return protectedRequest<{
    success: boolean
    sessions: DeviceSession[]
  }>('/sessions')
}

export function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Please try again.'
}
