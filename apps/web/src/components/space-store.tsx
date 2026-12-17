import { useSearchParams } from 'react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Backpack,
  ArrowRight,
  Check,
  Expand,
  SlidersHorizontal,
  X,
  Heart,
  Orbit,
  Package,
  Shirt,
  ShoppingBag,
  Sparkles,
  Utensils,
  Watch,
} from 'lucide-react'
import { protectedRequest, ApiError } from '@/lib/auth'
import { money } from './destinations/mission-catalog'
import { PassengerHeader } from './passenger/premium-catalog'
import { useReservationData } from './reservations/reservation-data'
import './space-store.css'

const api = '/api/commerce'
const icons = {
  APPAREL: Shirt,
  EQUIPMENT: Backpack,
  PERSONAL_CARE: Sparkles,
  NUTRITION: Utensils,
  ACCESSORIES: Watch,
  COLLECTIBLES: Orbit,
}
const categories = {
  APPAREL: 'Apparel',
  EQUIPMENT: 'Travel equipment',
  PERSONAL_CARE: 'Personal care',
  NUTRITION: 'Nutrition',
  ACCESSORIES: 'Accessories',
  COLLECTIBLES: 'Collectibles',
}
type Product = {
  slug: string
  name: string
  category: keyof typeof icons
  priceMinor: number
  summary: string
  description: string
  images: string[]
  active: boolean
  featured: boolean
  essential: boolean
  recommended: boolean
  saved: boolean
  missions: string[]
  variants: { sku: string; label: string; available: number }[]
}
type Line = {
  sku: string
  name: string
  label: string
  priceMinor: number
  quantity: number
}
type Cart = {
  lines: (Line & {
    changed: boolean
    available: number
    lineMinor: number
    slug: string
  })[]
  subtotalMinor: number
  totalMinor: number
  cartHash: string
}
type Store = { products: Product[]; cart: Cart; contact: string }
type Order = {
  reference: string
  state: string
  preference: string
  createdAt: string
  expiresAt: string
  lines: Line[]
  totalMinor: number
}
type Screen = 'Store' | 'Wishlist' | 'Cart' | 'My Orders' | 'Checkout' | 'Order'
const usd = (n: number) => money(String(n), 'USD')
const label = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (x) => x.toUpperCase())
const date = (s: string) =>
  new Date(s).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }) + ' UTC'
const inStock = (p: Product) => p.variants.some((v) => v.available)
// Shared journeys break ties only within a plausible shopping category or pairing.
const complements: Record<string, string[]> = {
  meal: ['hydration'],
  snacks: ['hydration'],
  hydration: ['meal', 'snacks'],
  helmet: ['flight-suit', 'gloves'],
  'flight-suit': ['helmet'],
  gloves: ['helmet'],
  backpack: ['hygiene'],
  hygiene: ['backpack'],
}
function relatedItems(item: Product, products: Product[]) {
  const candidates = new Map<string, Product>()
  const paired = complements[item.slug] ?? []
  const score = (p: Product) =>
    Number(item.category === p.category) * 8 +
    Number(paired.includes(p.slug)) * 4 +
    Number(p.missions.some((m) => item.missions.includes(m))) * 2 +
    Number(p.recommended)
  for (const p of products) {
    if (
      p.slug !== item.slug &&
      p.active &&
      inStock(p) &&
      (item.category === p.category || paired.includes(p.slug))
    )
      candidates.set(p.slug, p)
  }
  return [...candidates.values()]
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3)
}

