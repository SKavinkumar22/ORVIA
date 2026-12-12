import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const WEB = 'http://localhost:5175'
const API = 'http://localhost:5002'
const MAIL = 'http://localhost:8026'
const phase6 = process.env.ORVIA_RESERVATION_BROWSER === 'true'

test.skip(!phase6, 'Run only against the isolated reservation API, web build and loopback inbox.')

async function passenger(api: APIRequestContext, page: Page) {
  const email = 'orvia.reservation.' + randomUUID() + '@example.test'
  const password = randomBytes(24).toString('base64url')
  const headers = { Origin: WEB }
  const registered = await api.post(API + '/api/auth/register', {
    headers, data: { firstName: 'Avery', lastName: 'Morgan', email, password },
  })
  expect(registered.status()).toBe(201)
  const inbox = await (await api.get(MAIL + '/api/v1/messages')).json() as {
    messages: { ID: string; To: { Address: string }[] }[]
  }
  const mail = inbox.messages.find(item => item.To.some(recipient => recipient.Address === email))
  expect(mail).toBeDefined()
  const { Text } = await (await api.get(MAIL + '/api/v1/message/' + mail!.ID)).json() as { Text: string }
  const token = Text.match(/\/verify-email#token=([A-Za-z0-9_-]{43})/)?.[1]
  expect(token).toHaveLength(43)
  expect((await api.post(API + '/api/auth/verify-email', { headers, data: { token } })).status()).toBe(200)
  await page.goto(WEB + '/login?destination=earth-orbit')
  await page.getByLabel('Email address', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Explore missions', exact: true })).toBeVisible()
}

const booking = '/dashboard?panel=reservation&step=mission&destination=earth-orbit'
const cabinRegion = 'Cabin selection'

async function enter(page: Page) {
  await page.goto(WEB + booking)
  await expect(page.getByRole('region', { name: 'Mission selection' })).toBeVisible()
}

async function stage(page: Page, title: string, present: string, previous: string) {
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeFocused()
  await expect(page.getByRole('region', { name: present, exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: previous, exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  expect(await page.locator('.rw-scrollport').evaluate(element => element.scrollTop)).toBe(0)
}

async function chooseCabin(page: Page, goBack = false) {
  await page.getByRole('radio', { name: /Select mission/ }).click()
  await expect(page.getByRole('radio', { name: /Select mission/ })).toBeChecked()
  await page.getByRole('button', { name: 'Continue to departure' }).click()
  await stage(page, 'Choose your departure', 'Departure selection', 'Mission selection')
  const date = page.getByRole('region', { name: 'Departure selection' }).getByRole('radio', { name: /classes available/ }).first()
  await date.click()
  await page.getByRole('button', { name: 'Continue to cabin' }).click()
  await stage(page, 'Select a cabin', cabinRegion, 'Departure selection')
  if (goBack) {
    await page.goBack()
    await expect(date).toBeChecked()
    await capture(page, 'back-restored-departure')
    await page.goForward()
    await expect(page.getByRole('region', { name: cabinRegion })).toBeVisible()
  }
  await page.getByRole('radio', { name: /Explorer Class/ }).click()
}

async function selectAccommodation(page: Page) {
  await page.getByRole('button', { name: 'Continue to accommodation' }).click()
  await stage(page, 'Select accommodation', 'Accommodation selection', cabinRegion)
}

async function capture(page: Page, name: string) {
  const directory = process.env.ORVIA_RESERVATION_SCREENSHOTS
  if (!directory) return
  await mkdir(directory, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(directory, name + '.png'), animations: 'disabled', fullPage: true })
}

async function audit(page: Page, selector: string) {
  const results = await new AxeBuilder({ page }).include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) }))).toEqual([])
}

async function measure(page: Page, action: ReturnType<Page['getByRole']>, state: string) {
  await action.waitFor()
  const values = await action.evaluate(element => {
    window.scrollTo({top:0,behavior:'instant'})
    const scrollport = document.querySelector('.rw-scrollport')
    scrollport?.scrollTo({top:0,behavior:'instant'})
    const rect = element.getBoundingClientRect()
    return {
      viewport: innerWidth + 'x' + innerHeight,
      documentHeight: document.documentElement.scrollHeight,
      contentScrollRange: scrollport ? scrollport.scrollHeight - scrollport.clientHeight
        : document.documentElement.scrollHeight - innerHeight,
      pixelsToAction: Math.max(0, Math.ceil(rect.bottom - innerHeight)),
    }
  })
  console.log(JSON.stringify({ state, ...values }))
}

async function legacyBaseline(page: Page, name: string) {
  if (process.env.ORVIA_RESERVATION_BASELINE !== 'true') return
  const base = 'http://localhost:5176/dashboard?panel=destinations&destination=earth-orbit'
  await page.goto(base)
  await page.getByRole('button', { name: 'Explore Earth Orbit Circuit', exact: true }).click()
  await page.getByRole('region', { name: 'Departure schedule' }).getByRole('button', { name: /^Choose / }).first().click()
  await page.getByRole('button', { name: 'Choose Explorer Class', exact: true }).click()
  const launch = page.getByRole('button', { name: 'Continue to cabin selection' })
  await measure(page, launch, 'before ' + name + ' · cabin handoff')
  await launch.click()
  await page.getByRole('button', { name: /^C1-\d+, seat, Available$/ }).first().click()
  await measure(page, page.getByRole('button', { name: 'Hold accommodation', exact: true }), 'before ' + name + ' · accommodation')
}

