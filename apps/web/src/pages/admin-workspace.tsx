import { AdminCommerceManagement } from '@/components/admin-commerce-management'
import { RegisterManagementActions } from '@/components/admin-management-actions'
import {
  useEffect,
  useState,
  type FormEvent,
} from 'react'
import { useSearchParams } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Download,
} from 'lucide-react'
import {
  errorMessage,
  type Passenger,
} from '@/lib/auth'
import { AdminCatalogueManagement } from '@/components/admin-catalogue-management'
import {
  getAdminPanels,
  getAdminPanelGroups,
  readAdmin,
  downloadAdminCsv,
  getPassengerDetail,
  changePassengerStatus,
  revokePassengerSessions,
  type AdminPage,
  type AdminPanel,
  type AdminRecord,
  type AdminValue,
  type PassengerDetail,
} from '@/lib/administration'
import { DepartureOperations } from '@/components/departure-operations'
import './admin-workspace.css'

function label(value: string) {
  const formatted = value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')

  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

function isRecord(value: unknown): value is AdminRecord {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
}

function display(value: AdminValue | undefined): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return value.toLocaleString()
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const date = new Date(value)
      if (Number.isFinite(date.getTime())) {
        return date.toLocaleString()
      }
    }
    return value.replaceAll('_', ' ')
  }

  if (Array.isArray(value)) return `${value.length} records`

  if (typeof value.name === 'string') return value.name
  if (typeof value.title === 'string') return value.title
  if (typeof value.reference === 'string') return value.reference

  return Object.entries(value)
    .filter(([, item]) =>
      typeof item === 'string' ||
      typeof item === 'number' ||
      typeof item === 'boolean',
    )
    .slice(0, 5)
    .map(([key, item]) => `${label(key)}: ${display(item)}`)
    .join(' · ') || '—'
}

