import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { randomUUID, randomBytes } from 'node:crypto'

const WEB = 'http://localhost:5173'
const API = 'http://localhost:5001'
const MAIL = 'http://localhost:8025'

test('Cross-tab authentication and dashboard security', async ({ browser, request }) => {
  test.setTimeout(120000)

  const email =
    `orvia.security.${randomUUID()}@example.com`

  const password =
    randomBytes(24).toString('base64url')

  const context = await browser.newContext()

  try {
    const registration = await request.post(
      `${API}/api/auth/register`,
      {
        headers: { Origin: WEB },
        data: {
          firstName: 'Security',
          lastName: 'Test',
          email,
          password,
        },
      },
    )

    expect(registration.status()).toBe(201)

    console.log('PASS: Disposable passenger registered')

    let token = ''

    for (let attempt = 0; attempt < 15; attempt++) {
      const inbox = await request.get(
        `${MAIL}/api/v1/messages`,
      )

      const data = await inbox.json()

      const message = (data.messages || []).find(
        (item: {
          To: Array<{ Address: string }>
        }) => item.To.some(
          recipient => recipient.Address === email,
        ),
      )

      if (message) {
        const details = await request.get(
          `${MAIL}/api/v1/message/${message.ID}`,
        )

        const mail = await details.json()

        token = String(mail.Text || '').match(
          /#token=([A-Za-z0-9_-]{43})/,
        )?.[1] || ''

        if (token) break
      }

      await new Promise(
        resolve => setTimeout(resolve, 1000),
      )
    }

    expect(token).toHaveLength(43)

    const verification = await request.post(
      `${API}/api/auth/verify-email`,
      {
        headers: { Origin: WEB },
        data: { token },
      },
    )

    expect(verification.status()).toBe(200)

    console.log('PASS: Passenger verified')

    const firstTab = await context.newPage()

    await firstTab.goto(`${WEB}/login`)

    await firstTab.getByLabel(
      'Email address',
    ).fill(email)

    await firstTab.getByLabel(
      'Password',
      { exact: true },
    ).fill(password)

    await firstTab.getByRole('button', {
      name: 'Sign in',
      exact: true,
    }).click()

    await expect(
      firstTab.getByRole('heading', {
        name: 'Welcome, Security.',
      }),
    ).toBeVisible()

    console.log('PASS: Authenticated dashboard loaded')

    for (const viewport of [
      { width: 320, height: 700 },
      { width: 1366, height: 768 },
    ]) {
      await firstTab.setViewportSize(viewport)

      const results = await new AxeBuilder({
        page: firstTab,
      })
        .withTags([
          'wcag2a',
          'wcag2aa',
          'wcag21a',
          'wcag21aa',
        ])
        .analyze()

      expect(
        results.violations.map(violation => ({
          id: violation.id,
          targets: violation.nodes.map(
            node => node.target,
          ),
        })),
      ).toEqual([])

      const fits = await firstTab.evaluate(
        () => document.documentElement.scrollWidth
          <= window.innerWidth + 1,
      )

      expect(fits).toBe(true)

      console.log(
        `PASS: Dashboard accessibility and layout at ${viewport.width}px`,
      )
    }

    const secondTab = await context.newPage()

    await secondTab.goto(`${WEB}/dashboard`)

    await expect(
      secondTab.getByRole('heading', {
        name: 'Welcome, Security.',
      }),
    ).toBeVisible()

    console.log('PASS: Shared browser session')

    await Promise.all([
      firstTab.reload(),
      secondTab.reload(),
    ])

    await Promise.all([
      expect(
        firstTab.getByRole('heading', {
          name: 'Welcome, Security.',
        }),
      ).toBeVisible({ timeout: 20000 }),

      expect(
        secondTab.getByRole('heading', {
          name: 'Welcome, Security.',
        }),
      ).toBeVisible({ timeout: 20000 }),
    ])

    console.log('PASS: Concurrent tab session restoration')

    await firstTab.getByRole('button', {
      name: 'Sign out',
      exact: true,
    }).click()

    await expect(firstTab).toHaveURL(
      /\/login$/,
    )

    await expect(secondTab).toHaveURL(
      /\/login$/,
      { timeout: 15000 },
    )

    console.log('PASS: Cross-tab logout notification')

    await secondTab.goto(`${WEB}/dashboard`)

    await expect(secondTab).toHaveURL(
      /\/login$/,
    )

    console.log('PASS: Protected access blocked after logout')

    const cookies = await context.cookies(
      `${API}/api/auth/refresh`,
    )

    expect(
      cookies.some(
        cookie => cookie.name === 'orvia_refresh',
      ),
    ).toBe(false)

    console.log('PASS: Refresh cookie removed')

    console.log('ALL SESSION SECURITY CHECKS PASSED')

  } finally {
    await context.close()
  }
})