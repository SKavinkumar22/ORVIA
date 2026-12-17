import {
  useState,
  type FormEvent,
} from 'react'
import {
  protectedRequest,
  errorMessage,
} from '@/lib/auth'
import type { AdminRecord } from '@/lib/administration'

type ManagementPanel =
  | 'inventory'
  | 'orders'
  | 'readiness'
  | 'passengers'
   | 'training-register'

function canManageRegister(
  panel: string,
  role: string,
): boolean {
  if (panel === 'inventory' || panel === 'orders') {
    return role === 'ADMIN' || role === 'INVENTORY_MANAGER'
  }

  if (panel === 'readiness') {
    return role === 'ADMIN' || role === 'MEDICAL_OFFICER'
  }

  if (panel === 'training-register') {
    return role === 'ADMIN' || role === 'TRAINER'
  }

  return panel === 'passengers' && role === 'ADMIN'
}

function stringField(
  record: AdminRecord,
  key: string,
): string {
  const value = record[key]
  return typeof value === 'string' ? value : ''
}

function recordIdentity(
  panel: string,
  record: AdminRecord,
): string {
  if (panel === 'inventory') return stringField(record, 'sku')
  if (panel === 'orders') return stringField(record, 'reference')
  if (panel === 'readiness') {
    return stringField(record, 'reservationId')
  }
  return stringField(record, 'id')
}

function recordTitle(
  panel: string,
  record: AdminRecord,
): string {
  if (panel === 'passengers') {
    return [
      stringField(record, 'firstName'),
      stringField(record, 'lastName'),
      stringField(record, 'email'),
    ].filter(Boolean).join(' — ')
  }

  return recordIdentity(panel, record)
}

function ActionForm({
  panel,
  record,
  onChanged,
  onClose,
}: {
  panel: ManagementPanel
  record: AdminRecord
  onChanged: () => void
  onClose: () => void
}) {
  const id = recordIdentity(panel, record)

  const [delta, setDelta] = useState('')
  const [assessment, setAssessment] = useState('')
  const [attendance, setAttendance] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [requestId, setRequestId] = useState(
    () => crypto.randomUUID(),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [completed, setCompleted] = useState(false)

  const adjustment = Number(delta)

  const validAdjustment =
    Number.isSafeInteger(adjustment) &&
    adjustment !== 0 &&
    Math.abs(adjustment) <= 10000

  const valid =
    Boolean(id) &&
    (
      panel === 'inventory'
        ? validAdjustment
        : panel === 'orders'
          ? record.state === 'PAYMENT_CONFIRMED'
          : panel === 'readiness'
            ? Boolean(assessment)
            : panel === 'training-register'
              ? Boolean(attendance) &&
                Boolean(stringField(record, 'reservationId')) &&
                record.cancelled !== true &&
                (
                  record.state === 'SCHEDULED' ||
                  record.state === 'IN_PROGRESS'
                )
            : title.trim().length >= 2 &&
              body.trim().length >= 2
    )

  function changed() {
    setConfirmed(false)
    setRequestId(crypto.randomUUID())
    setError('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()

    if (!valid || !confirmed || busy || completed) return

    setBusy(true)
    setError('')
    setMessage('')

    try {
      if (panel === 'inventory') {
        await protectedRequest(
          '/api/commerce/inventory',
          'POST',
          {
            sku: id,
            requestId,
            delta: adjustment,
          },
        )
      } else if (panel === 'orders') {
        await protectedRequest(
          `/api/commerce/orders/${encodeURIComponent(id)}/fulfill`,
          'POST',
        )
      } else if (panel === 'readiness') {
        await protectedRequest(
          `/api/training/${encodeURIComponent(id)}/assessment`,
          'POST',
          { state: assessment },
        )
      } else if (panel === 'training-register') {
        const travellerId = stringField(record, 'reservationId')
        await protectedRequest(
          `/api/training/${encodeURIComponent(travellerId)}/attendance`,
          'POST',
          { bookingId: id, state: attendance },
        )
      } else {
        await protectedRequest(
          `/api/admin/notifications/${encodeURIComponent(id)}/announcements`,
          'POST',
          {
            requestId,
            title: title.trim(),
            body: body.trim(),
          },
        )
      }

      setCompleted(true)
      setConfirmed(false)
      setMessage('Administrative action accepted by the server.')
      onChanged()

    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="oaw-action-form"
      onSubmit={(event) => void submit(event)}>

      <div className="oaw-section-heading">
        <h3>
          {panel === 'inventory'
            ? 'Adjust inventory'
            : panel === 'orders'
              ? 'Confirm simulated fulfilment'
              : panel === 'readiness'
                ? 'Record simulated assessment'
                : panel === 'training-register'
                  ? 'Record training attendance'
                  : 'Compose passenger announcement'}
        </h3>

        <button type="button" disabled={busy}
          onClick={onClose}>
          Close
        </button>
      </div>

      <p className="oaw-muted">
        Selected record: {recordTitle(panel, record)}
      </p>

      {error && (
        <p className="oaw-error" role="alert">{error}</p>
      )}

      {message && <p role="status">{message}</p>}

      {!completed && (
        <>
          <fieldset disabled={busy} className="oaw-fieldset">

            {panel === 'inventory' && (
              <>
                <p>Current on-hand stock: {typeof record.onHand === 'number' ? record.onHand.toLocaleString() : 'Unavailable'}</p>
                <p>Reserved stock: {typeof record.reserved === 'number' ? record.reserved.toLocaleString() : 'Unavailable'}</p>

                <label>
                  Stock adjustment quantity
                  <input
                    required
                    type="number"
                    min={-10000}
                    max={10000}
                    step={1}
                    value={delta}
                    onChange={(event) => {
                      setDelta(event.target.value)
                      changed()
                    }}
                  />
                </label>

                <p className="oaw-muted">
                  Positive values add stock. Negative values
                  remove stock. Existing server-side inventory
                  constraints remain enforced.
                </p>
              </>
            )}

            {panel === 'orders' && (
              <p>
                Record simulated fulfilment of this paid order.
                This does not arrange a real-world delivery.
              </p>
            )}

            {panel === 'readiness' && (
              <>
                <label>
                  Simulated assessment outcome
                  <select
                    required
                    value={assessment}
                    onChange={(event) => {
                      setAssessment(event.target.value)
                      changed()
                    }}
                  >
                    <option value="">Select outcome</option>
                    <option value="PENDING_REVIEW">
                      Pending review
                    </option>
                    <option value="DEMO_ASSESSMENT_COMPLETED">
                      Demonstration assessment completed
                    </option>
                    <option value="DEMO_FOLLOW_UP_REQUIRED">
                      Demonstration follow-up required
                    </option>
                  </select>
                </label>

                <p className="oaw-muted">
                  This is a fictional readiness simulation,
                  not medical clearance or certification.
                </p>
              </>
            )}

            {panel === 'training-register' && (
              <label>
                Attendance outcome
                <select required value={attendance}
                  onChange={(event) => {
                    setAttendance(event.target.value)
                    changed()
                  }}>
                  <option value="">Select permitted transition</option>
                  {record.state === 'SCHEDULED' &&
                    <option value="IN_PROGRESS">In progress</option>}
                  <option value="COMPLETED">Completed</option>
                  <option value="MISSED">Missed</option>
                </select>
                <small>The training service enforces session timing and valid status transitions.</small>
              </label>
            )}

            {panel === 'passengers' && (
              <>
                <label>
                  Announcement title
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value)
                      changed()
                    }}
                  />
                </label>

                <label>
                  Message
                  <textarea
                    required
                    minLength={2}
                    maxLength={1000}
                    value={body}
                    onChange={(event) => {
                      setBody(event.target.value)
                      changed()
                    }}
                  />
                </label>

                <section className="oaw-announcement-preview">
                  <small>MESSAGE PREVIEW</small>
                  <h4>{title || 'Announcement title'}</h4>
                  <p>{body || 'Your message will appear here.'}</p>
                </section>

                <p className="oaw-muted">
                  The existing communication service handles
                  recipient preferences and delivery processing.
                  Use only synthetic test recipients until
                  external delivery is separately authorized.
                </p>
              </>
            )}

            <label className="oaw-confirmation">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) =>
                  setConfirmed(event.target.checked)
                }
              />
              I confirm this action for the selected record.
            </label>

            <button
              type="submit"
              disabled={!valid || !confirmed || busy}
            >
              {busy ? 'Processing...' : 'Confirm action'}
            </button>
          </fieldset>
        </>
      )}
    </form>
  )
}