function Artwork({ p, index = 0 }: { p: Product; index?: number }) {
  const Icon = icons[p.category]
  return p.images[index] ? (
    <img
      className="ss-image"
      src={'/media/products/' + p.images[index] + '.webp'}
      decoding="async"
      alt={
        {
          hydration:
            'Flexible hydration pouches beside a bottle and travel case',
          hygiene: 'Personal hygiene kit with toothbrush, comb and toiletries',
          meal: 'Space meal presentation with trays and sealed food packets',
        }[p.slug] ?? p.name + ' concept ' + (index + 1)
      }
    />
  ) : (
    <span className="ss-image ss-placeholder">
      <Icon size={48} aria-hidden="true" />
      <span>Artwork pending</span>
    </span>
  )
}
function Pager({
  page,
  count,
  change,
}: {
  page: number
  count: number
  change: (n: number) => void
}) {
  if (count <= 6) return null
  return (
    <div className="ss-row">
      <button
        className="dx-chip"
        disabled={page === 1}
        onClick={() => change(page - 1)}
      >
        Previous
      </button>
      Page {page} of {Math.ceil(count / 6)}
      <button
        className="dx-chip"
        disabled={page * 6 >= count}
        onClick={() => change(page + 1)}
      >
        Next
      </button>
    </div>
  )
}
function CheckoutSteps({ current }: { current: number }) {
  return (
    <ol aria-label="Checkout progress" className="ss-steps">
      {['Cart', 'Contact', 'Fulfilment', 'Review', 'Order'].map((name, i) => (
        <li
          key={name}
          aria-current={i + 1 === current ? 'step' : undefined}
          className={i + 1 < current ? 'ss-done' : ''}
        >
          <span>
            {i + 1 < current ? (
              <Check size={16} aria-label="Complete" />
            ) : (
              i + 1
            )}
          </span>
          <span className="ss-step-label">{name}</span>
        </li>
      ))}
    </ol>
  )
}

