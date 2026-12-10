import { test, expect } from '@playwright/test'
import { randomUUID, randomBytes } from 'node:crypto'

const WEB = 'http://localhost:5173'
const API = 'http://localhost:5001'
const MAIL = 'http://localhost:8025'

test.describe.configure({ mode: 'serial' })

const email = `orvia.browser.${randomUUID()}@example.com`
const password = randomBytes(24).toString('base64url')
const newPassword = randomBytes(24).toString('base64url')

type MailMessage = {
  ID: string
  Subject: string
  To: Array<{ Address: string }>
}

async function getMailLink(route: string): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const response = await fetch(
      `${MAIL}/api/v1/messages`,
      { signal: AbortSignal.timeout(5000) },
    )

    const inbox = await response.json()

    const messages = (
      (inbox.messages || []) as MailMessage[]
    ).filter(
      item => item.To.some(
        recipient => recipient.Address === email,
      ),
    )

    for (const message of messages) {
      const details = await fetch(
        `${MAIL}/api/v1/message/${message.ID}`,
        { signal: AbortSignal.timeout(5000) },
      ).then(result => result.json())

      const match = String(details.Text || '').match(
        new RegExp(
          `${route}#token=([A-Za-z0-9_-]{43})`,
        ),
      )

      if (match) {
        return `${WEB}${route}#token=${match[1]}`
      }
    }

    await new Promise(
      resolve => setTimeout(resolve, 1000),
    )
  }

  throw new Error('Expected test email not received.')
}

test('Unauthenticated dashboard access is blocked', async ({ page }) => {
  await page.goto(`${WEB}/dashboard`)

  await expect(page).toHaveURL(/\/login$/, {
    timeout: 15000,
  })
})

test('Passenger registration through browser', async ({ page }) => {
  await page.goto(`${WEB}/signup`)

  await page.getByLabel('First name').fill('Browser')
  await page.getByLabel('Last name').fill('Test')
  await page.getByLabel('Email address').fill(email)

  await page.getByLabel('Password', {
    exact: true,
  }).fill(password)

  await page.getByLabel('Confirm password', {
    exact: true,
  }).fill(password)

  await page.getByRole('checkbox').check()

  await page.getByRole('button', {
    name: 'Create account',
    exact: true,
  }).click()

  await expect(
    page.getByText(
      'If your email is eligible, you will receive a verification link. Already registered? Sign in or reset your password.',
    ),
  ).toBeVisible({ timeout: 15000 })
})

test('Unverified passenger cannot login', async ({ page }) => {
  await page.goto(`${WEB}/login`)

  await page.getByLabel('Email address').fill(email)

  await page.getByLabel('Password', {
    exact: true,
  }).fill(password)

  const responsePromise = page.waitForResponse(
    response =>
      response.url() === `${API}/api/auth/login` &&
      response.request().method() === 'POST',
  )

  await page.getByRole('button', {
    name: 'Sign in',
    exact: true,
  }).click()

  const response = await responsePromise

  expect(response.status()).toBe(403)

  await expect(
    page.getByRole('alert'),
  ).toBeVisible()

  await expect(page).toHaveURL(/\/login$/)
})

test('Email verification through browser', async ({ page }) => {
  test.setTimeout(60000)

  const link = await getMailLink('/verify-email')

  await page.goto(link)

  await page.getByRole('button', {
    name: 'Verify email',
    exact: true,
  }).click()

  await expect(
    page.getByText(
      'Email verified. You can now sign in.',
    ),
  ).toBeVisible({ timeout: 15000 })
})

