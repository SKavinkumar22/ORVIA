import { protectedDownload, protectedRequest } from '@/lib/auth'

export type AdminValue =
  | string
  | number
  | boolean
  | null
  | AdminValue[]
  | { [key: string]: AdminValue }

export type AdminRecord = {
  [key: string]: AdminValue
}

export interface AdminPage {
  page: number
  limit: number
  total: number
  items: AdminRecord[]
}

export interface PassengerDetail {
  id: string
  firstName: string
  lastName: string
  email: string
  status: string
  emailVerifiedAt: string | null
  createdAt: string
  lastLoginAt: string | null
  reservations: AdminRecord[]
  orders: AdminRecord[]
}

export interface AdminPanel {
  id: string
  title: string
  description: string
  endpoint: string
  roles: string[]
  kind: 'summary' | 'register' | 'departure' | 'catalogue'
  search?: boolean
  searchKey?: string
  dates?: boolean
  columns?: string[]
}

const admin = 'ADMIN'

export const adminPanels: AdminPanel[] = [
  {
    id: 'overview',
    title: 'Executive overview',
    description: 'Platform-wide passenger and operations intelligence.',
    endpoint: '/api/admin/overview',
    roles: [admin],
    kind: 'summary',
  },
  {
    id: 'passengers',
    title: 'Passengers',
    description: 'Passenger accounts, activity and account administration.',
    endpoint: '/api/admin/passengers',
    roles: [admin, 'SUPPORT_AGENT'],
    kind: 'register',
    search: true,
    columns: ['firstName', 'lastName', 'email', 'status', 'createdAt'],
  },
  {
    id: 'reservations',
    title: 'Reservations',
    description: 'Reservation records and passenger-party activity.',
    endpoint: '/api/admin/registers/reservations',
    roles: [admin, 'MISSION_MANAGER', 'SUPPORT_AGENT'],
    kind: 'register',
    search: true,
    columns: ['reference', 'travelerName', 'status', 'position', 'createdAt'],
  },
  {
    id: 'missions',
    title: 'Missions',
    description: 'Mission catalogue, destinations and spacecraft.',
    endpoint: '/api/admin/registers/missions',
    roles: [admin, 'MISSION_MANAGER'],
    kind: 'register',
    search: true,
    columns: ['name', 'slug', 'status', 'destination', 'spacecraft'],
  },
  {
    id: 'catalogue',
    title: 'Mission catalogue setup',
    description: 'Configure destinations, spacecraft, travel classes, missions, and departures.',
    endpoint: '',
    roles: [admin],
    kind: 'catalogue',
  },
  {
    id: 'operations',
    title: 'Mission operations',
    description: 'Upcoming departures and passenger operations.',
    endpoint: '/api/admin/operations',
    roles: [admin, 'MISSION_MANAGER'],
    kind: 'summary',
  },
  {
    id: 'finance',
    title: 'Financial analytics',
    description: 'Simulated collections, refunds and net collections.',
    endpoint: '/api/admin/finance',
    roles: [admin, 'FINANCE_MANAGER'],
    kind: 'summary',
    dates: true,
  },
  {
    id: 'payments',
    title: 'Payments',
    description: 'Immutable simulated payment attempt records.',
    endpoint: '/api/admin/registers/payments',
    roles: [admin, 'FINANCE_MANAGER'],
    kind: 'register',
    dates: true,
    columns: ['currency', 'amount', 'outcome', 'sequence', 'createdAt'],
  },
  {
    id: 'refunds',
    title: 'Refund ledger',
    description: 'Completed simulated refund transactions.',
    endpoint: '/api/admin/registers/refunds',
    roles: [admin, 'FINANCE_MANAGER'],
    kind: 'register',
    dates: true,
    columns: ['currency', 'amountMinor', 'status', 'createdAt'],
  },
  {
    id: 'commerce',
    title: 'Commerce overview',
    description: 'Product, inventory and commerce order intelligence.',
    endpoint: '/api/admin/commerce',
    roles: [admin, 'INVENTORY_MANAGER'],
    kind: 'summary',
  },
  {
    id: 'products',
    title: 'Products',
    description: 'Space commerce catalogue.',
    endpoint: '/api/admin/registers/products',
    roles: [admin, 'INVENTORY_MANAGER'],
    kind: 'register',
    search: true,
    columns: ['name', 'category', 'priceMinor', 'active', 'featured'],
  },
  {
    id: 'inventory',
    title: 'Inventory',
    description: 'Stock, reservations and available quantities.',
    endpoint: '/api/admin/registers/inventory',
    roles: [admin, 'INVENTORY_MANAGER'],
    kind: 'register',
    search: true,
    columns: ['sku', 'product', 'onHand', 'reserved', 'available', 'lowStock'],
  },
  {
    id: 'stock-movements',
    title: 'Stock movement history',
    description: 'Immutable opening, adjustment, settlement, release, and restock movements.',
    endpoint: '/api/admin/registers/stock-movements',
    roles: [admin, 'INVENTORY_MANAGER'],
    kind: 'register',
    search: true,
    searchKey: 'sku',
    columns: ['occurredAt', 'actor', 'action', 'sku', 'delta', 'hasOrderReference'],
  },
  {
    id: 'orders',
    title: 'Commerce orders',
    description: 'Orders, payment states and fulfilment records.',
    endpoint: '/api/admin/registers/orders',
    roles: [admin, 'INVENTORY_MANAGER'],
    kind: 'register',
    columns: ['reference', 'state', 'currency', 'totalMinor', 'createdAt'],
  },
  {
    id: 'training',
    title: 'Training',
    description: 'Programme activity, sessions and enrolment states.',
    endpoint: '/api/admin/training',
    roles: [admin, 'TRAINER'],
    kind: 'summary',
  },
  {
    id: 'training-register',
    title: 'Training enrolments',
    description: 'Review passenger attendance and record valid training transitions.',
    endpoint: '/api/admin/registers/enrolments',
    roles: [admin, 'TRAINER'],
    kind: 'register',
    columns: ['travelerName', 'reference', 'programme', 'starts', 'state'],
  },
  {
    id: 'readiness',
    title: 'Medical simulation',
    description: 'Simulated assessment status; not medical certification.',
    endpoint: '/api/admin/registers/readiness',
    roles: [admin, 'MEDICAL_OFFICER'],
    kind: 'register',
    columns: ['travelerName', 'reference', 'mission', 'departureAt', 'state'],
  },
  {
    id: 'departure-operations',
    title: 'Departure operations',
    description: 'Boarding verification and hospitality operations.',
    endpoint: '',
    roles: [admin, 'MISSION_MANAGER'],
    kind: 'departure',
  },
  {
    id: 'communications',
    title: 'Communications',
    description: 'Notification and email delivery intelligence.',
    endpoint: '/api/admin/communications',
    roles: [admin],
    kind: 'summary',
  },
  {
    id: 'outbox',
    title: 'Delivery monitoring',
    description: 'Communication processing and delivery records.',
    endpoint: '/api/admin/registers/outbox',
    roles: [admin],
    kind: 'register',
    columns: ['category', 'state', 'attempts', 'createdAt', 'deliveredAt'],
  },
  {
    id: 'audit',
    title: 'Security audit',
    description: 'Authentication and account security activity.',
    endpoint: '/api/admin/audit',
    roles: [admin],
    kind: 'register',
    columns: ['actor_id', 'action', 'entity', 'occurred_at', 'metadata'],
  },
]

