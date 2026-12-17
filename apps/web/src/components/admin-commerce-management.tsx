import { useState, type FormEvent } from 'react'
import { errorMessage, protectedRequest } from '@/lib/auth'

type Mode =
  | 'create-product'
  | 'update-product'
  | 'create-variant'
  | 'update-variant'

const categories = [
  'APPAREL',
  'EQUIPMENT',
  'PERSONAL_CARE',
  'NUTRITION',
  'ACCESSORIES',
  'COLLECTIBLES',
]

const modes: { value: Mode; label: string }[] = [
  { value: 'create-product', label: 'Create product' },
  { value: 'update-product', label: 'Update product field' },
  { value: 'create-variant', label: 'Create variant' },
  { value: 'update-variant', label: 'Update variant label' },
]

const productFields = [
  'name',
  'category',
  'summary',
  'description',
  'priceMinor',
  'images',
  'featured',
  'essential',
  'active',
] as const

type ProductField = typeof productFields[number]

function integer(value: string, min: number, max: number) {
  if (!/^\d+$/.test(value)) {
    throw new Error('Enter a valid whole number.')
  }

  const parsed = Number(value)

  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`Value must be between ${min} and ${max}.`)
  }

  return parsed
}

function booleanValue(value: string) {
  if (value !== 'true' && value !== 'false') {
    throw new Error('Select Yes or No.')
  }
  return value === 'true'
}

function imagePaths(value: string) {
  const items = value.split('\n').map((item) => item.trim()).filter(Boolean)

  if (
    items.length > 8 ||
    items.some((item) => !/^\/media\/products\/[a-z0-9-]+\.png$/.test(item))
  ) {
    throw new Error('Use up to eight valid local product PNG paths.')
  }

  return items
}

function convert(field: ProductField, value: string) {
  if (field === 'priceMinor') return integer(value, 1, 1000000)
  if (field === 'images') return imagePaths(value)

  if (field === 'featured' || field === 'essential' || field === 'active') {
    return booleanValue(value)
  }

  return value.trim()
}

export function AdminCommerceManagement({
  role,
  onChanged,
}: {
  role: string
  onChanged: () => void
}) {
  const [mode, setMode] = useState<Mode>('create-product')
  const [values, setValues] = useState<Record<string, string>>({})
  const [field, setField] = useState<ProductField>('name')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  if (!['ADMIN', 'INVENTORY_MANAGER'].includes(role)) return null

  function change(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    setConfirmed(false)
    setError('')
    setMessage('')
  }

  function input(key: string, label: string, maxLength: number) {
    return <label>
      {label}
      <input required value={values[key] ?? ''}
        maxLength={maxLength}
        onChange={(event) => change(key, event.target.value)} />
    </label>
  }

  function productInput(key: ProductField) {
    if (key === 'category') {
      return <label key={key}>Category
        <select required value={values[key] ?? ''}
          onChange={(event) => change(key, event.target.value)}>
          <option value="">Choose category</option>
          {categories.map((item) =>
            <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>,
          )}
        </select>
      </label>
    }

    if (key === 'active' || key === 'essential' || key === 'featured') {
      return <label key={key}>{key}
        <select required value={values[key] ?? ''}
          onChange={(event) => change(key, event.target.value)}>
          <option value="">Choose</option>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      </label>
    }

    if (key === 'description' || key === 'images') {
      return <label key={key}>
        {key === 'images' ? 'Local image paths, one per line' : 'Description'}
        <textarea required={key !== 'images'}
          maxLength={4000}
          value={values[key] ?? ''}
          onChange={(event) => change(key, event.target.value)} />
      </label>
    }

    if (key === 'priceMinor') {
      return <label key={key}>Simulated price in USD cents
        <input required type="number" min={1} max={1000000} step={1}
          value={values[key] ?? ''}
          onChange={(event) => change(key, event.target.value)} />
      </label>
    }

    return <div key={key}>
      {input(key, key === 'name' ? 'Product name' : 'Summary',
        key === 'name' ? 100 : 300)}
    </div>
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !confirmed) return

    setBusy(true)
    setError('')
    setMessage('')

    try {
      const slug = (values.slug ?? '').trim()

      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60) {
        throw new Error('Enter a valid product slug.')
      }

      const base = '/api/commerce/admin/products'
      const path = `${base}/${encodeURIComponent(slug)}`

      if (mode === 'create-product') {
        const body = {
          slug,
          ...Object.fromEntries(
            productFields.map((key) => [key, convert(key, values[key] ?? '')]),
          ),
        }
        await protectedRequest(base, 'POST', body)
      } else if (mode === 'update-product') {
        await protectedRequest(path, 'PATCH', {
          [field]: convert(field, values[field] ?? ''),
        })
      } else {
        const sku = (values.sku ?? '').trim()

        if (!/^[A-Z0-9-]{1,60}$/.test(sku)) {
          throw new Error('Enter a valid uppercase SKU.')
        }

        if (mode === 'create-variant') {
          await protectedRequest(`${path}/variants`, 'POST', {
            sku,
            label: (values.label ?? '').trim(),
            openingStock: integer(values.openingStock ?? '', 0, 1000000),
          })
        } else {
          await protectedRequest(`${path}/variants/${encodeURIComponent(sku)}`, 'PATCH', {
            label: (values.label ?? '').trim(),
          })
        }
      }

      setMessage('Commerce catalogue change accepted by the server.')
      setConfirmed(false)
      setValues({})
      onChanged()

    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <section className="oaw-surface">
    <h2>Product and variant management</h2>
    <p className="oaw-muted">
      Manage simulated commerce products. Existing inventory, order,
      and price validation remains enforced by the server.
    </p>

    {error && <p className="oaw-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}

    <form className="oaw-action-form" onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy} className="oaw-fieldset">
        <label>Management action
          <select value={mode} onChange={(event) => {
            setMode(event.target.value as Mode)
            setValues({})
            setConfirmed(false)
            setError('')
            setMessage('')
          }}>
            {modes.map((item) =>
              <option key={item.value} value={item.value}>{item.label}</option>,
            )}
          </select>
        </label>

        {input('slug', 'Product slug', 60)}

        {mode === 'create-product' && productFields.map(productInput)}

        {mode === 'update-product' && <>
          <label>Field to update
            <select value={field} onChange={(event) => {
              setField(event.target.value as ProductField)
              setValues((current) => ({ slug: current.slug ?? '' }))
              setConfirmed(false)
            }}>
              {productFields.map((item) =>
                <option key={item} value={item}>{item}</option>,
              )}
            </select>
          </label>
          {productInput(field)}
        </>}

        {(mode === 'create-variant' || mode === 'update-variant') && <>
          {input('sku', 'Variant SKU', 60)}
          {input('label', 'Variant label', 100)}
        </>}

        {mode === 'create-variant' && <label>Opening stock
          <input required type="number" min={0} max={1000000}
            step={1} value={values.openingStock ?? ''}
            onChange={(event) => change('openingStock', event.target.value)} />
        </label>}

        <label className="oaw-confirmation">
          <input type="checkbox" checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)} />
          I confirm the selected catalogue change.
        </label>

        <button type="submit" disabled={!confirmed || busy}>
          {busy ? 'Saving...' : 'Save commerce change'}
        </button>
      </fieldset>
    </form>
  </section>
}
