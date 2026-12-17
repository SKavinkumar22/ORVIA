import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Bell, Check, CheckCheck, CircleHelp, Send, Sparkles } from 'lucide-react'
import { errorMessage, protectedRequest } from '@/lib/auth'
import { PassengerHeader } from './premium-catalog'

type NotificationItem = {
  id: string
  category: string
  title: string
  body: string
  href: string | null
  createdAt: string
  readAt: string | null
}
type NotificationPage = {
  items: NotificationItem[]
  total: number
  page: number
  limit: number
  unreadCount: number
}
type EmailPreferences = { transactionalEmail: boolean; announcementEmail: boolean }
type Message = { role: 'passenger' | 'concierge'; content: string; mode?: 'provider' | 'knowledge'; unavailable?: boolean }

const suggested = [
  'How do I review a cancellation or refund?',
  'What should I check before departure?',
  'How are simulated instalments shown?',
  'Where can I find baggage information?',
]

function displayDate(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }) + ' UTC'
}

export function NotificationCenter({ changed }: { changed: (count: number) => void }) {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<NotificationPage>()
  const [preferences, setPreferences] = useState<EmailPreferences>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      protectedRequest<NotificationPage>(`/api/notifications?page=${page}&limit=20`),
      protectedRequest<EmailPreferences>('/api/notifications/email-preferences'),
    ]).then(([notifications, emailPreferences]) => {
      if (!active) return
      setData(current => {
        const rows = page === 1 ? notifications.items : [...(current?.items ?? []), ...notifications.items]
        return { ...notifications, items: [...new Map(rows.map(item => [item.id, item])).values()] }
      })
      setPreferences(emailPreferences)
      changed(notifications.unreadCount)
      setError('')
    }).catch(failure => {
      if (active) setError(errorMessage(failure))
    })
    return () => { active = false }
  }, [page, attempt, changed])

  async function markOne(item: NotificationItem) {
    if (item.readAt || busy) return
    setBusy(true)
    try {
      await protectedRequest(`/api/notifications/${item.id}/read`, 'PATCH')
      setData(current => current ? {
        ...current,
        unreadCount: Math.max(0, current.unreadCount - 1),
        items: current.items.map(row => row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row),
      } : current)
      changed(Math.max(0, (data?.unreadCount ?? 1) - 1))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function markAll() {
    if (busy) return
    setBusy(true)
    try {
      await protectedRequest('/api/notifications/read-all', 'POST')
      setData(current => current ? {
        ...current,
        unreadCount: 0,
        items: current.items.map(row => ({ ...row, readAt: row.readAt ?? new Date().toISOString() })),
      } : current)
      changed(0)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function updatePreference(key: keyof EmailPreferences, value: boolean) {
    if (!preferences || busy) return
    setBusy(true)
    const updated = { ...preferences, [key]: value }
    try {
      const saved = await protectedRequest<EmailPreferences>('/api/notifications/email-preferences', 'PUT', updated)
      setPreferences(saved)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <section className="oc-centre" aria-labelledby="oc-notifications-title">
    <PassengerHeader id="oc-notifications-title" title="Notifications" description="Persistent updates for your journeys, payments, training, and orders." />
    <div className="oc-toolbar">
      <p aria-live="polite">{data ? `${data.unreadCount} unread · ${data.total} total` : 'Loading notifications'}</p>
      <button type="button" className="dx-chip" disabled={busy || !data?.unreadCount} onClick={() => void markAll()}>
        <CheckCheck size={16} aria-hidden="true" /> Mark all read
      </button>
    </div>
    {error && <p className="oc-error" role="alert">{error} <button type="button" onClick={() => retry(value => value + 1)}>Retry</button></p>}
    {!data && !error && <p role="status">Loading your passenger updates…</p>}
    {data?.items.length === 0 && <div className="oc-empty"><Bell aria-hidden="true" /><h2>You’re all caught up</h2><p>New reservation, payment, and mission updates will appear here.</p></div>}
    {data?.items.length ? <ol className="oc-notifications">
      {data.items.map(item => <li key={item.id} className={item.readAt ? 'is-read' : 'is-unread'}>
        <span className="oc-notification-mark" aria-hidden="true">{item.readAt ? <Check size={15} /> : <span />}</span>
        <div className="oc-notification-copy">
          <div className="oc-notification-heading"><span>{item.category.replaceAll('_', ' ')}</span><time dateTime={item.createdAt}>{displayDate(item.createdAt)}</time></div>
          <h2>{item.title}</h2><p>{item.body}</p>
          <div className="oc-notification-actions">
            {item.href && <Link to={item.href} onClick={() => void markOne(item)}>Open update</Link>}
            {!item.readAt && <button type="button" disabled={busy} onClick={() => void markOne(item)}>Mark read</button>}
          </div>
        </div>
      </li>)}
    </ol> : null}
    {data && data.total > page * data.limit && <button type="button" className="dx-chip" onClick={() => setPage(value => value + 1)}>Load older updates</button>}
    <section className="oc-preferences" aria-labelledby="oc-email-title">
      <div><p className="dx-kicker">COMMUNICATIONS</p><h2 id="oc-email-title">Email preferences</h2><p>Transactional messages are managed separately from optional announcements.</p></div>
      {preferences ? <>
        <label><input type="checkbox" checked={preferences.transactionalEmail} disabled={busy} onChange={event => void updatePreference('transactionalEmail', event.target.checked)} /> Transactional journey and payment email</label>
        <label><input type="checkbox" checked={preferences.announcementEmail} disabled={busy} onChange={event => void updatePreference('announcementEmail', event.target.checked)} /> Passenger announcements</label>
      </> : <p role="status">Loading preferences…</p>}
    </section>
  </section>
}

export function ConciergePanel() {
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const transcript = useRef<HTMLDivElement>(null)

  useEffect(() => {
    transcript.current?.scrollTo({ top: transcript.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  async function ask(value: string) {
    const text = value.trim()
    if (text.length < 2 || text.length > 1200 || busy) return
    setQuestion('')
    setError('')
    setMessages(current => [...current, { role: 'passenger', content: text }])
    setBusy(true)
    try {
      const response = await protectedRequest<{ mode: 'provider' | 'knowledge'; answer: string; providerUnavailable?: boolean }>(
        '/api/concierge', 'POST', { question: text },
      )
      setMessages(current => [...current, {
        role: 'concierge',
        content: response.answer,
        mode: response.mode,
        unavailable: response.providerUnavailable,
      }])
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void ask(question)
  }

  return <section className="oc-concierge" aria-labelledby="oc-concierge-title">
    <PassengerHeader id="oc-concierge-title" title="Passenger concierge" description="Get guidance on ORVIA’s fictional journeys, preparation, billing, and passenger services." />
    <div className="oc-concierge-status"><Sparkles size={16} aria-hidden="true" /><span>Responses use authorized public ORVIA guidance only. The concierge cannot access your account or change bookings.</span></div>
    <div className="oc-transcript" ref={transcript} role="log" aria-label="Concierge conversation" aria-live="polite">
      {!messages.length && <div className="oc-welcome"><CircleHelp aria-hidden="true" /><h2>What can I clarify?</h2><p>Ask about destinations, training, baggage, simulated payments, or dashboard workflows.</p></div>}
      {messages.map((message, index) => <article key={index} className={`oc-message is-${message.role}`}>
        <span>{message.role === 'passenger' ? 'You' : `ORVIA concierge${message.mode === 'knowledge' ? ' · Knowledge mode' : message.mode === 'provider' ? ' · AI provider' : ''}`}</span>
        <p>{message.content}</p>
        {message.unavailable && <small>The configured provider is unavailable; this answer uses deterministic knowledge mode.</small>}
      </article>)}
      {busy && <p className="oc-thinking" role="status">Preparing a response…</p>}
    </div>
    {error && <p className="oc-error" role="alert">{error}</p>}
    {!messages.length && <div className="oc-suggestions" aria-label="Suggested questions">
      {suggested.map(item => <button key={item} type="button" disabled={busy} onClick={() => void ask(item)}>{item}</button>)}
    </div>}
    <form className="oc-compose" onSubmit={submit}>
      <label htmlFor="oc-question">Your question</label>
      <textarea id="oc-question" value={question} maxLength={1200} rows={3} disabled={busy} onChange={event => setQuestion(event.target.value)} placeholder="Ask a passenger-service question…" />
      <div><small>Do not include account details, credentials, medical information, or payment data.</small>
        <button type="submit" className="dx-primary" disabled={busy || question.trim().length < 2}><Send size={16} aria-hidden="true" /> {busy ? 'Sending…' : 'Ask concierge'}</button>
      </div>
    </form>
    {messages.length > 0 && <div className="oc-suggestions" aria-label="Suggested questions">
      {suggested.slice(0, 3).map(item => <button key={item} type="button" disabled={busy} onClick={() => void ask(item)}>{item}</button>)}
    </div>}
  </section>
}