export function getAdminPanels(role: string) {
  return adminPanels.filter((panel) =>
    panel.roles.includes(role) &&
    (
      panel.kind !== 'departure' ||
      import.meta.env.VITE_DEPARTURE_ENABLED === 'true'
    ),
  )
}

const panelGroups = [
  { title: 'Overview', ids: ['overview'] },
  { title: 'People and readiness', ids: ['passengers', 'reservations', 'training', 'training-register', 'readiness'] },
  { title: 'Mission operations', ids: ['missions', 'catalogue', 'operations', 'departure-operations'] },
  { title: 'Finance', ids: ['finance', 'payments', 'refunds'] },
  { title: 'Commerce', ids: ['commerce', 'products', 'inventory', 'stock-movements', 'orders'] },
  { title: 'Communications and security', ids: ['communications', 'outbox', 'audit'] },
]

export function getAdminPanelGroups(role: string) {
  const allowed = new Map(getAdminPanels(role).map((panel) => [panel.id, panel]))
  return panelGroups.map((group) => ({
    title: group.title,
    panels: group.ids.flatMap((id) => {
      const panel = allowed.get(id)
      return panel ? [panel] : []
    }),
  })).filter((group) => group.panels.length > 0)
}

export function readAdmin<T>(
  path: string,
  parameters: Record<string, string> = {},
) {
  const query = new URLSearchParams()

  for (const [key, value] of Object.entries(parameters)) {
    if (value) query.set(key, value)
  }

  const suffix = query.toString()

  return protectedRequest<T>(
    path + (suffix ? `?${suffix}` : ''),
  )
}

export function getPassengerDetail(id: string) {
  return readAdmin<PassengerDetail>(
    `/api/admin/passengers/${encodeURIComponent(id)}`,
  )
}

export function changePassengerStatus(
  id: string,
  status: 'ACTIVE' | 'SUSPENDED',
  reason: string,
) {
  return protectedRequest(
    `/api/admin/passengers/${encodeURIComponent(id)}/status`,
    'PATCH',
    { status, reason },
  )
}

export function revokePassengerSessions(
  id: string,
  reason: string,
) {
  return protectedRequest(
    `/api/admin/passengers/${encodeURIComponent(id)}/revoke-sessions`,
    'POST',
    { reason },
  )
}

export async function downloadAdminCsv(
  kind: 'payments' | 'refunds',
  parameters: Record<string, string>,
) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(parameters)) {
    if (value) query.set(key, value)
  }
  const path = kind === 'payments'
    ? '/api/admin/registers/payments/export'
    : '/api/admin/registers/refunds/export'
  const filename = kind === 'payments'
    ? 'orvia-simulated-payments.csv'
    : 'orvia-simulated-refunds.csv'
  await protectedDownload(path + (query.size ? `?${query}` : ''), filename)
}
