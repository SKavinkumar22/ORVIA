import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page, type APIRequestContext } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const liveFrontend = process.env.ORVIA_PARTY_LIVE_FRONTEND === 'true'
const WEB = liveFrontend ? 'http://localhost:5173' : 'http://localhost:5175'
const API = 'http://localhost:5002'
const MAIL = 'http://localhost:8026'
test.skip(process.env.ORVIA_PARTY_BROWSER !== 'true', 'Requires the isolated party-booking API and loopback inbox.')

async function signIn(request: APIRequestContext, page: Page, firstName = 'Avery', lastName = 'Morgan') {
    if (liveFrontend) {
      // Exercise the running frontend with disposable accounts on the isolated API.
      await page.route('http://localhost:5001/api/**', route =>
        route.continue({ url: API + route.request().url().slice('http://localhost:5001'.length) }))
    }
  const email = 'orvia.party.' + randomUUID() + '@example.test'
  const password = randomBytes(24).toString('base64url')
  const headers = { Origin: WEB }
  expect((await request.post(API + '/api/auth/register', {
    headers, data: { firstName, lastName, email, password },
  })).status()).toBe(201)
  const inbox = await (await request.get(MAIL + '/api/v1/messages')).json() as {
    messages: { ID: string; To: { Address: string }[] }[]
  }
  const message = inbox.messages.find(item => item.To.some(recipient => recipient.Address === email))
  expect(message).toBeDefined()
  const { Text } = await (await request.get(MAIL + '/api/v1/message/' + message!.ID)).json() as { Text: string }
  const token = Text.match(/\/verify-email#token=([A-Za-z0-9_-]{43})/)?.[1]
  expect(token).toHaveLength(43)
  expect((await request.post(API + '/api/auth/verify-email', { headers, data: { token } })).status()).toBe(200)
  await page.goto(WEB + '/login?destination=earth-orbit')
  await page.getByLabel('Email address', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Explore missions', exact: true })).toBeVisible()
}
async function showMission(page: Page, destination: string) {
  await page.goto(WEB + '/dashboard?panel=reservation&step=mission&destination=' + destination)
  await expect(page.getByRole('region', { name: 'Mission selection' })).toBeVisible()
}
async function capture(page: Page, name: string) {
  const output = process.env.ORVIA_PARTY_SCREENSHOTS
  if (!output) return
  await mkdir(output, { recursive: true })
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, img => img.loading === 'lazy' ? undefined : img.decode().catch(() => {})))
  })
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled', fullPage: true })
}
async function audit(page: Page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  expect(result.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }))).toEqual([])
}