export function RegisterManagementActions({
  panel,
  role,
  records,
  onChanged,
}: {
  panel: string
  role: string
  records: AdminRecord[]
  onChanged: () => void
}) {
  const [selected, setSelected] = useState('')

  if (!canManageRegister(panel, role)) return null

  const eligible = records.filter((record) =>
    Boolean(recordIdentity(panel, record)) &&
    (
      panel !== 'orders' ||
      record.state === 'PAYMENT_CONFIRMED'
    ) &&
    (
      panel !== 'training-register' ||
      (
        Boolean(stringField(record, 'reservationId')) &&
        record.cancelled !== true &&
        (
          record.state === 'SCHEDULED' ||
          record.state === 'IN_PROGRESS'
        )
      )
    ),
  )

  const record = eligible.find(
    (item) => recordIdentity(panel, item) === selected,
  )

  return (
    <section className="oaw-surface oaw-register-actions">
      <h2>
          {panel === 'passengers'
          ? 'Passenger announcements'
            : panel === 'training-register'
              ? 'Record training attendance'
          : 'Management actions'}
      </h2>

      {!eligible.length ? (
        <p className="oaw-muted">
          No eligible records on the current page.
        </p>
      ) : (
        <>
          {!record && (
            <label>
              Select record from the current page
              <select
                value=""
                onChange={(event) =>
                  setSelected(event.target.value)
                }
              >
                <option value="">Choose a record</option>
                {eligible.map((item) => {
                  const id = recordIdentity(panel, item)

                  return (
                    <option key={id} value={id}>
                      {recordTitle(panel, item)}
                    </option>
                  )
                })}
              </select>
            </label>
          )}

          {record && (
            <ActionForm
              key={selected}
              panel={panel as ManagementPanel}
              record={record}
              onChanged={onChanged}
              onClose={() => setSelected('')}
            />
          )}
        </>
      )}
    </section>
  )
}
