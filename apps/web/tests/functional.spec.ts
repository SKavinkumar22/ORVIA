import { test, expect } from '@playwright/test'

const BASE_URL = 'http://localhost:5173/'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({
    width: 1366,
    height: 768,
  })

  await page.goto(BASE_URL)

  await page.evaluate(() => document.fonts.ready)
})

// TEST 01 — Landing page availability

test('Landing page loads successfully', async ({ page }) => {
  await expect(page).toHaveTitle(/ORVIA/i)
  await expect(page.locator('.landing-page')).toBeVisible()
})

// TEST 02 — Desktop navigation

test('Desktop section navigation', async ({ page }) => {
  const sections = [
    'about',
    'destinations',
    'experiences',
    'services',
    'reviews',
  ]

  for (const section of sections) {
    const link = page.locator(
      `.landing-header a[href$="#${section}"]`,
    ).filter({ visible: true }).first()

    await expect(link).toBeVisible()
    await link.click()

    await expect(page).toHaveURL(
      new RegExp(`#${section}$`),
    )

    await expect(
      page.locator(`#${section}`),
    ).toBeInViewport()
  }
})

// TEST 03 — Active menu highlighting

test('Active navigation highlighting', async ({ page }) => {
  const link = page.locator(
    '.landing-header a[href$="#destinations"]',
  ).filter({ visible: true }).first()

  await link.click()

  await expect(link).toHaveAttribute(
    'aria-current',
    /location|page|true/,
  )
})

// TEST 04 — Destination carousel

test('Destination carousel scrolls correctly', async ({ page }) => {
  const section = page.locator('#destinations')

  await section.scrollIntoViewIfNeeded()

  const track = section.locator('ul').first()

  await expect(track).toBeVisible()

  const initialPosition = await track.evaluate(
    (element) => element.scrollLeft,
  )

  await track.evaluate((element) => {
    element.scrollBy({
      left: element.clientWidth,
      behavior: 'instant',
    })
  })

  await expect.poll(
    () => track.evaluate((element) => element.scrollLeft),
  ).toBeGreaterThan(initialPosition)

  await track.evaluate((element) => {
    element.scrollTo({
      left: 0,
      behavior: 'instant',
    })
  })

  await expect.poll(
    () => track.evaluate((element) => element.scrollLeft),
  ).toBe(0)
})

// TEST 05 — Signup navigation

test('Create Account navigation', async ({ page }) => {
  const signupLink = page.locator(
    'a[href="/signup"]',
  ).filter({ visible: true }).first()

  await expect(signupLink).toBeVisible()
  await signupLink.click()

  await expect(page).toHaveURL(/\/signup\/?$/)
})

// TEST 06 — Login navigation

test('Login navigation', async ({ page }) => {
  const loginLink = page.locator(
    'a[href="/login"]',
  ).filter({ visible: true }).first()

  await expect(loginLink).toBeVisible()
  await loginLink.click()

  await expect(page).toHaveURL(/\/login\/?$/)
})

// TEST 07 — FAQ accordion

test('FAQ expands and collapses', async ({ page }) => {
  const faq = page.locator('#faq')

  await faq.scrollIntoViewIfNeeded()

  const trigger = faq.locator(
    'button[aria-expanded], summary',
  ).first()

  await expect(trigger).toBeVisible()

  const expanded = async () => {
    return trigger.evaluate((element) => {
      if (element.tagName === 'SUMMARY') {
        return element.closest('details')?.open ?? false
      }

      return element.getAttribute('aria-expanded') === 'true'
    })
  }

  const initialState = await expanded()

  await trigger.click()

  await expect.poll(expanded).toBe(!initialState)

  await trigger.click()

  await expect.poll(expanded).toBe(initialState)
})

// TEST 08 — Mobile menu

// TEST 08 — Mobile menu

test('Mobile navigation opens and closes', async ({ page }) => {
  await page.setViewportSize({
    width: 375,
    height: 812,
  })

  const openButton = page.getByRole('button', {
    name: 'Open navigation',
    exact: true,
  })

  const dialog = page.getByRole('dialog', {
    name: 'Navigation',
    exact: true,
  })

  await expect(openButton).toBeVisible()
  await expect(dialog).toBeHidden()

  await openButton.click()

  await expect(dialog).toBeVisible()

  const navigation = dialog.getByRole('navigation', {
    name: 'Mobile navigation',
  })

  await expect(navigation).toBeVisible()

  const expectedLinks = [
    'Home',
    'About',
    'Destinations',
    'Experiences',
    'Services',
    'Reviews',
    'Login',
    'Create Account',
  ]

  for (const name of expectedLinks) {
    await expect(
      navigation.getByRole('link', {
        name,
        exact: true,
      }),
    ).toBeVisible()
  }

  const closeButton = dialog.getByRole('button', {
    name: 'Close dialog',
    exact: true,
  })

  await expect(closeButton).toBeVisible()

  await closeButton.click()

  await expect(dialog).toBeHidden()
  await expect(openButton).toBeVisible()

  // Verify navigation and automatic menu closure.

  await openButton.click()

  await navigation.getByRole('link', {
    name: 'Destinations',
    exact: true,
  }).click()

  await expect(page).toHaveURL(/#destinations$/)
  await expect(dialog).toBeHidden()

  await expect(
    page.locator('#destinations'),
  ).toBeInViewport()
})

// TEST 09 — Footer links

test('Footer links contain valid destinations', async ({ page }) => {
  const footer = page.locator('.landing-footer')

  await footer.scrollIntoViewIfNeeded()

  const links = footer.locator('a')

  expect(await links.count()).toBeGreaterThan(0)

  const invalidLinks = await links.evaluateAll(
    (elements) =>
      elements
        .filter((element) => {
          const href = element.getAttribute('href')

          return !href || href === '#'
        })
        .map((element) => element.textContent),
  )

  expect(invalidLinks).toEqual([])
})

// TEST 10 — Browser runtime stability

test('No browser runtime errors during navigation', async ({ page }) => {
  const errors: string[] = []

  page.on('pageerror', (error) => {
    errors.push(error.message)
  })

  await page.reload()

  for (const section of [
    'about',
    'destinations',
    'experiences',
    'services',
    'reviews',
    'faq',
    'next-horizon',
  ]) {
    await page.locator(`#${section}`).scrollIntoViewIfNeeded()
  }

  expect(errors).toEqual([])
})