for (const screen of [{name:'desktop',width:1440,height:940}, {name:'tablet',width:768,height:1024}, {name:'mobile',width:390,height:844}]) {
  test(screen.name + ' party reservation, simulation pass and cancellation', async ({page, request}) => {
    test.setTimeout(120000)
    await page.setViewportSize({width:screen.width,height:screen.height})
    await page.emulateMedia({reducedMotion:'reduce'})
    page.setDefaultTimeout(15000)
    await signIn(request,page)
    await showMission(page,'europa')
    await expect(page.getByText('Exploration concept · preview only')).toBeVisible()
    await expect(page.getByRole('button',{name:'Continue to departure'})).toBeDisabled()
    await capture(page,screen.name+'-europa-concept')
    await showMission(page,'earth-orbit')
    const party = page.getByRole('radio',{name:'3',exact:true})
    await party.click()
    await expect(party).toBeChecked()
    await expect(page.getByRole('radio',{name:/Select mission/})).not.toBeChecked()
    await capture(page,screen.name+'-traveler-count')
    await page.getByRole('radio',{name:/Select mission/}).press('Space')
    await page.getByRole('button',{name:'Continue to departure'}).click()
    const departure = page.getByRole('region',{name:'Departure selection'}).getByRole('radio',{name:/classes available/}).first()
    await departure.waitFor()
    await capture(page,screen.name+'-departure-options')
    await departure.click()
    await expect(departure).toBeChecked()
    await capture(page,screen.name+'-departure')
    await page.getByRole('button',{name:'Continue to cabin'}).click()
    await expect(page.getByRole('radio',{name:/Elite Suite/})).toBeDisabled()
    await page.getByRole('radio',{name:/Explorer Class/}).click()
    await expect(page.getByRole('radio',{name:/Explorer Class/})).toBeChecked()
    await expect.poll(() => page.locator('.rw-cabin-hero img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    await audit(page)
    await capture(page,screen.name+'-cabin-selection')
    await page.getByRole('button',{name:'Expand cabin image'}).click()
    const gallery=page.getByRole('dialog',{name:'Explorer Class cabin gallery'})
    await expect(gallery).toBeVisible()
    await expect.poll(() => gallery.locator('img').evaluate((img:HTMLImageElement) => img.naturalWidth)).toBe(1672)
    await capture(page,screen.name+'-cabin-gallery')
    await gallery.getByRole('button',{name:'Zoom in'}).click()
    const photo = gallery.getByRole('region',{name:'Cabin photograph'})
    await expect.poll(() => photo.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true)
    await photo.focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => photo.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
    await capture(page,screen.name+'-cabin-zoom')
    await gallery.getByRole('button',{name:'Fit image'}).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button',{name:'Expand cabin image'})).toBeFocused()
    await page.getByRole('button',{name:'Continue to accommodation'}).click()
    await expect(page.getByRole('button',{name:'Hold and review'})).toBeDisabled()
    for (let count = 1; count <= 3; count++) {
      await page.getByRole('checkbox',{name:/^C1-\d+, seat, Available$/}).first().click()
      await expect(page.getByText(count + ' of 3 accommodations selected')).toBeVisible()
    }
    await capture(page,screen.name+'-party-accommodation')
    await page.getByRole('button',{name:'Hold and review'}).click()
    await expect(page.getByRole('heading',{name:'Review your journey'})).toBeVisible()
    const hold = new URL(page.url()).searchParams.get('hold')
    expect(hold).toBeTruthy()
    await page.reload()
    await expect(page.getByRole('timer')).toContainText('3 accommodations held')
    expect(new URL(page.url()).searchParams.get('hold')).toBe(hold)
    if(screen.width <= 790) await page.getByRole('button',{name:'Show journey summary'}).click()
    await expect(page.locator(screen.width <= 790 ? '#rw-mobile-details' : '.rw-summary')
      .getByText('USD 750,000.00',{exact:true})).toBeVisible()
    await capture(page,screen.name+'-reservation-review')
    if(screen.width <= 790) await page.getByRole('button',{name:'Hide journey summary'}).click()
    await page.getByRole('checkbox',{name:/I reviewed/}).check()
    await expect(page.getByRole('button',{name:'Confirm simulated reservation'})).toBeDisabled()
    await page.getByLabel(/^Traveler 2/).fill('Sam Morgan')
    await page.getByLabel(/^Traveler 3/).fill('Lee Morgan')
    await page.getByRole('checkbox',{name:/I reviewed/}).check()
    await audit(page)
    await capture(page,screen.name+'-traveler-details')
    const confirmed=page.waitForResponse(response=>response.url().endsWith('/confirm')&&response.request().method()==='POST')
    await page.getByRole('button',{name:'Confirm simulated reservation'}).click()
    const receipt=await (await confirmed).json()
    expect(receipt).toMatchObject({passengerCount:3,amountMinor:'75000000',status:'CONFIRMED'})
    await expect(page.getByRole('heading',{name:'Simulated reservation confirmed'})).toBeVisible()
    await capture(page,screen.name+'-family-booking')
    await page.getByRole('link',{name:'View ticket',exact:true}).click()
    const ticket = page.locator('.ot-view .ot-ticket')
    await expect(ticket).toContainText('SIMULATION ONLY — NOT VALID FOR BOARDING')
    await expect(ticket).toContainText(receipt.reference)
    await expect(ticket.locator('.ot-route i')).toHaveCount(3)
    await expect(ticket.locator('.ot-route img, .ot-route svg')).toHaveCount(0)
    await expect(ticket.locator('img, .ot-horizon')).toHaveCount(0)
    await expect(ticket.locator('.ot-head b')).toHaveCSS('font-family',/Project Space/)
    await expect(ticket.locator('.ot-stub dd').first()).toHaveCSS('font-family',/Inter/)
    for (const route of await ticket.locator('.ot-route strong').all()) {
      await expect(route).toHaveCSS('font-family','ui-monospace, monospace')
      await expect(route).toHaveCSS('font-weight','600')
      await expect(route).toHaveCSS('text-transform','uppercase')
      expect(await route.evaluate(el => {
        const style = getComputedStyle(el)
        return parseFloat(style.letterSpacing) / parseFloat(style.fontSize)
      })).toBeCloseTo(.17)
    }
    await audit(page)
    for(const width of [320,390,768,1024,1366,1920]){
      await page.setViewportSize({width,height:screen.height})
      if (width === 1366 && screen.name === 'desktop') await capture(page,'laptop-ticket')
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      expect(await ticket.evaluate(el=>[el,...el.querySelectorAll('dd, strong')].every(x=>x.scrollWidth<=x.clientWidth+1))).toBe(true)
    }
    await page.setViewportSize({width:screen.width,height:screen.height})
    for (const [i, name] of ['Avery Morgan','Sam Morgan','Lee Morgan'].entries()) {
      const row = page.getByRole('group',{name:'Tickets for ' + name})
      await row.getByRole('radio',{name:'View ticket'}).click()
      await expect(ticket).toContainText(name)
      await expect(ticket).toContainText(receipt.travelers[i].accommodation)
      await expect.poll(() => ticket.evaluate(el => el.getBoundingClientRect().top >=
        (document.querySelector('.od-topbar')?.getBoundingClientRect().bottom ?? 0))).toBe(true)
      await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}))
      await capture(page,screen.name+'-ticket-'+(i+1))
    }
    for (const [button, suffix] of [['Download ticket PDF','individual'],['Download all tickets','family']]) {
      const downloading = page.waitForEvent('download', {timeout:30000})
      await page.getByRole('button',{name:button}).last().click()
      const file = await downloading
      expect(file.suggestedFilename()).toMatch(/\.pdf$/)
      if (process.env.ORVIA_PARTY_SCREENSHOTS) await file.saveAs(join(process.env.ORVIA_PARTY_SCREENSHOTS,screen.name+'-'+suffix+'.pdf'))
    }
    await page.evaluate(() => { window.print = () => {
      const printed = document.querySelector('.ot-print')!
      document.body.dataset.printed = printed.getAttribute('aria-label') ?? ''
      printed.parentElement!.appendChild(printed.cloneNode(true))
    } })
    await page.getByRole('button',{name:'Print ticket'}).nth(1).click()
    await expect(page.locator('body')).toHaveAttribute('data-printed',/Sam Morgan/)
    if (process.env.ORVIA_PARTY_SCREENSHOTS) {
      await page.pdf({ path: join(process.env.ORVIA_PARTY_SCREENSHOTS, screen.name + '-print.pdf'), preferCSSPageSize:true, format:'A4', printBackground: true })
    }
    await page.evaluate(() => document.querySelector('.ot-print')?.remove())
    await page.getByRole('button',{name:'Back to My Journeys'}).click()
    await expect(page.getByRole('region',{name:'Upcoming journeys'})).toContainText('Explorer Class · 3')
    await capture(page,screen.name+'-my-journeys')
    await page.getByRole('button',{name:'Cancel reservation',exact:true}).click()
    await expect(page.getByRole('button',{name:'Keep reservation'})).toBeFocused()
    await page.getByRole('button',{name:'Keep reservation'}).click()
    if(await page.getByRole('button',{name:'Open menu'}).isVisible()) await page.getByRole('button',{name:'Open menu'}).click()
    await capture(page,screen.name+'-sidebar')
    await page.getByRole('button',{name:'Cancellation',exact:true}).click()
    await expect(page.getByRole('region',{name:'Eligible reservations'})).toContainText(receipt.reference)
    await capture(page,screen.name+'-cancellation')
    await page.getByRole('button',{name:'Cancel reservation',exact:true}).click()
    await expect(page.getByRole('dialog')).toContainText('Lee Morgan')
    await audit(page)
    await capture(page,screen.name+'-cancel-confirmation')
    await page.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
    await expect(page.getByRole('region',{name:'Cancellation history'})).toContainText(receipt.reference)
    await audit(page)
    await capture(page,screen.name+'-cancelled-history')
    const history = page.getByRole('region',{name:'Cancellation history'})
    await expect(history).toContainText('Cancelled on')
    await expect(history).toContainText('Lee Morgan')
    await expect(history.getByRole('button',{name:'Print cancelled ticket'})).toBeVisible()
    await history.getByRole('combobox').selectOption('1')
    for (const [button, suffix] of [['Download cancelled ticket PDF','history'],['Download all tickets','cancelled-family']]) {
      const pending = page.waitForEvent('download')
      await history.getByRole('button',{name:button}).click()
      const file = await pending
      if(process.env.ORVIA_PARTY_SCREENSHOTS) await file.saveAs(join(process.env.ORVIA_PARTY_SCREENSHOTS,screen.name+'-'+suffix+'.pdf'))
    }
    await history.getByRole('button',{name:'View cancelled ticket'}).click()
    await expect(ticket).toContainText('Sam Morgan')
    await expect(ticket.locator('.ot-watermark')).toHaveText('CANCELLED')
    await audit(page)
    await expect(ticket).toContainText('CANCELLED')
    await capture(page,screen.name+'-cancelled-ticket')
    {
      const pending = page.waitForEvent('download')
      await page.getByRole('button',{name:'Download ticket PDF'}).first().click()
      const document = await pending
      if(process.env.ORVIA_PARTY_SCREENSHOTS) await document.saveAs(join(process.env.ORVIA_PARTY_SCREENSHOTS,screen.name+'-cancelled.pdf'))
    }
    await page.getByRole('button',{name:'Back to Cancellation'}).click()
    if(await page.getByRole('button',{name:'Open menu'}).isVisible()) await page.getByRole('button',{name:'Open menu'}).click()
    await page.getByRole('button',{name:'My journeys',exact:true}).click()
    await expect(page.getByText('No confirmed reservations')).toBeVisible()
    await capture(page,screen.name+'-empty-journeys')
    await expect(page.getByText(receipt.reference)).toHaveCount(0)
    await page.getByRole('link',{name:'Cancellation history'}).click()
    await expect(history).toContainText(receipt.reference)
    await page.getByRole('link',{name:'Cancel reservation',exact:true}).click()
    await expect(page.getByText('No reservations are eligible for cancellation.')).toBeVisible()
    await capture(page,screen.name+'-empty-eligible')
  })
}

