import { useState, type FormEvent } from 'react'

import {
  ShieldCheck,
  Save,
  UserRound,
  CheckCircle,
  Settings,
} from 'lucide-react'

import {
  updatePassengerProfile,
  type PassengerUpdate,
  type ProfileResponse,
} from '@/lib/passenger'

import {
  ApiError,
  errorMessage,
} from '@/lib/auth'

type FormValues = {
  firstName: string
  lastName: string
  phone: string
  nationality: string
  country: string
  city: string
  timezone: string
  language: string
}

type FieldName = keyof FormValues

interface Props {
  data: ProfileResponse
  onSaved: (data: ProfileResponse) => void
  onUnauthorized: () => void
  preferencesOnly?: boolean
}

function formValues(data: ProfileResponse): FormValues {
  const profile = data.profile

  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone ?? '',
    nationality: profile.nationality ?? '',
    country: profile.country ?? '',
    city: profile.city ?? '',
    timezone: profile.timezone ?? '',
    language: profile.language || 'en',
  }
}

const personalFields = [
  'firstName',
  'lastName',
  'phone',
  'nationality',
  'country',
  'city',
] as const

const preferenceFields = [
  'timezone',
  'language',
] as const

const languageOptions = [
  ['en', 'English'],
  ['en-IN', 'English (India)'],
  ['ta', 'Tamil'],
  ['hi', 'Hindi'],
  ['te', 'Telugu'],
  ['ml', 'Malayalam'],
  ['kn', 'Kannada'],
  ['fr', 'French'],
  ['de', 'German'],
  ['es', 'Spanish'],
  ['ja', 'Japanese'],
  ['ko', 'Korean'],
  ['zh', 'Chinese'],
  ['ar', 'Arabic'],
] as const

const fallbackTimezones = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Calcutta',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
]

function availableTimezones() {
  try {
    return Array.from(new Set([
      'UTC',
      'Asia/Kolkata',
      ...Intl.supportedValuesOf('timeZone'),
    ]))
  } catch {
    return fallbackTimezones
  }
}

const timezones = availableTimezones()

