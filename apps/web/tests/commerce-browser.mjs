import { chromium, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { checkEnd, expectReachable } from './viewport-visibility.mjs'
import { preview } from 'vite'
import { writeFile } from 'node:fs/promises'
const output = '../../backups/phase8-verification/'
const server = await preview({
  build: { outDir: 'dist/commerce-fixture' },
  preview: { host: 'localhost', port: 5176, strictPort: true },
})
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const timings = []
  page.on('requestfinished', (request) => {
    const path = new URL(request.url()).pathname
    if (path === '/api/commerce' || path === '/api/commerce/checkout') {
      const t = request.timing()
      timings.push({ path, ms: t.responseEnd })
    }
  })
  page.on('response', (r) => {
    if (r.status() >= 400) console.error(r.status(), new URL(r.url()).pathname)
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto('http://localhost:5176/login')
  await page
    .getByLabel('Email address', { exact: true })
    .fill(process.env.COMMERCE_EMAIL)
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.COMMERCE_PASSWORD)
  await button('Sign in').click()
  await page.waitForURL('**/dashboard**')
  // Keep real refresh traffic below the application's ten-per-minute limit.
  const visits = [Date.now()]
  async function renewPage(url) {
    if (visits.length >= 9) {
      const wait = visits.shift() + 62000 - Date.now()
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    }
    visits.push(Date.now())
    if (url) await page.goto(url)
    else await page.reload()
  }
  const results = []
  const storeURL = 'http://localhost:5176/dashboard?panel=commerce'
  for (const [width, height] of [
    [1440, 900],
    [360, 800],
    [1920, 1080],
    [1280, 720],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    if (width === 360) await page.emulateMedia({ reducedMotion: 'reduce' })
    const capture = async (name) => {
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: 'instant' }),
      )
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.querySelectorAll('.ss img')].map((img) => img.decode()),
        )
      })
      await page.screenshot({
        path: output + width + '-' + name + '.png',
        fullPage: true,
      })
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        console.error(
          await page.evaluate(() =>
            [...document.querySelectorAll('.ss *')]
              .filter((e) => e.getBoundingClientRect().right > innerWidth)
              .map((e) => [e.className, e.tagName, e.clientWidth])
              .slice(0, 10),
          ),
        )
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
      const overflow = await page.evaluate(
        () =>
          [
            ...document.querySelectorAll(
              '.ss button,.ss input,.ss article,.ss select,.ss-image',
            ),
          ].filter(
            (el) =>
              el.getBoundingClientRect().right > innerWidth + 1 ||
              el.getBoundingClientRect().left < -1,
          ).length,
      )
      expect(overflow).toBe(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      results.push({
        width,
        height,
        overflow,
        name,
        violations: violations.map((v) => [
          v.id,
          v.impact,
          v.nodes.map((n) => n.target),
        ]),
      })
      await writeFile(output + 'axe.json', JSON.stringify(results, null, 2))
    }

    if (width === 1440) await button('Space commerce').first().click()
    else await renewPage(storeURL)
    const scope = page.locator('.ss')
    const click = (name) =>
      scope.getByRole('button', { name, exact: true }).click()
    const select = (name, value) =>
      scope.getByRole('combobox', { name, exact: true }).selectOption(value)
    await scope.getByText('15 products').waitFor()
    await capture('store')
    if (width <= 620) await scope.locator('.ss-toggle').click()
    await click('Featured')
    await expect(scope.locator('.ss-product')).toHaveCount(3)
    await click('All products')
    if (width === 1440) {
      await click('Wishlist (0)')
      await scope.getByText('No saved products yet.').waitFor()
      await click('Cart (0)')
      await scope.getByText('Your cart is empty.').waitFor()
      await click('Store')
      await scope.getByRole('searchbox').fill('unlisted item')
      await scope.getByText('No products match these filters.').waitFor()
      await click('Reset filters')
      await select('Availability', 'Sold out')
      await scope.locator('.ss-product').first().click()
      await expect(button('Add to cart')).toBeDisabled()
      await click('Back to Store')
      await click('Reset filters')
      await page.route('**/api/commerce', (route) => route.abort(), {
        times: 1,
      })
      await click('Store')
      await page.getByRole('alert').waitFor()
      await button('Retry store').click()
      await scope.getByText('15 products').waitFor()
    }
    await select('Category', 'APPAREL')
    await select('Price', 'Over $150')
    await select('Availability', 'In stock')
    await select('Sort', 'Price low to high')
    await expect(scope.locator('.ss-product')).toHaveCount(2)
    await expect(scope.locator('.ss-product').first()).toContainText('jacket')
    const start = performance.now()
    await scope.getByRole('searchbox').fill('suit')
    await expect(scope.locator('.ss-product')).toHaveCount(1)
    timings.push({ path: 'filter', ms: performance.now() - start })
    await capture('filtered')
    const suit = scope.getByRole('button', { name: /Passenger flight suit/ })
    await expect(suit).toHaveAccessibleName(/Apparel.*Passenger flight suit/)
    await suit.focus()
    await page.keyboard.press('Enter')
    await button('View 2').waitFor()
    await page.goBack()
    await suit.waitFor()
    await page.goForward()
    await click('View 2')
    await button('Enlarge').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(button('Enlarge')).toBeFocused()
    await click('M')
    await scope
      .locator('img')
      .evaluateAll((images) => Promise.all(images.map((img) => img.decode())))
    await capture('detail')
    await checkEnd(page, scope.locator('.ss-related button').last())
    await button('Add to wishlist').focus()
    await expectReachable(button('Add to wishlist'))
    await click('Add to wishlist')
    await click('Wishlist (1)')
    await scope.getByText('1 product', { exact: true }).waitFor()
    await renewPage()
    await scope.getByText('1 product', { exact: true }).waitFor()
    await capture('wishlist')
    await scope.getByRole('button', { name: /Passenger flight suit/ }).click()
    await click('M')
    await select('Quantity', '2')
    await click('Move to cart')
    await button('Continue to checkout').waitFor()
    await select('Quantity for Passenger flight suit', '1')
    await expect(scope.getByText(/Total USD/)).toContainText('349')
    await select('Quantity for Passenger flight suit', '2')
    await expect(scope.getByText(/Total USD/)).toContainText('698')
    await renewPage()
    await expect(scope.getByText(/Total USD/)).toContainText('698')
    await capture('cart')
    await expectReachable(button('Continue to checkout'))
    if (width === 1280) {
      // Effective laptop content sizes. Real browser zoom is checked separately.
      for (const [w, h] of [[1280, 585], [1024, 468], [853, 390]]) {
        await page.setViewportSize({ width: w, height: h })
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await expectReachable(button('Continue to checkout'))
        const labels = scope.locator('.ss-step-label')
        await expect(labels).toHaveCount(5)
        for (const label of await labels.all()) {
          await expectReachable(label)
          expect(await label.evaluate((el) => {
            const range = document.createRange()
            range.selectNodeContents(el)
            return range.getClientRects().length
          })).toBe(1)
        }
        await checkEnd(page, button('Continue to checkout'))
      }
      await page.setViewportSize({ width, height })
    }
    await checkEnd(page, button('Continue to checkout'))
    await click('Continue to checkout')
    await capture('contact')
    await click('Continue')
    await capture('fulfilment')
    await click('Simulated delivery')
    await click('Continue')
    await expect(scope.getByText(/Total USD/)).toContainText('698')
    await capture('checkout')
    await click('Place demo order')
    await button('Cancel order').waitFor()
    await capture('pending')
    await click('My Orders')
    await scope.getByRole('button', { name: 'View order' }).first().click()
    await renewPage()
    await button('Cancel order').waitFor()
    await capture('order-details')
    page.once('dialog', (dialog) => dialog.accept())
    await click('Cancel order')
    await scope.getByText(/^Cancelled ·/).waitFor()
    await capture('cancelled')
    await click('Back to orders')
    await scope.getByRole('button', { name: 'View order' }).first().waitFor()
    await capture('orders')
    await writeFile(
      output + 'performance.json',
      JSON.stringify(timings, null, 2),
    )
  }
  expect(errors).toEqual([])
  expect(results.flatMap((r) => r.violations)).toEqual([])
} finally {
  await browser.close()
  server.httpServer.close()
}