test('single accommodation radio and release from Cancellation', async ({page, request}) => {
  test.setTimeout(60000)
  page.setDefaultTimeout(12000)
  await page.setViewportSize({width:1440,height:940})
  await signIn(request,page)
  await showMission(page,'earth-orbit')
  await page.getByRole('radio',{name:/Select mission/}).click()
  await expect(page.getByRole('radio',{name:/Select mission/})).toBeChecked()
  await page.getByRole('button',{name:'Continue to departure'}).click()
  await page.getByRole('radio',{name:/classes available/,disabled:false}).first().click()
  await page.getByRole('button',{name:'Continue to cabin'}).click()
  await page.getByRole('radio',{name:/Explorer Class/}).press('Space')
  await page.getByRole('button',{name:'Continue to accommodation'}).click()
  await page.getByRole('radio',{name:/seat, Available/}).first().press('Space')
  await expect(page.getByRole('radio',{name:/seat, Selected/})).toBeChecked()
  await capture(page,'single-accommodation')
  await page.getByRole('button',{name:'Hold and review'}).click()
  await expect(page.getByRole('timer')).toBeVisible()
  await page.getByRole('button',{name:'Save and exit'}).click()
  await page.getByRole('button',{name:'Cancellation',exact:true}).click()
  await expect(page.getByRole('button',{name:'Release hold'})).toBeVisible()
  await capture(page,'active-hold')
  await page.getByRole('button',{name:'Release hold'}).click()
  await expect(page.getByRole('button',{name:'Keep hold'})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button',{name:'Release hold'}).click()
  await page.getByRole('button',{name:'Confirm release'}).click()
  await expect(page.getByRole('status').filter({hasText:'Hold released'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Release hold'})).toHaveCount(0)
})

test('planetary single tickets and concept restriction', async ({ page, request }) => {
  test.setTimeout(150000)
  page.setDefaultTimeout(14000)
  const first = 'Alexandria Francesca Valentina'
  const last = 'Montgomery Konstantinopoulos'
  await signIn(request, page, first, last)
  for (const destination of ['moon', 'mars', 'saturn']) {
    await page.setViewportSize({width:1440,height:940})
    await showMission(page,destination)
    await page.getByRole('radio',{name:/Select mission/}).first().click()
    await page.getByRole('button',{name:'Continue to departure'}).click()
    await page.getByRole('radio',{name:/classes available/}).first().click()
    await page.getByRole('button',{name:'Continue to cabin'}).click()
    await page.getByRole('radio',{name:/Explorer Class/}).click()
    await page.getByRole('button',{name:'Continue to accommodation'}).click()
    await page.getByRole('radio',{name:/, berth, Available$/}).first().click()
    await page.getByRole('button',{name:'Hold and review'}).click()
    await page.getByRole('checkbox',{name:/I reviewed/}).check()
    const result = page.waitForResponse(r=>r.url().endsWith('/confirm') && r.request().method()==='POST')
    await page.getByRole('button',{name:'Confirm simulated reservation'}).click()
    const receipt = await (await result).json()
    expect(receipt).toMatchObject({status:'CONFIRMED', passengerCount:1, destination:{slug:destination}})
    await page.getByRole('link',{name:'View ticket',exact:true}).click()
    const ticket = page.locator('.ot-preview .ot-ticket')
    await expect(ticket).toContainText(first + ' ' + last)
    await expect(ticket).toContainText(receipt.spacecraft.name)
    await expect(ticket).toContainText(receipt.reference)
    await expect(ticket.locator('.ot-route i')).toHaveCount(3)
    await expect(page.getByRole('button',{name:'Download all tickets'})).toHaveCount(0)
    for (const width of [1440,390,320]) {
      await page.setViewportSize({width,height:width===1440?940:844})
      expect(await ticket.evaluate(el=>[el,...el.querySelectorAll('dd, strong')].every(x=>x.scrollWidth<=x.clientWidth+1))).toBe(true)
      if(width!==320) await capture(page,destination+'-single-'+width)
    }
    const download = page.waitForEvent('download')
    await page.getByRole('button',{name:'Download ticket PDF'}).click()
    const file = await download
    const output = process.env.ORVIA_PARTY_SCREENSHOTS
    if(output) await file.saveAs(join(output,destination+'-single.pdf'))
    await page.getByRole('button',{name:'Cancel reservation',exact:true}).click()
    await page.getByRole('button',{name:'Confirm cancellation'}).click()
    const record = page.getByRole('region',{name:'Cancellation history'}).getByRole('listitem').filter({hasText:receipt.reference})
    await expect(record).toContainText('Cancelled on')
    await record.getByRole('button',{name:'View cancelled ticket'}).click()
    await expect(ticket).toContainText('CANCELLED')
    if(destination==='saturn') {
      // Browser-only layout fixture. Europa remains unavailable to the booking API.
      await page.route('**/api/reservations/'+receipt.reference, route=>route.fulfill({json:{
        ...receipt, status:'CANCELLED', canCancel:false, reference:'PREVIEW ONLY',
        destination:{slug:'europa',name:'Europa'}, mission:{name:'Europa Ice-Shell Flyby · Concept'},
      }}))
      await page.reload()
      await expect(ticket).toContainText('EUROPA')
      {
        const pending = page.waitForEvent('download')
        await page.getByRole('button',{name:'Download ticket PDF'}).first().click()
        const document = await pending
        if(process.env.ORVIA_PARTY_SCREENSHOTS) await document.saveAs(join(process.env.ORVIA_PARTY_SCREENSHOTS,'europa-concept.pdf'))
      }
      for(const width of [390,1440]){
        await page.setViewportSize({width,height:940})
        await capture(page,'europa-concept-fixture-'+width)
      }
    }
  }
})

test('itinerary pagination for two and six synthetic passengers', async ({page}) => {
  test.skip(!liveFrontend, 'The direct module fixture requires the local Vite server.')
  await page.goto(WEB + '/login')
  for (const count of [2, 6]) {
    const pending = page.waitForEvent('download')
    await page.evaluate(async size => {
      const path = '/src/components/reservations/ticket-pdf.ts'
      const { exportItinerary } = await import(path)
      const passengers = Array.from({length:size}, (_, i) => ({
        name: ['Zoë García', 'Łukasz Nowak', 'Élodie Müller', 'Νίκος Παππάς', 'Алексей Иванов', 'Alexandria '.repeat(17) + 'Ng'][i],
        accommodation: 'P-' + (i + 1),
      }))
      await exportItinerary({
        reference:'TEST-ONLY-' + size, status:'CONFIRMED', kind:'PRIVATE CABIN',
        departureAt:'2028-02-29T23:30:00Z', arrivalAt:'2028-03-01T02:45:00Z',
        mission:{name:'Lunar fixture'}, destination:{name:'Moon'},
        travelClass:{name:'Private cabin fixture'}, spacecraft:{name:'Test craft'},
      }, passengers, false)
    }, count)
    const file = await pending
    const { PDFDocument } = await import('pdf-lib')
    const { readFile } = await import('node:fs/promises')
    const pdf = await PDFDocument.load(await readFile(await file.path()))
    expect(pdf.getPageCount()).toBe(count)
    expect(pdf.getPages().every(p => Math.abs(p.getWidth()-595)<1 && Math.abs(p.getHeight()-842)<1)).toBe(true)
    if(process.env.ORVIA_PARTY_SCREENSHOTS) await file.saveAs(join(process.env.ORVIA_PARTY_SCREENSHOTS,'fixture-'+count+'.pdf'))
  }
})

test('journey sections, empty history and cancelled printing', async ({page, request}) => {
  test.setTimeout(60000)
  await signIn(request, page)
  await page.goto(WEB + '/dashboard?panel=cancellation&section=history')
  await expect(page.getByText('No cancellations yet.')).toBeVisible()
  await capture(page, 'empty-history')
  // Freeze the schedule for display tests without modifying departures or real tickets.
  const base = {
    serverTime: '2030-01-01T10:00:00Z', departureStatus: 'SCHEDULED', status: 'CONFIRMED',
    destination: {name:'Earth Orbit', slug:'earth-orbit'}, mission: {name:'Earth Orbit Circuit'},
    travelClass: {name:'Explorer Class'}, spacecraft: {name:'Test spacecraft'},
    amountMinor: '10000', currency:'USD', passengerCount:1, kind:'SEAT', accommodation:'C1-01',
    departureAt:'2030-01-01T09:00:00Z', arrivalAt:'2030-01-01T12:00:00Z',
    travelers:[{position:1, name:'Avery Morgan', accommodation:'C1-01'}],
  }
  const items = [
    { ...base, id:'active', reference:'ACTIVE' },
    { ...base, id:'past', reference:'PAST', arrivalAt:'2030-01-01T09:59:00Z' },
    { ...base, id:'void', reference:'VOID', status:'CANCELLED', cancelledAt:'2029-12-31T09:00:00Z' },
  ]
  await page.route('**/api/reservations', route => route.fulfill({json:{items}}))
  await page.goto(WEB + '/dashboard?panel=journeys')
  await expect(page.getByRole('region',{name:'Active journeys'})).toContainText('ACTIVE')
  await expect(page.getByRole('region',{name:'Completed journeys'})).toContainText('PAST')
  await expect(page.getByText('VOID')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Cancel reservation'})).toHaveCount(0)
  await page.getByRole('link',{name:'Cancellation history'}).click()
  await expect(page.getByText('VOID',{exact:true})).toBeVisible()
  await page.evaluate(() => { window.print = () => {
    const printed = document.querySelector('.ot-print')!
    printed.parentElement!.appendChild(printed.cloneNode(true))
  } })
  await page.getByRole('button',{name:'Print cancelled ticket'}).click()
  await expect(page.locator('.ot-print')).toContainText('CANCELLED')
  await expect(page.locator('.ot-print')).not.toContainText('CONFIRMED')
  const output = process.env.ORVIA_PARTY_SCREENSHOTS
  if (output) await page.pdf({path:join(output,'cancelled-print.pdf'),format:'A4',preferCSSPageSize:true,printBackground:true})
})