test('Verified login, dashboard, refresh and logout', async ({ page }) => {
  await page.goto(`${WEB}/login`)

  await page.getByLabel('Email address').fill(email)

  await page.getByLabel('Password', {
    exact: true,
  }).fill(password)

  await page.getByRole('button', {
    name: 'Sign in',
    exact: true,
  }).click()

  await expect(page).toHaveURL(/\/dashboard$/)

  await expect(
    page.getByRole('heading', {
      name: 'Welcome, Browser.',
    }),
  ).toBeVisible()

  await expect(
    page.getByRole('heading', {
      name: 'Active sessions',
    }),
  ).toBeVisible()

  const cookies = await page.context().cookies(
    `${API}/api/auth/refresh`,
  )

  const refreshCookie = cookies.find(
    cookie => cookie.name === 'orvia_refresh',
  )

  expect(refreshCookie).toBeDefined()
  expect(refreshCookie?.httpOnly).toBe(true)
  expect(refreshCookie?.sameSite).toBe('Strict')
  expect(refreshCookie?.path).toBe('/api/auth')

  const storedTokens = await page.evaluate(() => ({
    local: Object.values(localStorage),
    session: Object.values(sessionStorage),
  }))

  const storedValues = [
    ...storedTokens.local,
    ...storedTokens.session,
  ]

  expect(
    storedValues.some(value =>
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./.test(value),
    ),
  ).toBe(false)

  expect(
    storedValues.some(value =>
      value.includes(refreshCookie!.value),
    ),
  ).toBe(false)

  await page.reload()

  await expect(
    page.getByRole('heading', {
      name: 'Welcome, Browser.',
    }),
  ).toBeVisible({ timeout: 15000 })

  await page.getByRole('button', {
    name: 'Sign out',
    exact: true,
  }).click()

  await expect(page).toHaveURL(/\/login$/)

  await page.goto(`${WEB}/dashboard`)

  await expect(page).toHaveURL(/\/login$/)
})

test('Password recovery email request', async ({ page }) => {
  await page.goto(`${WEB}/forgot-password`)

  await page.getByLabel('Email address').fill(email)

  await page.getByRole('button', {
    name: 'Send reset link',
    exact: true,
  }).click()

  await expect(
    page.getByText(
      'If your account is eligible, a password reset email will be sent.',
    ),
  ).toBeVisible({ timeout: 15000 })
})

test('Password reset through browser', async ({ page }) => {
  test.setTimeout(60000)

  const link = await getMailLink('/reset-password')

  await page.goto(link)

  await page.getByLabel('New password', {
    exact: true,
  }).fill(newPassword)

  await page.getByLabel('Confirm password', {
    exact: true,
  }).fill(newPassword)

  await page.getByRole('button', {
    name: 'Reset password',
    exact: true,
  }).click()

  await expect(
    page.getByText(
      'Password changed successfully. Please sign in again.',
    ),
  ).toBeVisible({ timeout: 15000 })
})

test('Old password rejected and new password accepted', async ({ page }) => {
  await page.goto(`${WEB}/login`)

  await page.getByLabel('Email address').fill(email)

  await page.getByLabel('Password', {
    exact: true,
  }).fill(password)

  const responsePromise = page.waitForResponse(
    response =>
      response.url() === `${API}/api/auth/login` &&
      response.request().method() === 'POST',
  )

  await page.getByRole('button', {
    name: 'Sign in',
    exact: true,
  }).click()

  const response = await responsePromise

  expect(response.status()).toBe(401)

  await expect(
    page.getByRole('alert'),
  ).toBeVisible()

  await page.getByLabel('Password', {
    exact: true,
  }).fill(newPassword)

  await page.getByRole('button', {
    name: 'Sign in',
    exact: true,
  }).click()

  await expect(page).toHaveURL(/\/dashboard$/)

  await expect(
    page.getByRole('heading', {
      name: 'Welcome, Browser.',
    }),
  ).toBeVisible()

  await page.getByRole('button', {
    name: 'Sign out',
    exact: true,
  }).click()

  await expect(page).toHaveURL(/\/login$/)
})

test('Authentication pages fit mobile and desktop screens', async ({ page }) => {
  test.setTimeout(120000)

  const sizes = [
    { width: 320, height: 700 },
    { width: 375, height: 812 },
    { width: 430, height: 932 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1366, height: 768 },
    { width: 1920, height: 1080 },
    { width: 3840, height: 2160 },
  ]

  for (const size of sizes) {
    await page.setViewportSize(size)

    for (const route of ['/login', '/signup']) {
      await page.goto(`${WEB}${route}`)

      await expect(
        page.getByRole('heading', { level: 1 }),
      ).toBeVisible()

      const fits = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          window.innerWidth + 1,
      )

      expect(
        fits,
        `${route} overflows at ${size.width}px`,
      ).toBe(true)
    }

    console.log(
      `PASS: Login and signup at ${size.width}px`,
    )
  }
})
