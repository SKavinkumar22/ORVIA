import { useId, type ComponentProps, type ReactNode } from 'react'
import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('card', className)} {...props} />
}

export function Badge({ tone = 'neutral', className, ...props }: ComponentProps<'span'> & {
  tone?: 'neutral' | 'success' | 'warning' | 'error'
}) {
  return <span className={cn('badge', 'badge-' + tone, className)} {...props} />
}

export function Input({ label, hint, error, id, className, 'aria-describedby': describedBy, ...props }: ComponentProps<'input'> & {
  label: string
  hint?: string
  error?: string
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const description = [describedBy, hint && inputId + '-hint', error && inputId + '-error'].filter(Boolean).join(' ')

  return (
    <div className={cn('input-field', className)}>
      <label htmlFor={inputId}>{label}</label>
      <input {...props} id={inputId} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={description || undefined} />
      {hint && <p id={inputId + '-hint'}>{hint}</p>}
      {error && <p className="error-text" id={inputId + '-error'}>{error}</p>}
    </div>
  )
}

export function Accordion({ items }: { items: { title: string; content: ReactNode }[] }) {
  return (
    <div className="accordion">
      {items.map((item) => (
        <details key={item.title}>
          <summary>{item.title}<span aria-hidden="true" className="accordion-sign" /></summary>
          <div className="accordion-content">{item.content}</div>
        </details>
      ))}
    </div>
  )
}

export function LoadingState({ children = 'Loading…' }: { children?: ReactNode }) {
  return <div className="feedback" role="status"><LoaderCircle className="spinner" aria-hidden="true" />{children}</div>
}

export function ErrorState({ children }: { children: ReactNode }) {
  return <div className="feedback error-text" role="alert"><AlertCircle aria-hidden="true" />{children}</div>
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="feedback empty-state">
      <Inbox aria-hidden="true" />
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}
