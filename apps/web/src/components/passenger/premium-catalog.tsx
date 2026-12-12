import { ArrowRight, Search, X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import '../destinations/destination-v2.css'

export function PassengerHeader({ id, title, description, eyebrow }: {
  id: string; title: string; description: string; eyebrow?: ReactNode
}) {
  return <header className="dx-page-header">
    {eyebrow && <p className="dx-kicker">{eyebrow}</p>}
    <h1 id={id} tabIndex={-1}>{title}</h1>
    <p>{description}</p>
  </header>
}

function catalogItemId(listId: string, slug: string) {
  return `${listId}-${slug}`
}

export function PremiumSearch({ id, listId, label, placeholder, query, change, first, select }: {
  id: string; listId: string; label: string; placeholder: string; query: string; first?: string;
  change: (value: string) => void; select: (slug: string) => void
}) {
  const search = useRef<HTMLInputElement>(null)
  return <div className="dx-search">
    <Search size={19} aria-hidden="true" />
    <label className="dx-sr" htmlFor={id}>{label}</label>
    <input id={id} type="search" ref={search} placeholder={placeholder} value={query} maxLength={100}
      autoComplete="off" aria-controls={listId} onChange={event => change(event.target.value)}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' && first) {
          event.preventDefault()
          document.getElementById(catalogItemId(listId, first))?.focus()
        }
        if (event.key === 'Enter' && first) select(first)
        if (event.key === 'Escape' && query) change('')
      }} />
    {query && <button type="button" className="dx-icon" aria-label="Clear search" title="Clear search" onClick={() => {
      change('')
      search.current?.focus()
    }}><X size={17} aria-hidden="true" /></button>}
  </div>
}

export function FilterChips<T extends string>({ label, options, selected, change }: {
  label: string; options: readonly (readonly [T, string])[]; selected: T; change: (option: T) => void
}) {
  return <div className="dx-filters" role="group" aria-label={label}>
    {options.map(([key, name]) => <button key={key} type="button" className="dx-chip"
      aria-pressed={selected === key} onClick={() => change(key)}>{name}</button>)}
  </div>
}

export type CatalogCard = { slug: string; title: string; detail: ReactNode; artwork: ReactNode; scientific?: boolean }

export function CatalogSelector({ title, searchId, listId, items, selected, select, empty }: {
  title: string; searchId: string; listId: string; items: CatalogCard[]; selected?: string;
  select: (slug: string) => void; empty: string
}) {
  return <section className="dx-index" aria-labelledby={`${listId}-heading`}>
    <header><h2 id={`${listId}-heading`}>{title}</h2>
      <p role="status">{items.length} {items.length === 1 ? 'result' : 'results'}</p></header>
    {items.length ? <ul id={listId} className="dx-items">
      {items.map((item, index) => <li key={item.slug}>
        <button id={catalogItemId(listId, item.slug)} type="button" aria-current={selected === item.slug ? 'true' : undefined}
          onClick={() => select(item.slug)} onKeyDown={event => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            event.preventDefault()
            const step = event.key === 'ArrowDown' ? 1 : -1
            if (index === 0 && step === -1) document.getElementById(searchId)?.focus()
            else document.getElementById(catalogItemId(listId, items[(items.length + index + step) % items.length].slug))?.focus()
          }}>
          <span className={`dx-card-art${item.scientific ? ' dx-scientific-art' : ''}`}>{item.artwork}</span>
          <span><strong>{item.title}</strong><small>{item.detail}</small></span>
          {selected === item.slug ? <ArrowRight size={15} aria-hidden="true" /> : <span />}
        </button>
      </li>)}
    </ul> : <p id={listId} className="dx-empty">{empty}</p>}
  </section>
}

export function CinematicHero({ id, title, eyebrow, image, caption, variant = '' }: {
  id: string; title: string; eyebrow: ReactNode; image: ReactNode; caption?: ReactNode; variant?: string
}) {
  return <div className={`dx-hero ${variant}`}>
    {image}
    <div><p className="dx-kicker">{eyebrow}</p><h2 id={id}>{title}</h2>
      {caption && <p className="dx-image-label">{caption}</p>}</div>
  </div>
}

export function MetricGrid({ items, className = '' }: {
  items: { label: string; icon?: ReactNode; value: ReactNode }[]; className?: string
}) {
  return <dl className={`dx-metrics ${className}`}>
    {items.map(({ label, icon, value }) => <div key={label}><dt>{icon}{label}</dt><dd>{value}</dd></div>)}
  </dl>
}

export function ComparisonPanel({ id, title, note, children }: {
  id: string; title: string; note?: string; children: ReactNode
}) {
  return <section className="dx-comparison" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>{note && <p>{note}</p>}<div>{children}</div>
  </section>
}