for (const screen of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test(screen.name + ' replaces each stage and confirms a simulated journey', async ({ page, request }) => {
    test.setTimeout(120000)
    await page.setViewportSize({ width: screen.width, height: screen.height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await passenger(request, page)
    await legacyBaseline(page, screen.name)
    await enter(page)
    await capture(page, screen.name + '-01-mission')
    expect(await page.getByRole('navigation', { name: 'Passenger workspace', exact: true }).count()).toBe(0)
    await page.getByRole('radio', { name: /Select mission/ }).click()
    await page.getByRole('button', { name: 'Continue to departure' }).click()
    await stage(page, 'Choose your departure', 'Departure selection', 'Mission selection')
    await capture(page, screen.name + '-02-departure')
    await page.getByRole('region', { name: 'Departure selection' }).getByRole('radio', { name: /classes available/ }).first().click()
    await page.getByRole('button', { name: 'Continue to cabin' }).click()
    await stage(page, 'Select a cabin', cabinRegion, 'Departure selection')
    await page.getByRole('radio', { name: /Explorer Class/ }).click()
    await expect.poll(() => page.locator('.rw-cabin-hero img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    if (screen.name === 'mobile') {
      await page.getByRole('button', { name: 'Show journey summary' }).click()
      await expect(page.locator('#rw-mobile-details')).toContainText('Simulated total')
      await capture(page, 'mobile-expanded-summary')
      await page.getByRole('button', { name: 'Hide journey summary' }).click()
    }
    await measure(page, page.getByRole('button', { name: 'Continue to accommodation' }), 'after ' + screen.name + ' · cabin handoff')
    await capture(page, screen.name + '-03-cabin')
    await selectAccommodation(page)
    await capture(page, screen.name + '-04-accommodation')
    if (screen.name === 'desktop') {
      for (const width of [320, 390, 768, 1024, 1366, 1920]) {
        await page.setViewportSize({ width, height: screen.height })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        const action = await page.getByRole('button', { name: 'Hold and review' }).boundingBox()
        expect(action!.y + action!.height).toBeLessThanOrEqual(screen.height)
        const footerTop = await page.locator('.rw-footer').evaluate(element => element.getBoundingClientRect().top)
        const contentBottom = await page.locator('.rw-scrollport').evaluate(element => element.getBoundingClientRect().bottom)
        expect(contentBottom).toBeLessThanOrEqual(footerTop)
      }
      await page.setViewportSize({ width: screen.width, height: screen.height })
    }
    await audit(page, '.rw-workspace')
    const seat = page.getByRole('radio', { name: /^C1-\d+, seat, Available$/ }).first()
    await seat.focus()
    await page.keyboard.press('Space')
    await expect(page.getByRole('radio', { name: /seat, Selected/ })).toBeChecked()
    await measure(page, page.getByRole('button', { name: 'Hold and review' }), 'after ' + screen.name + ' · accommodation')
    await capture(page, screen.name + '-selected-accommodation')
    await page.getByRole('button',{name:'List view',exact:true}).click()
    await expect(page.getByRole('radio', { name: /seat, Selected/ })).toBeChecked()
    await page.getByRole('button', { name: 'Hold and review' }).click()
    await stage(page, 'Review your journey', 'Passenger review', 'Accommodation selection')
    const timer = page.getByRole('timer')
    await expect(timer).toHaveText(/held · \d+:\d\d$/)
    const reviewUrl = page.url()
    const holdId = new URL(reviewUrl).searchParams.get('hold')
    const expiry = await timer.textContent()
    await page.reload()
    await expect(timer).toHaveText(/held · \d+:\d\d$/)
    expect(page.url()).toBe(reviewUrl)
    const seconds = (value: string) => value.split(' · ')[1].split(':').reduce((value, item) => value * 60 + +item, 0)
    expect(seconds((await timer.textContent())!)).toBeLessThanOrEqual(seconds(expiry!))
    await capture(page, screen.name + '-05-review-countdown')
    if (screen.name === 'desktop') {
      await page.goBack()
      await expect(page.getByRole('region', { name: 'Accommodation selection' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Continue to review' })).toBeEnabled()
      await capture(page, 'back-with-active-hold')
      await page.goForward()
      await expect(page.getByRole('region', { name: 'Passenger review' })).toBeVisible()
      await page.getByRole('button', { name: 'Save and exit' }).click()
      await expect(page.getByRole('heading', { name: 'My Journeys', exact: true })).toBeVisible()
      await capture(page, 'save-and-exit')
      await page.getByRole('button', { name: 'Resume reservation' }).click()
      await expect(page.getByRole('region', { name: 'Passenger review' })).toBeVisible()
      expect(new URL(page.url()).searchParams.get('hold')).toBe(holdId)
    }
    await audit(page, '.rw-workspace')
    await page.getByRole('checkbox', { name: /I reviewed/ }).check()
    const confirm = page.waitForResponse(response => response.url().endsWith('/confirm') && response.request().method() === 'POST')
    await page.getByRole('button', { name: 'Confirm simulated reservation' }).click()
    await stage(page, 'Simulated reservation confirmed', 'Reservation confirmation', 'Passenger review')
    const result = await confirm
    expect(result.status()).toBe(200)
    const { reference } = await result.json()
    const original = result.request()
    const repeat = await request.post(original.url(), { headers: await original.allHeaders(), data: original.postDataJSON() })
    expect(repeat.status()).toBe(200)
    expect((await repeat.json()).reference).toBe(reference)
    await page.reload()
    await expect(page.getByText(reference, {exact:true})).toBeVisible()
    await capture(page, screen.name + '-06-confirmation')
    await page.getByRole('link', { name: 'View My Journeys' }).click()
    await expect(page.getByText(reference, {exact:true})).toBeVisible()
    await capture(page, screen.name + '-my-journeys')
  })
}

test('handles conflicts, expiry, and edits that release dependent holds', async ({ browser, request }) => {
  test.setTimeout(90000)
  const first = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const second = await browser.newContext()
  try {
    const winner = await first.newPage()
    const loser = await second.newPage()
    for (const page of [winner, loser]) {
      page.setDefaultTimeout(12000)
      await passenger(request, page)
      if (page === winner) {
        await page.goto(WEB + '/dashboard?panel=reservation&step=confirmation&destination=europa')
        await expect(page.getByRole('heading', { level: 1, name: 'Choose your mission' })).toBeVisible()
        await expect(page.getByText('Exploration concept · preview only')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Continue to departure' })).toBeDisabled()
        await page.goto(WEB + '/dashboard?panel=destinations&world=earth-orbit')
      }
      await page.getByRole('button', { name: 'Explore missions', exact: true }).click()
      if (page === winner) {
        await page.getByRole('button', { name: 'Save and exit' }).click()
        await expect(page.getByText('Saved reservation selections')).toBeVisible()
        await page.getByRole('button', { name: 'Resume reservation', exact: true }).click()
      }
      await chooseCabin(page, page === winner)
      await selectAccommodation(page)
    }
    const options = /^C1-\d+, seat, Available$/
    const winnerOption = winner.getByRole('radio', { name: options }).first()
    const unit = (await winnerOption.getAttribute('aria-label'))!.split(',')[0]
    await winnerOption.click()
    await loser.getByRole('radio', { name: unit + ', seat, Available', exact: true }).click()
    await winner.getByRole('button', { name: 'Hold and review' }).click()
    await expect(winner.getByRole('timer')).toBeVisible()
    await loser.getByRole('button', { name: 'Hold and review' }).click()
    await expect(loser.getByRole('alert')).toContainText('This accommodation was just taken.')
    await expect(loser.getByRole('alert')).toBeFocused()
    await capture(loser, 'accommodation-conflict')
    await expect(loser.getByRole('radio', { name: unit + ', seat, Held by another passenger', exact: true })).toBeDisabled()
    const holdId = new URL(winner.url()).searchParams.get('hold')!
    const expiryScript = resolve('../api/test/expire-reservation-fixture.mjs')
    const aged = spawnSync(process.execPath, [expiryScript, holdId], { stdio: 'pipe' })
    expect(aged.status).toBe(0)
    await winner.reload()
    await expect(winner.getByText(/accommodation hold expired/)).toBeVisible()
    await expect(winner.getByRole('heading', { level: 1, name: 'Select accommodation' })).toBeVisible()
    await expect(winner.getByRole('button', { name: 'Confirm simulated reservation' })).toHaveCount(0)
    await expect.poll(() => new URL(winner.url()).searchParams.has('hold')).toBe(false)
    expect(new URL(winner.url()).searchParams.has('seat')).toBe(false)
    await capture(winner, 'expired-hold-recovery')
    await winner.getByRole('radio', {name:unit+', seat, Available',exact:true}).click()
    await winner.getByRole('button', {name:'Hold and review'}).click()
    await expect(winner.getByRole('timer')).toBeVisible()
    await winner.getByRole('button', {name:'Edit travel class'}).click()
    await winner.getByRole('radio', {name:/Business Orbital Class/}).click()
    await expect(winner.getByText(/will release/)).toBeVisible()
    await winner.getByRole('button',{name:'Release hold and change'}).click()
    await expect(winner.getByRole('timer')).toHaveCount(0)
    await expect(winner.getByRole('radio',{name:/Business Orbital Class/})).toBeChecked()
    await selectAccommodation(winner)
    expect(new URL(winner.url()).searchParams.has('seat')).toBe(false)
  } finally {
    await first.close()
    await second.close()
  }
})