function StockChoice({
  p,
  cart,
  add,
}: {
  p: Product
  cart: Cart
  add: (sku: string, quantity: number, move: boolean) => void
}) {
  const [sku, select] = useState(
    p.variants.find((v) => v.available)?.sku ?? p.variants[0].sku,
  )
  const [qty, set] = useState(1)
  const v = p.variants.find((x) => x.sku === sku)!
  const existing = cart.lines.find((l) => l.sku === sku)?.quantity ?? 0
  const max = p.active ? Math.min(10, v.available) - existing : 0
  const amount = Math.max(1, Math.min(max, qty))
  return (
    <>
      <span className="ss-stock">
        {!p.active
          ? 'Unavailable'
          : v.available
            ? v.available + ' available'
            : 'Sold out'}
        {existing ? ' · ' + existing + ' in cart' : ''}
      </span>
      <strong>Choose an option</strong>
      <div className="ss-row">
        {p.variants.map((x) => (
          <button
            className="dx-chip"
            key={x.sku}
            aria-pressed={sku === x.sku}
            onClick={() => {
              select(x.sku)
              set(1)
            }}
          >
            {x.label}
            {!x.available ? ' · Sold out' : ''}
          </button>
        ))}
      </div>
      {max < 1 && (
        <p>
          {!p.active || !v.available
            ? 'This option is unavailable.'
            : 'Cart limit reached for this option. Review your cart to change the quantity.'}
        </p>
      )}
      <div className="ss-row ss-buy">
        <label>
          Quantity
          <select
            value={amount}
            disabled={max < 1}
            onChange={(e) => set(Number(e.target.value))}
          >
            {Array.from({ length: Math.max(1, max) }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
        </label>
        <button
          className="dx-primary"
          disabled={max < 1}
          onClick={() => add(sku, existing + amount, false)}
        >
          Add to cart
        </button>
        {p.saved && (
          <button
            className="dx-chip"
            disabled={max < 1}
            onClick={() => add(sku, existing + amount, true)}
          >
            Move to cart
          </button>
        )}
      </div>
      <details className="ss-specs">
        <summary>Specifications and mission themes</summary>
        <p>
          Option {v.label} · SKU {v.sku}
        </p>
        <p>
          {p.recommended ? 'Recommended for your journey' : 'Optional themes'} ·{' '}
          {p.missions.join(', ') || 'No linked missions'}
        </p>
        <p>
          Demo merchandise only. No real purchases, medical benefits or flight
          certification.
        </p>
      </details>
    </>
  )
}
function Gallery({ p }: { p: Product }) {
  const [index, show] = useState(0)
  const [zoomed, zoom] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <div>
      <Artwork p={p} index={index} />
      {!!p.images.length && (
        <dialog
          className="ss-zoom"
          ref={dialog}
          onClose={() => zoom(false)}
          aria-label={p.name}
        >
          <button className="dx-chip" onClick={() => dialog.current?.close()}>
            <X size={18} aria-hidden="true" />
            Close image
          </button>
          {zoomed && <Artwork p={p} index={index} />}
        </dialog>
      )}
      {p.images.length === 1 && (
        <p>Concept display only. Accessories shown are for illustration.</p>
      )}
      {!!p.images.length && (
        <div className="ss-row ss-gallery">
          <button
            className="dx-chip"
            onClick={() => {
              zoom(true)
              dialog.current?.showModal()
            }}
          >
            <Expand size={16} aria-hidden="true" />
            Enlarge
          </button>
          {p.images.length > 1 &&
            p.images.map((image, i) => (
              <button
                key={image}
                className="dx-chip"
                aria-pressed={index === i}
                onClick={() => show(i)}
              >
                View {i + 1}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
function OrderInfo({ order }: { order: Order }) {
  return (
    <div className="ss-record" data-state={order.state}>
      <strong>
        {label(order.state)} · {usd(order.totalMinor)}
      </strong>
      <p>
        Order {order.reference} · {date(order.createdAt)}
      </p>
      {order.lines.map((l) => (
        <p key={l.sku}>
          {l.quantity} × {l.name} · {l.label} · {usd(l.priceMinor)} each
        </p>
      ))}
      <p>Demo fulfilment · {label(order.preference)}</p>
      {order.state === 'CANCELLED' && (
        <p>Order cancelled. Reserved stock released. No payment was taken.</p>
      )}
      {order.state === 'PARTIALLY_REFUNDED' && (
        <p>A partial simulated refund has been recorded. The order remains unfulfilled.</p>
      )}
      {order.state === 'REFUNDED' && (
        <p>Order cancelled and refunded in the simulation. Eligible stock was restored; no real money was transferred.</p>
      )}
      {order.state === 'FULFILLED' && (
        <p>This order has been fulfilled and is no longer eligible for cancellation or refund.</p>
      )}
      {order.state === 'EXPIRED' && (
        <p>
          The 15-minute hold ended. Stock was released. Start a new order to try
          again.
        </p>
      )}
      {order.state === 'PENDING_PAYMENT' && (
        <p>
          Stock held until {date(order.expiresAt)}. No payment has been taken.
        </p>
      )}
    </div>
  )
}
export function SpaceStore() {
  const shop = useReservationData<Store>(api)
  const [params, navigate] = useSearchParams()
  const screens: Screen[] = [
    'Store',
    'Wishlist',
    'Cart',
    'My Orders',
    'Checkout',
    'Order',
  ]
  const requested = screens.find((s) => s === params.get('shop')) ?? 'Store'
  const reference = params.get('order') ?? ''
  const slug =
    requested === 'Store' || requested === 'Wishlist'
      ? params.get('product')
      : null
  const [page, setPage] = useState(1)
  const [filters, filter] = useState({
    search: '',
    category: '',
    price: '',
    availability: '',
    sort: 'Featured',
    collection: 'All products',
  })
  const [expanded, expand] = useState(false)
  const activeFilters = [
    filters.category,
    filters.price,
    filters.availability,
    filters.collection === 'All products' ? '' : filters.collection,
    filters.sort === 'Featured' ? '' : filters.sort,
  ].filter(Boolean)
  const returnTo = useRef<{ screen: Screen; y: number; slug: string } | null>(
    null,
  )
  const restore = useRef('')
  const [stage, step] = useState(1)
  const [preference, prefer] = useState('SPACEPORT')
  const [key, requestKey] = useState('')
  const screen =
    requested === 'Checkout' && (!key || shop.data?.cart.lines.length === 0)
      ? 'Cart'
      : requested === 'Order' && !/^[a-f0-9-]{36}$/.test(reference)
        ? 'My Orders'
        : requested
  const [busy, lock] = useState(false)
  const [message, notify] = useState('')
  const [error, fail] = useState('')
  const history = useReservationData<{ items: Order[]; count: number }>(
    screen === 'My Orders' ? api + '/orders?page=' + page : null,
  )
  const detail = useReservationData<Order>(
    screen === 'Order' ? api + '/orders/' + reference : null,
  )
  const current = detail.data
  const orders = history.data
  useEffect(() => {
    const pending = (current ? [current] : (orders?.items ?? [])).filter(
      (o) => o.state === 'PENDING_PAYMENT',
    )
    if (!pending.length) return
    const deadline = Math.min(...pending.map((o) => Date.parse(o.expiresAt)))
    const timer = setTimeout(
      () => {
        detail.retry()
        history.retry()
        shop.retry()
      },
      Math.max(1000, deadline - Date.now() + 200),
    )
    return () => clearTimeout(timer)
  }, [current, orders, detail, history, shop])
  function go(next: Screen, product = '', order = '') {
    navigate(
      {
        panel: 'commerce',
        shop: next,
        ...(product ? { product } : {}),
        ...(order ? { order } : {}),
      },
      { replace: screen === 'Checkout' && next === 'Order' },
    )
    if (screen !== next) setPage(1)
    notify('')
    fail('')
    if (screen !== next) returnTo.current = null
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  async function write(
    path: string,
    body: object,
    text: string,
    next?: Screen,
  ) {
    lock(true)
    fail('')
    notify('')
    try {
      const result = await protectedRequest<Order>(
        api + '/' + path,
        'POST',
        body,
      )
      if (next) go(next, '', next === 'Order' ? result.reference : '')
      notify(text)
      shop.retry()
      history.retry()
      detail.retry()
    } catch (e) {
      if (screen === 'Checkout') go('Cart')
      fail(
        e instanceof ApiError && e.status === 401
          ? 'Your session expired. Sign in again.'
          : e instanceof ApiError && e.status === 409
            ? 'Stock, price or order status changed. Review the latest details before continuing.'
            : e instanceof ApiError && e.status === 429
              ? 'Too many requests. Wait a minute and try again.'
              : screen === 'Checkout'
                ? 'We could not confirm your order. Check My Orders before trying again.'
                : 'Update could not be confirmed. Check the latest details and try again.',
      )
      shop.retry()
    } finally {
      lock(false)
    }
  }
  const data = shop.data
  const view = JSON.stringify([screen, slug, stage, reference])
  const lastView = useRef('')
  useLayoutEffect(() => {
    if (!data || view === lastView.current) return
    lastView.current = view
    const savedPosition = returnTo.current
    if (!slug && savedPosition?.screen === screen) {
      window.scrollTo({ top: savedPosition.y, behavior: 'instant' })
      restore.current = 'card-' + savedPosition.slug
    } else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [data, view, screen, slug])
  useEffect(() => {
    if (!data) return
    const target = restore.current
      ? document.getElementById(restore.current)
      : null
    restore.current = ''
    if (target) {
      target.focus()
      target.scrollIntoView({ block: 'nearest' })
    } else {
      const heading = document.getElementById('ss-title')
      const back = document.querySelector<HTMLButtonElement>('.ss-back')
      const belowFold =
        heading && heading.getBoundingClientRect().bottom > window.innerHeight
      ;(belowFold && back ? back : heading)?.focus({ preventScroll: true })
    }
  }, [data, screen, slug, stage])
  if (!data)
    return shop.error ? (
      <p role="alert">
        Space Store is unavailable. Check your connection and try again.
        <button className="dx-chip" onClick={shop.retry}>
          Retry store
        </button>
      </p>
    ) : (
      <p role="status">Loading Space Store…</p>
    )
  const { cart, products, contact } = data
  const product = products.find((p) => p.slug === slug)
  const saved = products.filter((p) => p.saved)
  const rows =
    screen === 'Wishlist'
      ? saved
      : products.filter(
          (p) =>
            p.active &&
            (!filters.category || p.category === filters.category) &&
            (!filters.search ||
              [p.name, p.summary, p.slug, ...p.variants.map((v) => v.sku)]
                .join(' ')
                .toLowerCase()
                .includes(filters.search.trim().toLowerCase())) &&
            (!filters.availability ||
              inStock(p) === (filters.availability === 'In stock')) &&
            (!filters.price ||
              (filters.price === 'Under $50'
                ? p.priceMinor < 5000
                : filters.price === '$50 to $150'
                  ? p.priceMinor >= 5000 && p.priceMinor <= 15000
                  : p.priceMinor > 15000)) &&
            (filters.collection === 'All products' ||
              (filters.collection === 'Featured'
                ? p.featured
                : filters.collection === 'Mission essentials'
                  ? p.essential
                  : p.recommended)),
        )
  if (filters.sort === 'Featured')
    rows.sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        Number(!!b.images.length) - Number(!!a.images.length),
    )
  const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / 6)))
  if (filters.sort === 'Price low to high')
    rows.sort((a, b) => a.priceMinor - b.priceMinor)
  if (filters.sort === 'Price high to low')
    rows.sort((a, b) => b.priceMinor - a.priceMinor)
  if (filters.sort === 'Name') rows.sort((a, b) => a.name.localeCompare(b.name))
  function update(field: string, value: string) {
    filter({ ...filters, [field]: value })
    setPage(1)
  }
  function save(p: Product) {
    return (
      <button
        className="dx-chip"
        id={'save-' + p.slug}
        aria-describedby={product ? undefined : 'name-' + p.slug}
        onClick={() => {
          restore.current = 'save-' + p.slug
          void write(
            'wishlist',
            { slug: p.slug, saved: !p.saved },
            p.saved ? 'Removed from wishlist.' : 'Saved to wishlist.',
          )
        }}
      >
        <Heart
          size={16}
          aria-hidden="true"
          fill={p.saved ? 'currentColor' : 'none'}
        />
        {p.saved ? 'Remove from wishlist' : 'Add to wishlist'}
      </button>
    )
  }
  const edit = (sku: string, quantity: number, move = false) =>
    write(
      'cart',
      { sku, quantity, move },
      quantity ? 'Cart updated.' : 'Item removed.',
      move ? 'Cart' : undefined,
    )
  const valid =
    cart.lines.length > 0 &&
    cart.lines.every((l) => !l.changed && l.available >= l.quantity)
  const summary = (
    <div className="ss-summary">
      <span>Subtotal {usd(cart.subtotalMinor)}</span>
      <strong>Total {usd(cart.totalMinor)}</strong>
    </div>
  )
  const select = (
    name: string,
    field: keyof typeof filters,
    options: string[],
  ) => (
    <label>
      {name}
      <select
        value={filters[field]}
        onChange={(e) => update(field, e.target.value)}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o || 'All'}
          </option>
        ))}
      </select>
    </label>
  )
  const related = product ? relatedItems(product, products) : []
  const open = (p: Product) => {
    if (!slug) returnTo.current = { screen, y: window.scrollY, slug: p.slug }
    go(screen, p.slug)
  }
  const list = screen === 'Store' || screen === 'Wishlist'
  const title =
    product?.name ??
    (screen === 'Store'
      ? 'Space Store'
      : screen === 'Order'
        ? 'Order details'
        : screen)
  return (
    <section className="ss" aria-labelledby="ss-title">
      {!product && (
        <PassengerHeader
          id="ss-title"
          title={title}
          description="Demo merchandise only. No real purchases, medical benefits or flight certification."
        />
      )}
      <fieldset disabled={busy} className="ss-body">
        <nav className="ss-row" aria-label="Space Store">
          {product && (
            <button className="dx-chip ss-back" onClick={() => go(screen)}>
              Back to {screen}
            </button>
          )}
          {(['Store', 'Wishlist', 'Cart', 'My Orders'] as const).map((t) => (
            <button
              className="dx-chip"
              key={t}
              aria-pressed={
                screen === t ||
                (screen === 'Checkout' && t === 'Cart') ||
                (screen === 'Order' && t === 'My Orders')
              }
              onClick={() => {
                go(t)
                shop.retry()
                history.retry()
              }}
            >
              {t === 'Cart' ? (
                <ShoppingBag size={16} aria-hidden="true" />
              ) : t === 'My Orders' ? (
                <Package size={16} aria-hidden="true" />
              ) : null}
              {t}
              {t === 'Cart'
                ? ' (' + cart.lines.reduce((a, l) => a + l.quantity, 0) + ')'
                : t === 'Wishlist'
                  ? ' (' + saved.length + ')'
                  : ''}
            </button>
          ))}
        </nav>
        {screen === 'Cart' && !!cart.lines.length && (
          <CheckoutSteps current={1} />
        )}
        {screen === 'Checkout' && <CheckoutSteps current={stage} />}
        {screen === 'Order' &&
          current?.state === 'PENDING_PAYMENT' &&
          message.startsWith('Step 5') && <CheckoutSteps current={5} />}
        {error && <p role="alert">{error}</p>}
        {(message || busy) && (
          <p role="status">{busy ? 'Updating…' : message}</p>
        )}
        {list && !product && (
          <>
            {screen === 'Store' && (
              <>
                <div className="ss-hero">
                  <span>ORVIA COLLECTION</span>
                  <h2>Mission essentials</h2>

                  <button
                    className="dx-primary"
                    onClick={() => {
                      update('collection', 'Mission essentials')
                      document.getElementById('ss-results')?.focus()
                    }}
                  >
                    Explore essentials{' '}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </div>
                <div className="ss-discovery" data-open={expanded}>
                  <div className="ss-row ss-collections">
                    {[
                      'All products',
                      'Featured',
                      'Mission essentials',
                      'For your journeys',
                    ].map((c) => (
                      <button
                        key={c}
                        className="dx-chip"
                        aria-pressed={filters.collection === c}
                        onClick={() => update('collection', c)}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="ss-filters">
                    <label>
                      Search
                      <input
                        type="search"
                        value={filters.search}
                        placeholder="Name or SKU"
                        onChange={(e) => update('search', e.target.value)}
                      />
                    </label>
                    <button
                      className="dx-chip ss-toggle"
                      aria-expanded={expanded}
                      onClick={() => expand(!expanded)}
                    >
                      <SlidersHorizontal size={16} aria-hidden="true" />
                      Filters {activeFilters.length || ''}
                    </button>
                    <label>
                      Category
                      <select
                        value={filters.category}
                        onChange={(e) => update('category', e.target.value)}
                      >
                        <option value="">All categories</option>
                        {Object.entries(categories).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    {select('Price', 'price', [
                      '',
                      'Under $50',
                      '$50 to $150',
                      'Over $150',
                    ])}
                    {select('Availability', 'availability', [
                      '',
                      'In stock',
                      'Sold out',
                    ])}
                    {select('Sort', 'sort', [
                      'Featured',
                      'Price low to high',
                      'Price high to low',
                      'Name',
                    ])}
                  </div>
                </div>
                {!!activeFilters.length && (
                  <p className="ss-active">
                    Applied ·{' '}
                    {activeFilters
                      .map((x) => categories[x as keyof typeof categories] ?? x)
                      .join(' · ')}
                  </p>
                )}
              </>
            )}
            <div className="ss-row ss-results">
              <h2 id="ss-results" tabIndex={-1} aria-live="polite">
                {rows.length} {rows.length === 1 ? 'product' : 'products'}
              </h2>
              {screen === 'Store' &&
                (!!activeFilters.length || !!filters.search) && (
                  <button
                    className="dx-chip"
                    onClick={() => {
                      filter({
                        search: '',
                        category: '',
                        price: '',
                        availability: '',
                        sort: 'Featured',
                        collection: 'All products',
                      })
                      setPage(1)
                    }}
                  >
                    Reset filters
                  </button>
                )}
            </div>
            {!rows.length && (
              <p>
                {screen === 'Wishlist'
                  ? 'No saved products yet.'
                  : filters.collection === 'For your journeys'
                    ? 'No matching recommendations for upcoming confirmed journeys.'
                    : 'No products match these filters.'}
              </p>
            )}
            {!rows.length && screen === 'Wishlist' && (
              <div>
                <button className="dx-primary" onClick={() => go('Store')}>
                  Browse products
                </button>
              </div>
            )}
            <div className="ss-grid">
              {rows.slice((currentPage - 1) * 6, currentPage * 6).map((p) => (
                <article key={p.slug}>
                  <button
                    id={'card-' + p.slug}
                    className="ss-product"
                    onClick={() => open(p)}
                  >
                    <Artwork p={p} />
                    <span>
                      {categories[p.category]}
                      {p.recommended
                        ? ' · Recommended'
                        : p.featured
                          ? ' · Featured'
                          : ''}
                    </span>
                    <strong id={'name-' + p.slug}>{p.name}</strong>
                    <small>{p.variants.map((v) => v.label).join(' · ')}</small>
                    <span className="ss-link">
                      View details <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  </button>
                  <p
                    className="ss-price"
                    data-available={p.active && inStock(p)}
                  >
                    <strong>{usd(p.priceMinor)}</strong>{' '}
                    {!p.active
                      ? 'Unavailable'
                      : inStock(p)
                        ? 'In stock'
                        : 'Sold out'}
                  </p>
                  {save(p)}
                </article>
              ))}
            </div>
            <Pager
              page={currentPage}
              count={rows.length}
              change={(n) => {
                setPage(n)
                document.getElementById('ss-results')?.focus()
              }}
            />
          </>
        )}
        {list && product && (
          <>
            <div className="ss-detail">
              <Gallery key={product.slug} p={product} />
              <div className="ss-copy">
                <span>{categories[product.category]}</span>
                <h1 id="ss-title" tabIndex={-1}>
                  {product.name}
                </h1>
                <strong className="ss-cost">{usd(product.priceMinor)}</strong>
                <StockChoice
                  key={product.slug}
                  p={product}
                  cart={cart}
                  add={edit}
                />
                <div className="ss-save">{save(product)}</div>
                <p>{product.description}</p>
              </div>
            </div>
            {!!related.length && (
              <section aria-label="Related products">
                <h2>Related products</h2>
                <div className="ss-related">
                  {related.map((p) => (
                    <button key={p.slug} onClick={() => open(p)}>
                      <Artwork p={p} />
                      <span>
                        <strong>{p.name}</strong>
                        <span>{usd(p.priceMinor)}</span>
                        <span>View details →</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {screen === 'Cart' &&
          (!cart.lines.length ? (
            <div className="ss-panel">
              <p>Your cart is empty.</p>
              <div>
                <button className="dx-primary" onClick={() => go('Store')}>
                  Browse products
                </button>
              </div>
            </div>
          ) : (
            <div className="ss-cart">
              <div className="ss-items">
                {cart.lines.map((l) => (
                  <article className="ss-line" key={l.sku}>
                    {products
                      .filter((p) => p.slug === l.slug)
                      .map((p) => (
                        <Artwork key={p.slug} p={p} />
                      ))}
                    <div className="ss-item">
                      <h2>{l.name}</h2>
                      <p>
                        {l.label} · {usd(l.priceMinor)} each · {l.available}{' '}
                        available
                      </p>
                      {l.changed && (
                        <button
                          className="dx-chip"
                          disabled={l.available < l.quantity}
                          onClick={() => edit(l.sku, l.quantity)}
                        >
                          Accept updated price
                        </button>
                      )}
                      {l.available < l.quantity && (
                        <p role="alert">
                          Reduce quantity or remove this unavailable item.
                        </p>
                      )}
                    </div>
                    <label>
                      Quantity
                      <select
                        aria-label={'Quantity for ' + l.name}
                        value={l.quantity}
                        disabled={!l.available}
                        id={'qty-' + l.sku}
                        onChange={(e) => {
                          restore.current = 'qty-' + l.sku
                          void edit(l.sku, Number(e.target.value))
                        }}
                      >
                        {Array.from(
                          {
                            length: Math.max(
                              l.quantity,
                              Math.min(10, l.available),
                            ),
                          },
                          (_, i) => (
                            <option key={i} disabled={i >= l.available}>
                              {i + 1}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <strong>{usd(l.lineMinor)}</strong>
                    <button
                      className="dx-chip"
                      aria-label={'Remove ' + l.name + ' ' + l.label}
                      onClick={() => edit(l.sku, 0)}
                    >
                      Remove
                    </button>
                  </article>
                ))}

                <button className="dx-chip" onClick={() => go('Store')}>
                  Continue shopping
                </button>
              </div>
              <div className="ss-cart-total">
                <aside aria-label="Order summary">
                  <h2>Order summary</h2>
                  {summary}
                  <p>
                    Stock is held for 15 minutes after you place your demo
                    order.
                  </p>
                </aside>
                <button
                  className="dx-primary"
                  disabled={!valid}
                  onClick={() => {
                    requestKey(crypto.randomUUID())
                    step(2)
                    go('Checkout')
                  }}
                >
                  Continue to checkout
                </button>
              </div>
            </div>
          ))}
        {screen === 'Checkout' && (
          <div className="ss-panel">
            <span>STEP {stage} OF 5</span>
            {stage === 2 ? (
              <>
                <h2>Review contact</h2>
                <strong>{contact}</strong>
                <p>
                  Your passenger account is the only order contact. No address
                  is needed.
                </p>
              </>
            ) : stage === 3 ? (
              <>
                <h2>Simulated fulfilment</h2>
                <p>
                  Choose how you would receive your items. No physical delivery
                  is arranged.
                </p>
                <div className="ss-row">
                  {['SPACEPORT', 'SIMULATED_DELIVERY'].map((mode) => (
                    <button
                      key={mode}
                      className="dx-chip"
                      aria-pressed={preference === mode}
                      onClick={() => prefer(mode)}
                    >
                      {mode === 'SPACEPORT'
                        ? 'Spaceport collection'
                        : 'Simulated delivery'}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2>Order summary</h2>
                <p>
                  {contact} · {label(preference)}
                </p>
                {cart.lines.map((l) => (
                  <p key={l.sku}>
                    {l.quantity} × {l.name} · {l.label} · {usd(l.lineMinor)}
                  </p>
                ))}
                {summary}
                <p>
                  Submitting holds stock for 15 minutes. No payment or real
                  delivery will occur.
                </p>
              </>
            )}
            {stage < 4 && summary}
            <div className="ss-row ss-actions">
              <button
                className="dx-chip"
                onClick={() => (stage === 2 ? go('Cart') : step(stage - 1))}
              >
                Back
              </button>
              {stage < 4 ? (
                <button className="dx-primary" onClick={() => step(stage + 1)}>
                  Continue
                </button>
              ) : (
                <button
                  className="dx-primary"
                  disabled={!valid}
                  onClick={() =>
                    write(
                      'checkout',
                      { requestId: key, cartHash: cart.cartHash, preference },
                      'Step 5 of 5 · Order placed. Payment pending.',
                      'Order',
                    )
                  }
                >
                  Place demo order
                </button>
              )}
            </div>
          </div>
        )}
        {screen === 'My Orders' &&
          (orders ? (
            <>
              {!orders.count && (
                <div className="ss-panel">
                  <p>No orders yet.</p>
                  <div>
                    <button className="dx-primary" onClick={() => go('Store')}>
                      Browse products
                    </button>
                  </div>
                </div>
              )}
              {orders.items.map((o) => (
                <article key={o.reference}>
                  <OrderInfo order={o} />
                  <button
                    className="dx-chip"
                    onClick={() => {
                      go('Order', '', o.reference)
                      detail.retry()
                    }}
                  >
                    View order
                  </button>
                </article>
              ))}
              <Pager page={page} count={orders.count} change={setPage} />
            </>
          ) : history.error ? (
            <p role="alert">
              Order history unavailable.
              <button className="dx-chip" onClick={history.retry}>
                Retry
              </button>
            </p>
          ) : (
            <p role="status">Loading orders…</p>
          ))}
        {screen === 'Order' &&
          (current ? (
            <>
              <OrderInfo order={current} />
              {import.meta.env.VITE_SANDBOX_PAYMENTS === 'true' && (current.state === 'PENDING_PAYMENT' || current.state === 'PAYMENT_CONFIRMED' || current.state === 'PARTIALLY_REFUNDED') && (
                <div className="ss-row">
                  <button className="dx-primary" onClick={() => navigate({panel:'billing',pay:current.reference})}>
                    {current.state === 'PENDING_PAYMENT' ? 'Proceed to payment' : 'View sandbox receipt'}
                  </button>
                  <span>Sandbox only · No real payment</span>
                </div>
              )}
              <div className="ss-row">
                <button className="dx-chip" onClick={() => go('My Orders')}>
                  Back to orders
                </button>
                {current.state === 'PENDING_PAYMENT' && (
                  <button
                    className="dx-chip"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Cancel this demo order and release stock?',
                        )
                      )
                        void write(
                          'orders/' + reference + '/cancel',
                          {},
                          'Order status updated.',
                        )
                    }}
                  >
                    Cancel order
                  </button>
                )}
                {(current.state === 'PAYMENT_CONFIRMED' || current.state === 'PARTIALLY_REFUNDED') && (
                  <button
                    className="dx-chip"
                    onClick={() => {
                      if (window.confirm('Cancel this paid, unfulfilled order and record a simulated refund? No real money will be transferred.')) {
                        void write(
                          'orders/' + reference + '/cancel-paid',
                          { requestId: crypto.randomUUID(), reason: 'Passenger requested paid order cancellation.' },
                          'Order cancellation and simulated refund recorded.',
                        )
                      }
                    }}
                  >
                    Cancel and refund order
                  </button>
                )}
              </div>
            </>
          ) : detail.error ? (
            <p role="alert">
              Order unavailable. Check My Orders or retry.
              <button className="dx-chip" onClick={detail.retry}>
                Retry
              </button>
            </p>
          ) : (
            <p role="status">Loading order…</p>
          ))}
      </fieldset>
    </section>
  )
}
