import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const BASE = 'http://localhost:5173'

const routes = [
  '/login',
  '/signup',
  '/forgot-password',
  '/resend-verification',
  '/verify-email',
  '/reset-password',
]

const viewports = [
  {
    name: 'Mobile',
    width: 320,
    height: 700,
  },
  {
    name: 'Desktop',
    width: 1366,
    height: 768,
  },
]

for (const viewport of viewports) {
  for (const route of routes) {
    test(
      `${viewport.name} accessibility - ${route}`,
      async ({ page }) => {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        })

        await page.goto(`${BASE}${route}`)

        await expect(
          page.getByRole('heading', { level: 1 }),
        ).toBeVisible()

        await page.evaluate(async () => {
          await document.fonts.ready
        })

        const results = await new AxeBuilder({ page })
          .withTags([
            'wcag2a',
            'wcag2aa',
            'wcag21a',
            'wcag21aa',
          ])
          .analyze()

        console.log(
          `${viewport.name} ${route}: ` +
          `${results.violations.length} violations`,
        )

        expect(
          results.violations.map(violation => ({
            id: violation.id,
            impact: violation.impact,
            description: violation.description,
            targets: violation.nodes.map(
              node => node.target,
            ),
          })),
        ).toEqual([])
      },
    )
  }
}