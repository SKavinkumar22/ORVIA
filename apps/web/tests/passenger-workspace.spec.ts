import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

import {
  randomUUID,
  randomBytes,
} from 'node:crypto'

const WEB = 'http://localhost:5173'
const API = 'http://localhost:5001'
const MAIL = 'http://localhost:8025'

test(
  'Phase 3 passenger workspace integration',
  async ({ browser, request }) => {
    test.setTimeout(180000)

    const email =
      process.env.ORVIA_BATCH_E_EMAIL ||
      `orvia.workspace.${randomUUID()}@example.com`

    const password =
      randomBytes(24).toString('base64url')

    const origin = { Origin: WEB }

    const context = await browser.newContext({
      viewport: {
        width: 1366,
        height: 768,
      },
    })

    const page = await context.newPage()

    try {
      console.log(
        '\n===== PASSENGER ACCOUNT PREPARATION =====',
      )

      const register = await request.post(
        `${API}/api/auth/register`,
        {
          headers: origin,
          data: {
            firstName: 'Workspace',
            lastName: 'Test',
            email,
            password,
          },
        },
      )

      expect(register.status()).toBe(201)

      console.log('PASS: Disposable account registered')

      let verificationToken = ''

      for (let attempt = 0; attempt < 20; attempt++) {
        const inboxResponse = await request.get(
          `${MAIL}/api/v1/messages?limit=100`,
        )

        expect(inboxResponse.ok()).toBeTruthy()

        const inbox = await inboxResponse.json()

        for (const message of inbox.messages || []) {
          const recipients = message.To || []

          if (!recipients.some(
            (recipient: { Address: string }) =>
              recipient.Address === email,
          )) {
            continue
          }

          const details = await request.get(
            `${MAIL}/api/v1/message/${message.ID}`,
          )

          const data = await details.json()

          verificationToken = String(data.Text || '')
            .match(
              /\/verify-email#token=([A-Za-z0-9_-]{43})/,
            )?.[1] || ''

          if (verificationToken) break
        }

        if (verificationToken) break

        await new Promise(
          resolve => setTimeout(resolve, 1000),
        )
      }

      expect(verificationToken).toHaveLength(43)

      const verified = await request.post(
        `${API}/api/auth/verify-email`,
        {
          headers: origin,
          data: {
            token: verificationToken,
          },
        },
      )

      expect(verified.status()).toBe(200)

      console.log('PASS: Account verified via Mailpit')

      console.log('\n===== AUTHENTICATED WORKSPACE =====')

      await page.goto(`${WEB}/login`)

      await page.getByLabel(
        'Email address',
        { exact: true },
      ).fill(email)

      await page.getByLabel(
        'Password',
        { exact: true },
      ).fill(password)

      await page.getByRole(
        'button',
        { name: 'Sign in', exact: true },
      ).click()

      await expect(page).toHaveURL(/\/dashboard$/)

      await expect(
        page.getByRole('heading', {
          name: 'Welcome, Workspace.',
          exact: true,
        }),
      ).toBeVisible()

      console.log('PASS: Authenticated dashboard loaded')

      await expect(
        page.locator('.public-layout'),
      ).toHaveCount(0)

      await expect(
        page.locator('.site-header'),
      ).toHaveCount(0)

      await expect(
        page.locator('.od-topbar'),
      ).toHaveCount(1)

      console.log('PASS: Single authenticated header')

      const logo = page.locator(
        '.od-topbar .wordmark',
      )

      await expect(logo).toBeVisible()

      await page.evaluate(async () => {
        await document.fonts.ready
      })

      const branding = await logo.evaluate(element => {
        const style = getComputedStyle(element)

        return {
          family: style.fontFamily,
          weight: style.fontWeight,
          loaded: document.fonts.check(
            '400 20px "Project Space"',
          ),
        }
      })

      expect(branding.family).toContain('Project Space')
      expect(branding.weight).toBe('400')
      expect(branding.loaded).toBeTruthy()

      await expect(
        logo.locator('span'),
      ).toBeHidden()

      console.log('PASS: Original ORVIA typography')

      const nav = page.getByRole('navigation', {
        name: 'Passenger dashboard',
      })

      const profileProgress = page.getByRole(
        'progressbar',
        { name: 'Profile completion' },
      )

      await expect(profileProgress).toHaveAttribute(
        'aria-valuenow',
        '43',
      )

      console.log('PASS: Initial profile completion 43%')

      console.log('\n===== PROFILE EDITING =====')

      await nav.getByRole('button', {
        name: 'My profile',
        exact: true,
      }).click()

      await expect(
        page.getByRole('heading', {
          name: 'My profile',
          exact: true,
        }),
      ).toBeVisible()

      const emailField = page.getByLabel(
        'Email address',
        { exact: true },
      )

      await expect(emailField).toHaveValue(email)
      await expect(emailField).not.toBeEditable()

      console.log('PASS: Verified email is read-only')

      const saveButton = page.getByRole('button', {
        name: 'Save changes',
        exact: true,
      })

      await expect(saveButton).toBeDisabled()

      console.log('PASS: Unchanged profile cannot be submitted')

      await page.getByLabel('Nationality', {
        exact: true,
      }).fill('Indian')

      await page.getByLabel('Country of residence', {
        exact: true,
      }).fill('India')

      await page.getByLabel('City', {
        exact: true,
      }).fill('Coimbatore')

      await page.getByLabel('Timezone', {
        exact: true,
      }).fill('Asia/Kolkata')

      await page.getByLabel('Preferred language', {
        exact: true,
      }).fill('en-IN')

      await expect(saveButton).toBeEnabled()

      await saveButton.click()

      await expect(
        page.getByText(
          'Profile updated successfully.',
          { exact: true },
        ),
      ).toBeVisible()

      console.log('PASS: Passenger profile saved')

      await expect(profileProgress).toHaveAttribute(
        'aria-valuenow',
        '100',
      )

      await expect(saveButton).toBeDisabled()

      console.log('PASS: Profile completion reaches 100%')

      console.log('\n===== PROFILE PERSISTENCE =====')

      await page.reload()

      await expect(
        page.getByRole('heading', {
          name: 'Welcome, Workspace.',
        }),
      ).toBeVisible()

      await expect(profileProgress).toHaveAttribute(
        'aria-valuenow',
        '100',
      )

      await nav.getByRole('button', {
        name: 'My profile',
        exact: true,
      }).click()

      await expect(
        page.getByLabel('Nationality', { exact: true }),
      ).toHaveValue('Indian')

      await expect(
        page.getByLabel(
          'Country of residence',
          { exact: true },
        ),
      ).toHaveValue('India')

      await expect(
        page.getByLabel('City', { exact: true }),
      ).toHaveValue('Coimbatore')

      console.log('PASS: Profile persists after refresh')

      console.log('\n===== CANCEL AND VALIDATION =====')

      const city = page.getByLabel(
        'City',
        { exact: true },
      )

      await city.fill('Temporary city')

      await page.getByRole('button', {
        name: 'Cancel',
        exact: true,
      }).click()

      await expect(city).toHaveValue('Coimbatore')

      await expect(saveButton).toBeDisabled()

      console.log('PASS: Cancel discards unsaved changes')

      const phone = page.getByLabel(
        'Phone number (optional)',
        { exact: true },
      )

      await phone.fill('1234')
      await saveButton.click()

      await expect(
        page.getByRole('alert'),
      ).toContainText(
        'Enter a valid international phone number.',
      )

      console.log('PASS: Invalid phone rejected')

      await page.getByRole('button', {
        name: 'Cancel',
        exact: true,
      }).click()

      await city.fill('')
      await saveButton.click()

      await expect(profileProgress).toHaveAttribute(
        'aria-valuenow',
        '86',
      )

      console.log('PASS: Completion recalculates to 86%')

      await city.fill('Coimbatore')
      await saveButton.click()

      await expect(profileProgress).toHaveAttribute(
        'aria-valuenow',
        '100',
      )

      console.log('PASS: Completion restored to 100%')

      console.log('\n===== ACCOUNT SETTINGS =====')

      await nav.getByRole('button', {
        name: 'Settings',
        exact: true,
      }).click()

      await expect(
        page.getByRole('heading', {
          name: 'Account settings',
          exact: true,
        }),
      ).toBeVisible()

      await page.getByLabel(
        'Preferred language',
        { exact: true },
      ).fill('ta')

      await page.getByLabel(
        'Timezone',
        { exact: true },
      ).fill('UTC')

      await saveButton.click()

      await expect(
        page.getByText(
          'Preferences saved successfully.',
          { exact: true },
        ),
      ).toBeVisible()

      console.log('PASS: Passenger preferences saved')

      await page.reload()

      await expect(
        page.getByRole('heading', {
          name: 'Welcome, Workspace.',
        }),
      ).toBeVisible()

      await nav.getByRole('button', {
        name: 'Settings',
        exact: true,
      }).click()

      await expect(
        page.getByLabel('Preferred language', {
          exact: true,
        }),
      ).toHaveValue('ta')

      await expect(
        page.getByLabel('Timezone', {
          exact: true,
        }),
      ).toHaveValue('UTC')

      console.log('PASS: Preferences persist after refresh')

      console.log('\n===== SECURITY CENTER =====')

      await nav.getByRole('button', {
        name: 'Security',
        exact: true,
      }).click()

      await expect(
        page.getByRole('heading', {
          name: 'Security center',
        }),
      ).toBeVisible()

      await expect(
        page.getByText(
          'Current device',
          { exact: true },
        ),
      ).toBeVisible()

      await expect(
        page.getByRole('link', {
          name: 'Reset password by email',
        }),
      ).toHaveAttribute(
        'href',
        '/forgot-password',
      )

      console.log('PASS: Security center and recovery link')

      console.log('\n===== NOTIFICATION INTERFACE =====')

      await page.locator('.od-topbar')
        .getByRole('button', {
          name: 'Notifications',
          exact: true,
        }).click()

      await expect(
        page.getByRole('heading', {
          name: 'Notifications',
          exact: true,
        }),
      ).toBeVisible()

      await expect(
        page.getByText(
          'No notifications to display',
          { exact: true },
        ),
      ).toBeVisible()

      console.log('PASS: Notification empty state')

      console.log('\n===== RESPONSIVE TESTING =====')

      await nav.getByRole('button', {
        name: 'Overview',
        exact: true,
      }).click()

      const widths = [
        320,
        375,
        430,
        768,
        1024,
        1366,
        1920,
        3840,
      ]

      async function noOverflow() {
        const dimensions = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          content: document.documentElement.scrollWidth,
        }))

        expect(dimensions.content).toBeLessThanOrEqual(
          dimensions.viewport + 1,
        )
      }

      async function navigatePanel(
        name: string,
        width: number,
      ) {
        if (width <= 900) {
          await page.getByRole('button', {
            name: 'Open menu',
            exact: true,
          }).click()
        }

        await nav.getByRole('button', {
          name,
          exact: true,
        }).click()
      }

      for (const width of widths) {
        await page.setViewportSize({
          width,
          height: 768,
        })

        await noOverflow()

        await navigatePanel('My profile', width)

        await expect(
          page.getByRole('heading', {
            name: 'My profile',
            exact: true,
          }),
        ).toBeVisible()

        await noOverflow()

        await navigatePanel('Overview', width)

        await expect(
          page.getByRole('heading', {
            name: 'Welcome, Workspace.',
          }),
        ).toBeVisible()

        await noOverflow()

        console.log(
          `PASS: Overview and profile at ${width}px`,
        )
      }

      console.log('\n===== ACCESSIBILITY TESTING =====')

      const accessibilityFailures: string[] = []

      for (const width of [320, 1366]) {
        await page.setViewportSize({
          width,
          height: 768,
        })

        for (const panel of [
          'Overview',
          'My profile',
          'Settings',
          'Security',
          'Notifications',
        ]) {
          await navigatePanel(panel, width)

          const results = await new AxeBuilder({
            page,
          })
            .withTags([
              'wcag2a',
              'wcag2aa',
              'wcag21a',
              'wcag21aa',
            ])
            .analyze()

          if (results.violations.length === 0) {
            console.log(
              `PASS: ${panel} accessibility at ${width}px`,
            )
          } else {
            for (const violation of results.violations) {
              const targets = violation.nodes.map(
                node => node.target.join(' '),
              ).join('; ')

              accessibilityFailures.push(
                `${panel} ${width}px: ` +
                `${violation.id}: ${targets}`,
              )
            }
          }
        }
      }

      console.log('\n===== SIGN OUT SECURITY =====')

      await page.getByRole('button', {
        name: 'Sign out',
        exact: true,
      }).click()

      await expect(page).toHaveURL(/\/login$/)

      await page.goto(`${WEB}/dashboard`)

      await expect(page).toHaveURL(/\/login$/)

      console.log('PASS: Dashboard protected after logout')

      const cookies = await context.cookies()

      expect(
        cookies.some(
          cookie => cookie.name === 'orvia_refresh',
        ),
      ).toBe(false)

      console.log('PASS: Refresh cookie removed')

      expect(
        accessibilityFailures,
        accessibilityFailures.join('\n'),
      ).toEqual([])

      console.log(
        '\nALL PASSENGER WORKSPACE CHECKS PASSED',
      )

    } finally {
      await context.close()
    }
  },
)