export function PassengerProfileEditor({
  data,
  onSaved,
  onUnauthorized,
  preferencesOnly = false,
}: Props) {
  const [values, setValues] = useState<FormValues>(
    () => formValues(data),
  )

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const original = formValues(data)

  const editableFields: readonly FieldName[] =
    preferencesOnly
      ? preferenceFields
      : [...personalFields, ...preferenceFields]

  const dirty = editableFields.some(
    field => values[field].trim() !== original[field],
  )

  function change(field: FieldName, value: string) {
    setValues(previous => ({
      ...previous,
      [field]: value,
    }))

    setNotice('')
    setError('')
  }

  function cancel() {
    setValues(formValues(data))
    setError('')
    setNotice('Unsaved changes discarded.')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (saving || !dirty) return

    setNotice('')
    setError('')

    const normalized = Object.fromEntries(
      Object.entries(values).map(
        ([key, value]) => [key, value.trim()],
      ),
    ) as FormValues

    if (!preferencesOnly) {
      if (!normalized.firstName || !normalized.lastName) {
        setError('First name and last name are required.')
        return
      }

      if (
        normalized.phone &&
        !/^\+[1-9]\d{7,14}$/.test(normalized.phone)
      ) {
        setError('Enter a valid international phone number.')
        return
      }
    }

    if (
      normalized.language.length < 2 ||
      normalized.language.length > 20 ||
      !/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/
        .test(normalized.language)
    ) {
      setError('Enter a valid language preference.')
      return
    }

    try {
      Intl.getCanonicalLocales(normalized.language)

      if (normalized.timezone) {
        new Intl.DateTimeFormat('en', {
          timeZone: normalized.timezone,
        })
      }
    } catch {
      setError('Enter a valid timezone or language code.')
      return
    }

    const payload: PassengerUpdate = {}

    for (const field of editableFields) {
      if (normalized[field] !== original[field]) {
        payload[field] = normalized[field]
      }
    }

    if (Object.keys(payload).length === 0) return

    setSaving(true)

    try {
      const result = await updatePassengerProfile(payload)

      onSaved(result)
      setValues(formValues(result))

      setNotice(
        preferencesOnly
          ? 'Preferences saved successfully.'
          : 'Profile updated successfully.',
      )
    } catch (failure) {
      if (
        failure instanceof ApiError &&
        failure.status === 401
      ) {
        onUnauthorized()
      } else {
        setError(errorMessage(failure))
      }
    } finally {
      setSaving(false)
    }
  }

  function field(
    name: FieldName,
    label: string,
    options: {
      required?: boolean
      maxLength?: number
      type?: string
      placeholder?: string
      autoComplete?: string
    } = {},
  ) {
    const id = `orvia-${name}`

    return (
      <div className="od-form-field">
        <label htmlFor={id}>
          {label}
          {options.required && (
            <span aria-hidden="true"> *</span>
          )}
        </label>

        <input
          id={id}
          name={name}
          type={options.type ?? 'text'}
          value={values[name]}
          required={options.required}
          maxLength={options.maxLength ?? 100}
          placeholder={options.placeholder}
          autoComplete={options.autoComplete}
          disabled={saving}
          onChange={event => change(
            name,
            event.target.value,
          )}
        />
      </div>
    )
  }

  return (
    <section className="od-panel od-editor">
      <p className="od-eyebrow">
        {preferencesOnly
          ? 'PASSENGER PREFERENCES'
          : 'PERSONAL INFORMATION'}
      </p>

      <h1>
        {preferencesOnly
          ? 'Account settings'
          : 'My profile'}
      </h1>

      {!preferencesOnly && (
        <div className="od-profile-identity">
          <div
            className="od-avatar od-avatar-large"
            aria-hidden="true"
          >
            <UserRound />
          </div>

          <div>
            <h2>
              {data.profile.firstName}
              {' '}
              {data.profile.lastName}
            </h2>

            <p className="od-verified">
              <ShieldCheck aria-hidden="true" />
              Verified passenger
            </p>
          </div>
        </div>
      )}

      <form className="od-editor-form" onSubmit={save}>
        <fieldset disabled={saving}>
          {!preferencesOnly && (
            <>
              <legend>Personal information</legend>

              <div className="od-form-grid">
                {field('firstName', 'First name', {
                  required: true,
                  autoComplete: 'given-name',
                })}

                {field('lastName', 'Last name', {
                  required: true,
                  autoComplete: 'family-name',
                })}

                <div className="od-form-field od-full-field">
                  <label htmlFor="orvia-verified-email">
                    Email address
                  </label>

                  <input
                    id="orvia-verified-email"
                    type="email"
                    value={data.profile.email}
                    readOnly
                    aria-describedby="orvia-email-note"
                  />

                  <small id="orvia-email-note">
                    Verified email. Email changes require
                    a separate verification process.
                  </small>
                </div>

                {field('phone', 'Phone number (optional)', {
                  type: 'tel',
                  maxLength: 16,
                  placeholder: '+919876543210',
                  autoComplete: 'tel',
                })}

                {field('nationality', 'Nationality', {
                  placeholder: 'Enter nationality',
                })}

                {field('country', 'Country of residence', {
                  autoComplete: 'country-name',
                })}

                {field('city', 'City', {
                  autoComplete: 'address-level2',
                })}
              </div>
            </>
          )}
        </fieldset>

        <fieldset disabled={saving}>
          <legend>
            <Settings aria-hidden="true" />
            Language and timezone
          </legend>

          <div className="od-form-grid">
            <div className="od-form-field">
              <label htmlFor="orvia-language">
                Preferred language
              </label>

              <input
                id="orvia-language"
                name="language"
                list="orvia-language-options"
                value={values.language}
                required
                maxLength={20}
                aria-describedby="orvia-language-note"
                onChange={event => change(
                  'language',
                  event.target.value,
                )}
              />

              <datalist id="orvia-language-options">
                {languageOptions.map(([code, label]) => (
                  <option
                    key={code}
                    value={code}
                    label={label}
                  />
                ))}
              </datalist>

              <small id="orvia-language-note">
                Saved preference. Interface translation
                is not yet available.
              </small>
            </div>

            <div className="od-form-field">
              <label htmlFor="orvia-timezone">
                Timezone
              </label>

              <input
                id="orvia-timezone"
                name="timezone"
                list="orvia-timezone-options"
                value={values.timezone}
                maxLength={100}
                placeholder="Asia/Kolkata"
                onChange={event => change(
                  'timezone',
                  event.target.value,
                )}
              />

              <datalist id="orvia-timezone-options">
                {timezones.map(timezone => (
                  <option key={timezone} value={timezone} />
                ))}
              </datalist>

              <small>
                Select or enter an IANA timezone identifier.
              </small>
            </div>
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="od-form-error">
            {error}
          </p>
        )}

        {notice && (
          <p role="status" className="od-verified">
            <CheckCircle aria-hidden="true" />
            {notice}
          </p>
        )}

        <div className="od-form-actions">
          <p className="od-muted">
            {dirty
              ? 'You have unsaved changes.'
              : 'All changes are saved.'}
          </p>

          <button
            type="button"
            className="od-button"
            disabled={saving || !dirty}
            onClick={cancel}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="od-button od-primary"
            disabled={saving || !dirty}
          >
            <Save aria-hidden="true" />
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  )
}