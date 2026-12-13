import { chromium, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { preview } from 'vite'
import { writeFile } from 'node:fs/promises'
const output = '../../backups/phase7-verification/'
const server = await preview({
  preview: { host: 'localhost', port: 5175, strictPort: true },
})
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => console.error(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) console.error(r.status(), new URL(r.url()).pathname)
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto('http://localhost:5175/login')
  await page
    .getByLabel('Email address', { exact: true })
    .fill(process.env.TRAINING_EMAIL)
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.TRAINING_PASSWORD)
  await button('Sign in').click()
  await page.waitForURL('**/dashboard**')
  const results = []
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('http://localhost:5175/dashboard?panel=journeys')
    await button('Training readiness').first().click()
    await page
      .getByRole('combobox', { name: 'Traveller' })
      .selectOption({ index: 1 })
    await page.getByText('Mission checklist').waitFor()
    const capture = async (name) => {
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: 'instant' }),
      )
      await page.screenshot({
        path: output + width + '-' + name + '.png',
        fullPage: true,
      })
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
      const { violations } = await new AxeBuilder({ page })
        .include('.tr')
        .analyze()
      results.push({
        width,
        name,
        violations: violations.map((v) => [
          v.id,
          v.impact,
          v.nodes.map((n) => n.target),
        ]),
      })
      await writeFile(output + 'axe.json', JSON.stringify(results, null, 2))
    }
    const tab = (name) =>
      page.locator('.tr nav').getByText(name, { exact: true }).click()
    await capture('overview')
    await tab('Explore Programmes')
    await page
      .getByRole('combobox', { name: 'Programme' })
      .selectOption('orientation')
    await page.locator('.tr img').evaluate((img) => img.decode())
    await capture('programme')
    await button('Continue to sessions').click()
    const choose = () =>
      page
        .getByRole('button', { name: /Continue .*seats left/ })
        .first()
        .click()
    await page.getByRole('region', { name: 'Available sessions' }).waitFor()
    await capture('sessions')
    await choose()
    await capture('review')
    await button('Confirm registration').click()
    await button('Reschedule').click()
    await choose()
    await button('Confirm change').click()
    await button('Cancel session').waitFor()
    await capture('scheduled')
    page.once('dialog', (d) => d.accept())
    await button('Cancel session').click()
    await page.getByText('Registration cancelled.').waitFor()
    await tab('Medical Readiness')
    await capture('medical')
    await tab('Training History')
    await capture('history')
  }
  expect(results.flatMap((r) => r.violations)).toEqual([])
} finally {
  await browser.close()
  server.httpServer.close()
}
