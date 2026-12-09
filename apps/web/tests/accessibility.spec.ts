import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const BASE_URL = 'http://localhost:5173/'

const viewports = [
  { name: 'Small Mobile', width: 320, height: 568 },
  { name: 'Standard Mobile', width: 375, height: 812 },
  { name: 'Tablet', width: 768, height: 1024 },
  { name: 'Laptop', width: 1366, height: 768 },
  { name: 'Desktop', width: 1920, height: 1080 },
]

for (const viewport of viewports) {
  test(`Accessibility - ${viewport.name}`, async ({ page }) => {
    test.setTimeout(60000)

    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    })

    await page.emulateMedia({
      reducedMotion: 'reduce',
    })

    await page.goto(BASE_URL)

    await page.evaluate(() => document.fonts.ready)

    const results = await new AxeBuilder({ page })
      .withTags([
        'wcag2a',
        'wcag2aa',
        'wcag21a',
        'wcag21aa',
        'wcag22aa',
      ])
      .analyze()

    console.log(
      `${viewport.name}: ${results.violations.length} accessibility violations`,
    )

    expect(
      results.violations,
      JSON.stringify(results.violations, null, 2),
    ).toEqual([])
  })
}

test('Accessibility - Open mobile navigation', async ({ page }) => {
  test.setTimeout(60000)

  await page.setViewportSize({
    width: 375,
    height: 812,
  })

  await page.emulateMedia({
    reducedMotion: 'reduce',
  })

  await page.goto(BASE_URL)

  await page.evaluate(() => document.fonts.ready)

  await page.getByRole('button', {
    name: 'Open navigation',
    exact: true,
  }).click()

  await expect(
    page.getByRole('dialog', {
      name: 'Navigation',
      exact: true,
    }),
  ).toBeVisible()

  const results = await new AxeBuilder({ page })
    .withTags([
      'wcag2a',
      'wcag2aa',
      'wcag21a',
      'wcag21aa',
      'wcag22aa',
    ])
    .analyze()

  console.log(
    `Mobile navigation: ${results.violations.length} accessibility violations`,
  )

  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([])
})