function DataTable({
  items,
  columns,
  onPassenger,
}: {
  items: AdminRecord[]
  columns: string[]
  onPassenger?: (id: string) => void
}) {
  if (!items.length) {
    return (
      <div className="oaw-empty">
        <h3>No records found</h3>
        <p>There are no matching records in the current result.</p>
      </div>
    )
  }

  return (
    <div className="oaw-table-scroll" tabIndex={0}
      role="region" aria-label="Data table">
      <table className="oaw-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">{label(column)}</th>
            ))}
            {onPassenger && <th scope="col">Action</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={String(item.id ?? item.reference ?? item.sku ?? index)}>
              {columns.map((column) => (
                <td key={column}>
                  {display(item[column])}
                </td>
              ))}
              {onPassenger && (
                <td>
                  <button type="button"
                    disabled={typeof item.id !== 'string'}
                    onClick={() => {
                      if (typeof item.id === 'string') {
                        onPassenger(item.id)
                      }
                    }}>
                    View account
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Summary({ data }: { data: AdminRecord }) {
  const metrics = Object.entries(data)
    .filter(([, value]) => typeof value === 'number')

  const groups = Object.entries(data)
    .filter(([, value]) => Array.isArray(value))

  return (
    <>
      {metrics.length > 0 && (
        <section className="oaw-metrics" aria-label="Key metrics">
          {metrics.map(([key, value]) => (
            <article className="oaw-metric" key={key}>
              <span>{label(key)}</span>
              <strong>{display(value)}</strong>
              <small>Database record count</small>
            </article>
          ))}
        </section>
      )}

      <div className="oaw-summary-groups">
        {groups.map(([key, value]) => {
          const rows = Array.isArray(value)
            ? value.filter(isRecord)
            : []

          const columns = rows.length
            ? Object.keys(rows[0]).slice(0, 10)
            : []

          return (
            <section className="oaw-surface" key={key}>
              <h2>{label(key)}</h2>
              {key === 'currencies' && (
                <p className="oaw-muted">
                  Monetary values are simulated integer minor units.
                  Currencies are reported separately.
                </p>
              )}

              {rows.length > 0 &&
                rows.every((row) =>
                  typeof row.count === 'number',
                ) && (
                <div className="oaw-bars">
                  {rows.map((row, index) => {
                    const count = Number(row.count)
                    const max = Math.max(
                      1,
                      ...rows.map((item) => Number(item.count)),
                    )

                    return (
                      <div className="oaw-bar-row" key={index}>
                        <span>
                          {display(row.status ?? row.state ??
                            row.category ?? row.outcome)}
                        </span>
                        <meter
                          min={0}
                          max={max}
                          value={count}
                          aria-label={display(
                            row.status ?? row.state ??
                            row.category ?? row.outcome,
                          )}
                        />
                        <strong>{count.toLocaleString()}</strong>
                      </div>
                    )
                  })}
                </div>
              )}

              <DataTable items={rows} columns={columns} />
            </section>
          )
        })}
      </div>

      {!metrics.length && !groups.length && (
        <p className="oaw-empty">No summary records are available.</p>
      )}
    </>
  )
}

function financialRows(value: AdminValue | undefined): AdminRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

function minorUnits(value: AdminValue | undefined) {
  if (typeof value !== 'string' || !/^-?\d+$/.test(value)) return 'Unavailable'
  return BigInt(value).toLocaleString()
}

function FinanceAnalytics({ data, currency }: { data: AdminRecord; currency: string }) {
  const collections = financialRows(data.dailyCollections).filter((row) => !currency || row.currency === currency)
  const refunds = financialRows(data.dailyRefunds).filter((row) => !currency || row.currency === currency)
  const totals = financialRows(data.collectionTotals).filter((row) => !currency || row.currency === currency)
  const dueItems = financialRows(data.outstandingDues).filter((row) => !currency || row.currency === currency)
  const balances = financialRows(data.outstandingBalances).filter((row) => !currency || row.currency === currency)
  const maxCollection = collections.reduce((max, row) => {
    const amount = BigInt(typeof row.amountMinor === 'string' ? row.amountMinor : '0')
    return amount > max ? amount : max
  }, 0n)
  const maxRefund = refunds.reduce((max, row) => {
    const amount = BigInt(typeof row.amountMinor === 'string' ? row.amountMinor : '0')
    return amount > max ? amount : max
  }, 0n)
  const meter = (amount: AdminValue | undefined, max: bigint) => {
    const value = BigInt(typeof amount === 'string' && /^\d+$/.test(amount) ? amount : '0')
    return Number(max > 0n ? value * 10000n / max : 0n)
  }

  return <div className="oaw-finance">
    <section className="oaw-surface">
      <h2>Collections by source</h2>
      <p className="oaw-muted">Successful immutable payment attempts only. Transferred reservation credits are not collections. Amounts are currency minor units.</p>
      <div className="oaw-table-scroll"><table className="oaw-table"><thead><tr><th>Currency</th><th>Source</th><th>Collected minor units</th><th>Transactions</th></tr></thead><tbody>
        {totals.map((row, index) => <tr key={index}><td>{display(row.currency)}</td><td>{display(row.source)}</td><td>{minorUnits(row.amountMinor)}</td><td>{display(row.count)}</td></tr>)}
        {!totals.length && <tr><td colSpan={4}>No collections in this period.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="oaw-surface">
      <h2>Daily collections</h2>
      <div className="oaw-trend-list" role="group" aria-label="Daily successful collections by source and currency">
        {collections.map((row, index) => {
          const labelText = `${String(row.day)} ${String(row.source)} ${String(row.currency)}: ${minorUnits(row.amountMinor)} minor units`
          return <div className="oaw-trend-row" key={index}><span>{labelText}</span><meter min={0} max={10000} value={meter(row.amountMinor, maxCollection)} aria-label={labelText} /><strong>{minorUnits(row.amountMinor)}</strong></div>
        })}
        {!collections.length && <p className="oaw-muted">No successful collections in this period.</p>}
      </div>
    </section>
    <section className="oaw-surface">
      <h2>Daily refunds</h2>
      <div className="oaw-trend-list" role="group" aria-label="Daily successful refunds by currency">
        {refunds.map((row, index) => {
          const labelText = `${String(row.day)} ${String(row.currency)} refunds: ${minorUnits(row.amountMinor)} minor units`
          return <div className="oaw-trend-row" key={index}><span>{labelText}</span><meter min={0} max={10000} value={meter(row.amountMinor, maxRefund)} aria-label={labelText} /><strong>{minorUnits(row.amountMinor)}</strong></div>
        })}
        {!refunds.length && <p className="oaw-muted">No successful refunds in this period.</p>}
      </div>
    </section>
    <section className="oaw-surface">
      <h2>Outstanding active obligations</h2>
      <p className="oaw-muted">Future, confirmed, uncancelled simulated reservations only. Paid due sequences and transferred-out or refunded value are excluded.</p>
      <div className="oaw-table-scroll"><table className="oaw-table"><thead><tr><th>Currency</th><th>Outstanding balance</th></tr></thead><tbody>
        {balances.map((row, index) => <tr key={index}><td>{display(row.currency)}</td><td>{minorUnits(row.amountMinor)} minor units</td></tr>)}
        {!balances.length && <tr><td colSpan={2}>No active outstanding balances.</td></tr>}
      </tbody></table></div>
      <div className="oaw-table-scroll"><table className="oaw-table"><thead><tr><th>Reservation</th><th>Currency</th><th>Due</th><th>Sequence amount</th></tr></thead><tbody>
        {dueItems.map((row, index) => <tr key={index}><td>{display(row.reservationId)}</td><td>{display(row.currency)}</td><td>{display(row.dueAt)}</td><td>{minorUnits(row.amountMinor)} minor units</td></tr>)}
        {!dueItems.length && <tr><td colSpan={4}>No unpaid instalment dues.</td></tr>}
      </tbody></table></div>
    </section>
  </div>
}

function PassengerAccount({
  id,
  canManage,
  onClose,
  onChanged,
}: {
  id: string
  canManage: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const [data, setData] = useState<PassengerDetail>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [action, setAction] =
    useState<'ACTIVE' | 'SUSPENDED' | 'REVOKE' | ''>('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true

    getPassengerDetail(id).then((result) => {
      if (active) setData(result)
    }).catch((failure: unknown) => {
      if (active) setError(errorMessage(failure))
    })

    return () => { active = false }
  }, [id, revision])

  async function submit(event: FormEvent) {
    event.preventDefault()

    if (!action || busy || reason.trim().length < 5) return

    setBusy(true)
    setError('')
    setMessage('')

    try {
      if (action === 'REVOKE') {
        await revokePassengerSessions(id, reason.trim())
      } else {
        await changePassengerStatus(id, action, reason.trim())
      }

      setMessage('Administrative action completed.')
      setAction('')
      setReason('')
      setRevision((value) => value + 1)
      onChanged()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="oaw-surface oaw-account-detail">
      <div className="oaw-section-heading">
        <h2>Passenger account</h2>
        <button type="button" onClick={onClose}>
          Close account
        </button>
      </div>

      {error && <p className="oaw-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {!data && !error && <p role="status">Loading account...</p>}

      {data && (
        <>
          <dl className="oaw-details">
            <dt>Passenger</dt>
            <dd>{data.firstName} {data.lastName}</dd>
            <dt>Email</dt>
            <dd>{data.email}</dd>
            <dt>Status</dt>
            <dd>{display(data.status)}</dd>
            <dt>Verified email</dt>
            <dd>{data.emailVerifiedAt ? 'Yes' : 'No'}</dd>
            <dt>Created</dt>
            <dd>{display(data.createdAt)}</dd>
          </dl>

          {canManage && (
            <div className="oaw-actions">
              {data.status === 'ACTIVE' && (
                <button type="button" disabled={busy}
                  onClick={() => setAction('SUSPENDED')}>
                  Suspend account
                </button>
              )}

              {data.status === 'SUSPENDED' && (
                <button type="button" disabled={busy}
                  onClick={() => setAction('ACTIVE')}>
                  Reactivate account
                </button>
              )}

              <button type="button" disabled={busy}
                onClick={() => setAction('REVOKE')}>
                Revoke sessions
              </button>
            </div>
          )}

          {action && (
            <form className="oaw-action-form" onSubmit={(event) => {
              void submit(event)
            }}>
              <h3>Confirm {display(action)}</h3>
              <p>This action affects the selected passenger account.</p>

              <label>
                Administrative reason
                <textarea required minLength={5} maxLength={240}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>

              <div className="oaw-actions">
                <button type="submit"
                  disabled={busy || reason.trim().length < 5}>
                  {busy ? 'Processing...' : 'Confirm action'}
                </button>

                <button type="button" disabled={busy}
                  onClick={() => {
                    setAction('')
                    setReason('')
                  }}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          <h3>Recent reservations</h3>
          <DataTable items={data.reservations}
            columns={['reference', 'status', 'createdAt']} />

          <h3>Recent commerce orders</h3>
          <DataTable items={data.orders}
            columns={['reference', 'state', 'createdAt']} />
        </>
      )}
    </section>
  )
}

function AdminContent({
  panel,
  role,
}: {
  panel: AdminPanel
  role: string
}) {
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [currency, setCurrency] = useState('')
  const [outcome, setOutcome] = useState('')
  const [paymentKind, setPaymentKind] = useState('')
  const [appliedFilters, setAppliedFilters] = useState({
    currency: '',
    outcome: '',
    kind: '',
  })
  const [managementMessage, setManagementMessage] = useState('')
  const [exportError, setExportError] = useState('')
  const [exportMessage, setExportMessage] = useState('')
  const [revision, setRevision] = useState(0)
  const [record, setRecord] = useState<AdminRecord>()
  const [register, setRegister] = useState<AdminPage>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState('')

  useEffect(() => {
    if (panel.kind === 'departure' || panel.kind === 'catalogue') return

    let active = true

    const load = async () => {
      setLoading(true)
      setError('')

      try {
        const parameters: Record<string, string> = {}

        if (panel.kind === 'register') {
          parameters.page = String(page)
          parameters.limit = '25'
        }

        if (panel.search && search) parameters[panel.searchKey ?? 'search'] = search
        if (panel.dates) {
          parameters.from = range.from
          parameters.to = range.to
        }

        if (panel.id === 'payments' || panel.id === 'refunds') {
          parameters.currency = appliedFilters.currency
        }

        if (panel.id === 'payments') {
          parameters.outcome = appliedFilters.outcome
          parameters.kind = appliedFilters.kind
        }

        if (panel.kind === 'register') {
          const result = await readAdmin<AdminPage>(
            panel.endpoint, parameters,
          )

          if (active) setRegister(result)
        } else {
          const result = await readAdmin<AdminRecord>(
            panel.endpoint, parameters,
          )

          if (active) setRecord(result)
        }
      } catch (failure) {
        if (active) {
          setRecord(undefined)
          setRegister(undefined)
          setError(errorMessage(failure))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => { active = false }
  }, [panel, page, search, range, revision, appliedFilters])

  if (panel.kind === 'departure') {
    return <DepartureOperations role={role} />
  }
  if (panel.kind === 'catalogue') {
    return <>
      <section className="oaw-page-heading"><div><p className="oaw-eyebrow">ORVIA / CATALOGUE</p><h1>{panel.title}</h1><p>{panel.description}</p></div></section>
      <AdminCatalogueManagement onChanged={() => setRevision((value) => value + 1)} />
    </>
  }

  async function exportCsv(kind: 'payments' | 'refunds') {
    setExportError('')
    setExportMessage('')
    try {
      await downloadAdminCsv(kind, {
        ...range,
        currency: appliedFilters.currency,
        ...(kind === 'payments' ? {
          outcome: appliedFilters.outcome,
          kind: appliedFilters.kind,
        } : {}),
      })
      setExportMessage('The filtered CSV export was downloaded.')
    } catch (failure) {
      setExportError(errorMessage(failure))
    }
  }

  return (
    <>
      <section className="oaw-page-heading">
        <div>
          <p className="oaw-eyebrow">ORVIA / OPERATIONS</p>
          <h1>{panel.title}</h1>
          <p>{panel.description}</p>
        </div>

        <button type="button" disabled={loading}
          onClick={() => setRevision((value) => value + 1)}>
          <RefreshCw aria-hidden="true" /> Refresh
        </button>
      </section>

      {(panel.search || panel.dates) && (
        <form className="oaw-filters" onSubmit={(event) => {
          event.preventDefault()
          setPage(1)
          setSearch(searchInput.trim())
          setRange({ from, to })
          setAppliedFilters({ currency, outcome, kind: paymentKind })
          setManagementMessage('')
        }}>
          {panel.search && (
            <label>
              Search records
              <input value={searchInput} maxLength={100}
                placeholder="Search directory"
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </label>
          )}

          {panel.dates && (
            <>
              <label>
                From (UTC)
                <input type="date" value={from}
                  onChange={(event) => setFrom(event.target.value)} />
              </label>
              <label>
                To (UTC)
                <input type="date" value={to}
                  onChange={(event) => setTo(event.target.value)} />
              </label>
            </>
          )}

          {(panel.id === 'finance' || panel.id === 'payments' || panel.id === 'refunds') && (
            <label>Currency
              <input value={currency} maxLength={3} placeholder="All currencies" onChange={(event) => setCurrency(event.target.value.toUpperCase())} />
            </label>
          )}

          {panel.id === 'payments' && <>
            <label>Outcome<select value={outcome} onChange={(event) => setOutcome(event.target.value)}><option value="">All outcomes</option><option value="SUCCEEDED">Succeeded</option><option value="DECLINED">Declined</option></select></label>
            <label>Payment source<select value={paymentKind} onChange={(event) => setPaymentKind(event.target.value)}><option value="">All sources</option><option value="RESERVATION">Reservation</option><option value="COMMERCE">Commerce</option></select></label>
          </>}

          <button type="submit">Apply filters</button>
          {panel.id === 'payments' && <button type="button" onClick={() => void exportCsv('payments')}><Download aria-hidden="true" /> Export payments CSV</button>}
          {panel.id === 'refunds' && <button type="button" onClick={() => void exportCsv('refunds')}><Download aria-hidden="true" /> Export refunds CSV</button>}
        </form>
      )}

      {error && <p className="oaw-error" role="alert">{error}</p>}
      {exportError && <p className="oaw-error" role="alert">{exportError}</p>}
      {exportMessage && <p role="status">{exportMessage}</p>}
      {managementMessage && <p role="status">{managementMessage}</p>}

      {loading && (
        <section className="oaw-surface" role="status">
          Loading operational records...
        </section>
      )}

      {(!loading || register) && (
        <>
          {record && (panel.id === 'finance'
            ? <FinanceAnalytics data={record} currency={appliedFilters.currency} />
            : <Summary data={record} />)}

          {register && (
            <section className="oaw-surface">
              <div className="oaw-section-heading">
                <h2>Records</h2>
                <span>{register.total.toLocaleString()} total</span>
              </div>

              <DataTable items={register.items}
                columns={panel.columns ?? []}
                onPassenger={panel.id === 'passengers'
                  ? setSelected
                  : undefined}
              />

              {panel.id === 'products' && (
                <AdminCommerceManagement
                  role={role}
                  onChanged={() => setRevision((value) => value + 1)}
                />
              )}

              <RegisterManagementActions
                key={`${panel.id}-${page}-${search}`}
                panel={panel.id}
                role={role}
                records={loading ? [] : register.items}
                onChanged={() => {
                  setManagementMessage('Administrative action completed successfully.')
                  setRevision((value) => value + 1)
                }}
              />

              <div className="oaw-pagination">
                <button type="button" disabled={page <= 1}
                  onClick={() => setPage((value) => value - 1)}>
                  <ArrowLeft aria-hidden="true" /> Previous
                </button>

                <span>Page {page} of {Math.max(
                  1,
                  Math.ceil(register.total / register.limit),
                )}</span>

                <button type="button"
                  disabled={page * register.limit >= register.total}
                  onClick={() => setPage((value) => value + 1)}>
                  Next <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {selected && (
        <PassengerAccount key={selected} id={selected}
          canManage={role === 'ADMIN'}
          onClose={() => setSelected('')}
          onChanged={() => setRevision((value) => value + 1)}
        />
      )}
    </>
  )
}

export default function AdminWorkspace({
  user,
  busy,
  error,
  onSignOut,
}: {
  user: Passenger
  busy: boolean
  error: string
  onSignOut: () => void
}) {
  const panels = getAdminPanels(user.role)
  const groups = getAdminPanelGroups(user.role)
  const [params, setParams] = useSearchParams()
  const [expanded, setExpanded] = useState(true)

  const panel = panels.find(
    (item) => item.id === params.get('panel'),
  ) ?? panels[0]

  const activePanelId = panel?.id

  // Always start a newly selected administration module at the top.
  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant',
    })

    document.querySelector<HTMLElement>('.oaw-main')?.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant',
    })

    document.querySelector<HTMLElement>('.oaw-layout')?.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant',
    })
  }, [activePanelId])

  return (
    <div className="oaw">
      <header className="oaw-header">
        <div>
          <span className="wordmark">ORVIA<span>.</span></span>
          <p>Administration command centre</p>
        </div>

        <div className="oaw-header-actions">
          <span className="oaw-role">
            <ShieldCheck aria-hidden="true" />
            {display(user.role)}
          </span>

          <button type="button" disabled={busy}
            onClick={onSignOut}>
            <LogOut aria-hidden="true" /> Sign out
          </button>
        </div>
      </header>

      <div className="oaw-layout">
        <aside className="oaw-sidebar">
          <div className="oaw-staff">
            <UserRound aria-hidden="true" />
            <strong>{user.firstName} {user.lastName}</strong>
            <small>{user.email}</small>
          </div>

          <button className="oaw-nav-toggle" type="button"
            aria-expanded={expanded}
            aria-controls="oaw-navigation"
            onClick={() => setExpanded((value) => !value)}>
            Workspace navigation <ChevronDown aria-hidden="true" />
          </button>

          {expanded && (
            <nav id="oaw-navigation" aria-label="Administration navigation">
              {groups.map((group) => <div className="oaw-nav-group" key={group.title}>
                <h2>{group.title}</h2>
                {group.panels.map((item) => (
                  <button type="button" key={item.id}
                    aria-current={panel?.id === item.id ? 'page' : undefined}
                    onClick={() => {
                      setParams({ panel: item.id })
                      window.scrollTo({
                        top: 0,
                        left: 0,
                        behavior: 'instant',
                      })
                      document.querySelector<HTMLElement>('.oaw-main')?.scrollTo({
                        top: 0,
                        left: 0,
                        behavior: 'instant',
                      })
                    }}>
                    <LayoutDashboard aria-hidden="true" />{item.title}
                  </button>
                ))}
              </div>)}
            </nav>
          )}

          <small>Authorized simulation personnel only.</small>
        </aside>

        <main className="oaw-main">
          {error && <p className="oaw-error" role="alert">{error}</p>}

          {panel ? (
            <AdminContent key={panel.id} panel={panel} role={user.role} />
          ) : (
            <section className="oaw-surface">
              <h1>Workspace unavailable</h1>
              <p>No enabled administration module exists for this role.</p>
            </section>
          )}

          <footer className="oaw-footer">
            ORVIA is a fictional interplanetary travel simulation.
            All management actions are subject to server-side authorization.
          </footer>
        </main>
      </div>
    </div>
  )
}
