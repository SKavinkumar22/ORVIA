
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const { ORVIA_QA_ORIGIN: origin, ORVIA_QA_API: api, ORVIA_QA_EMAIL: email, ORVIA_QA_PASSWORD: password,
  ORVIA_QA_TARGET: target, ORVIA_QA_SOURCE: source, ORVIA_QA_REPORT: report } = process.env;
if (origin !== 'http://127.0.0.1:5179' || !/^http:\/\/127\.0\.0\.1:\d+$/.test(api ?? '') || !email?.endsWith('@example.test') || !password || !report) throw Error('Invalid isolated browser environment');
const browser=await chromium.launch({headless:true});
const results=[]; const errors=[]; const apiFailures=[]; const external=[];
let authenticated=false;
const context=await browser.newContext({viewport:{width:1440,height:900}});

await context.route('**/*', async route=>{
  const url=new URL(route.request().url());
      // G3_ACTION_PACING
  if ([origin,api].includes(url.origin) ||
      ['data:','blob:'].includes(url.protocol)) {
    return route.continue();
  }
  external.push(url.origin); return route.abort();
});
const page=await context.newPage();
page.setDefaultTimeout(20000);
// G3_MISSION_DIAGNOSTICS
page.on('response', async response => {
  try {
    const url = new URL(response.url());
    if (url.origin !== api || url.pathname !== '/api/missions') return;
    const body = await response.json();
    const items = Array.isArray(body.items) ? body.items : [];
    console.log('MISSION_CATALOG', JSON.stringify({
      status: response.status(),
      total: body.total,
      items: items.map(item => ({
        slug: item.slug,
        status: item.status,
      })),
    }));
  } catch {
    console.log('MISSION_CATALOG: response unavailable');
  }
});
page.on('pageerror',error=>errors.push(error.message));
const capturedConsoleErrors = [];

page.on('console', message => {
  if (authenticated && message.type() === 'error') {
    capturedConsoleErrors.push({
      text: message.text(),
      url: message.location().url
    });
  }
});

function verifyConsoleErrors() {
  const matched = new Set();

  for (const message of capturedConsoleErrors) {

    let pathname = '';

    try {
      const location = new URL(message.url);
      if (location.origin === api) pathname = location.pathname;
    } catch { /* retain unknown errors */ }

    const is401 = /^Failed to load resource: the server responded with a status of 401/.test(message.text);

    const recovery = is401 && recovered401.find(r =>
      r.path === pathname && !matched.has(r)
    );

    if (recovery) {
      matched.add(recovery);
    } else {
      errors.push(message.text);
    }
  }
}
// G3_AUTH_RECOVERY_VERIFICATION
const authResponses = [];
const requestStarts = new WeakMap();
const recovered401 = [];

page.on('request', request => {
  requestStarts.set(request, performance.now());
});

page.on('response', response => {
  if (!authenticated || !response.url().startsWith(api+'/')) return;

  const request = response.request();

  authResponses.push({
    url: response.url(),
    path: new URL(response.url()).pathname,
    method: request.method(),
    status: response.status(),
    started: requestStarts.get(request) ?? performance.now(),
    received: performance.now()
  });
});

function verifyAuthenticationRecovery() {
  const usedRetries = new Set();

  for (const failure of authResponses.filter(r => r.status >= 400)) {

    if (failure.status !== 401 || failure.method !== 'GET') {
      apiFailures.push({path:failure.path,status:failure.status});
      continue;
    }

    const refresh = authResponses.find(r =>
      r.path === '/api/auth/refresh' &&
      r.method === 'POST' &&
      r.status >= 200 && r.status < 300 &&
      r.received >= failure.started
    );

    const retry = refresh && authResponses.find(r =>
      r.url === failure.url &&
      r.method === failure.method &&
      r.status >= 200 && r.status < 300 &&
      r.started >= refresh.received &&
      r.received > failure.received &&
      r.received - failure.received <= 15000 &&
      !usedRetries.has(r)
    );

    if (!refresh || !retry) {
      apiFailures.push({path:failure.path,status:failure.status});
      continue;
    }

    usedRetries.add(retry);

    recovered401.push({
      path:failure.path,
      initialStatus:401,
      refreshStatus:refresh.status,
      retryStatus:retry.status
    });
  }

  console.log('AUTH_RECOVERY_EVIDENCE',JSON.stringify(recovered401));
}
const redact = value => String(value).replaceAll(password,'[REDACTED]').replaceAll(email,'[SYNTHETIC EMAIL]');
async function run(name, fn){try{await fn();results.push({name,status:'PASS'});}catch(error){results.push({name,status:'FAIL',error:redact(error.stack ?? error.message)});}}
async function shot(name){const path=join(report,name+'.png');await page.screenshot({path});const png=await readFile(path);const size=page.viewportSize();expect(png.readUInt32BE(16)).toBe(size.width);expect(png.readUInt32BE(20)).toBe(size.height);}
function boxReady() {
  return page.getByRole('checkbox',{
    name:'Transactional journey and payment email'
  });
}
async function settle(){await page.waitForLoadState('networkidle',{timeout:30000});}
const qaLastAction = new Map();

async function paceAction(label) {
  const now = Date.now();
  const ordinary = (qaLastAction.get('navigation') ?? 0) + 8000;
  const sensitive = ['Notifications','Billing'].includes(label)
    ? (qaLastAction.get(label) ?? 0) + 16000
    : 0;

  const delay = Math.max(0, ordinary - now, sensitive - now);

  if (delay > 0) {
    await new Promise(resolve => setTimeout(resolve,delay));
  }

  const started = Date.now();
  qaLastAction.set('navigation',started);
  qaLastAction.set(label,started);
}

async function panel(label){await paceAction(label);const nav=page.getByRole('navigation',{name:'Passenger dashboard'});const item=nav.getByRole('button',{name:label,exact:true});const menu=page.getByRole('button',{name:'Open menu',exact:true});if(await menu.isVisible())await menu.click();await item.click();await expect(page.locator('.od-breadcrumb')).toHaveText('Passenger workspace / '+label);await settle();await expect(page.locator('#main-content')).toBeVisible();await expect(page.locator('.od-coming-soon')).toHaveCount(0,{timeout:20000});try {
  await expect(page.locator('#main-content [role=alert]')).toHaveCount(0,{timeout:20000});
} catch (error) {
  console.log('G3_ALERT_DETAIL',JSON.stringify({
    panel: label,
    alerts: await page.locator('#main-content [role=alert]').allTextContents()
  }));
  throw error;
}}
try{
  await run('Real passenger login',async()=>{
    await page.goto(origin+'/login');
    await page.locator('input[type=email]').fill(email);
    await page.locator('input[type=password]').fill(password);
    await page.locator('form button[type=submit]').click();
    await expect(page.locator('.od-workspace')).toBeVisible({timeout:20000});
    await settle(); authenticated=true;
  });
  if(!authenticated)throw Error('Authenticated checks cannot proceed: login failed');
  const labels=['Overview','My profile','Destinations','Spacecraft fleet','My journeys','Cancellation','Space commerce','Training','Billing','Departure & hospitality','Security','Settings','Notifications','Passenger concierge'];
  for(const label of labels)await run('Navigation: '+label,async()=>{await panel(label);});
  await run('Live rescheduling quote and confirmation',async()=>{
    await panel('My journeys');
    await page.getByRole('button',{name:'Reschedule journey',exact:true}).first().click();
    await expect(page.locator('.rv-reschedule')).toBeVisible();
    const mission=page.locator('.rv-reschedule select').nth(0);
        await expect(mission).toBeVisible();
    try {
      await expect(
        mission.locator('option[value="earth-orbit-circuit"]')
      ).toHaveCount(1,{timeout:20000});
    } catch (error) {
      console.log('RESCHEDULE_SELECT_OPTIONS',JSON.stringify(
        await page.locator('.rv-reschedule select').evaluateAll(
          elements => elements.map(element => ({
            options: Array.from(element.options).map(option => ({
              value: option.value,
              label: option.textContent
            }))
          }))
        )
      ));
      console.log('RESCHEDULE_VISIBLE_TEXT',
        await page.locator('.rv-reschedule').innerText());
      await shot('reschedule-diagnostic');
      throw error;
    }
    await mission.selectOption('earth-orbit-circuit');
    const d=page.locator('.rv-reschedule select').nth(1);
    await expect(d.locator(`option[value="${target}"]`)).toHaveCount(1,{timeout:15000});
    await d.selectOption(target);
    await page.locator('.rv-reschedule select').nth(2).selectOption('explorer');
    await page.getByRole('group',{name:'Available accommodations'}).getByRole('checkbox').first().check();
    const quoteResponse=page.waitForResponse(r=>r.url().endsWith('/reschedule/quote')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Get rescheduling quote'}).click();
    const quote=await quoteResponse;expect(quote.status()).toBe(201);const data=await quote.json();
    expect(data.creditAppliedMinor).toBe('25000000');expect(data.additionalPaymentMinor).toBe('10000');expect(data.refundMinor).toBe('0');
    await expect(page.getByText('Credit transferred',{exact:true})).toBeVisible();await shot('rescheduling-quote');
    const confirmed=page.waitForResponse(r=>r.url().endsWith('/reschedule')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Confirm rescheduling'}).click();expect((await confirmed).status()).toBe(200);
    await expect(page.getByText('Replacement reservation for '+source+'.',{exact:true})).toBeVisible({timeout:15000});await shot('replacement-ticket');
  });
  await run('Cancellation history shows original',async()=>{
    await paceAction('Cancellation');await page.goto(origin+'/dashboard?panel=cancellation&section=history');await expect(page.locator('.od-workspace')).toBeVisible();await expect(page.getByText(source,{exact:true}).first()).toBeVisible({timeout:15000});await shot('cancellation-history');
  });
  await run('Notifications read and preference persistence',async()=>{
    await panel('Notifications');const mark=page.getByRole('button',{name:'Mark read',exact:true}).first();await expect(mark).toBeVisible();
    const read=page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/read'));await mark.click();expect((await read).ok()).toBe(true);await expect(boxReady()).toBeEnabled({timeout:20000});
    const box=page.getByRole('checkbox',{name:'Transactional journey and payment email'});await expect(box).toBeChecked();
    const save=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/email-preferences'));await box.click();expect((await save).ok()).toBe(true);await expect(box).not.toBeChecked({timeout:15000});
        await expect(box).toBeEnabled({timeout:20000});

    const persisted = page.waitForResponse(
      r => r.request().method() === 'GET' &&
      r.url().endsWith('/email-preferences'),
      {timeout:30000}
    );

    await paceAction('Notifications');await page.reload();

    const preferenceResponse = await persisted;

    expect(preferenceResponse.ok()).toBe(true);

    const preferenceData = await preferenceResponse.json();

    expect(preferenceData.transactionalEmail).toBe(false);

    await expect(box).toBeVisible({timeout:20000});
    await expect(box).not.toBeChecked({timeout:20000});

    await settle();

    await expect(
      page.locator('#main-content [role=alert]')
    ).toHaveCount(0,{timeout:20000});

    await shot('notifications');
  });
  await run('Deterministic concierge',async()=>{
    await panel('Passenger concierge');await page.getByLabel('Your question').fill('How do I review a refund?');
    const answer=page.waitForResponse(r=>r.url().endsWith('/api/concierge')&&r.request().method()==='POST');await page.getByRole('button',{name:'Ask concierge'}).click();const r=await answer;expect(r.status()).toBe(201);const data=await r.json();expect(data.mode).toBe('knowledge');await expect(page.getByRole('log')).toContainText(data.answer);await shot('concierge');
  });
  for(const label of ['Overview','Billing','Space commerce','Notifications','Passenger concierge'])await run('Axe: '+label,async()=>{await panel(label);const a=await new AxeBuilder({page}).analyze();expect(a.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);if(['Overview','Billing','Space commerce'].includes(label))await shot(label.toLowerCase().replaceAll(' ','-'));});
  for(const width of [320,375,768,1024,1280,1440,1920,3840]){
    await page.setViewportSize({width,height:900});
    for(const label of ['Overview','Billing','Notifications','Space commerce'])await run(`Responsive ${width}: ${label}`,async()=>{await panel(label);const sizes=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport+1);if(width===375&&label==='Overview')await shot('mobile-dashboard');});
  }
    await settle();
  verifyAuthenticationRecovery();
  verifyConsoleErrors();

  await run('No unexpected page or console errors',async()=>expect(errors).toEqual([]));
  await run('No unexpected API HTTP failures after login',async()=>expect(apiFailures).toEqual([]));
}catch(error){results.push({name:'Browser execution',status:'FAIL',error:redact(error.stack ?? error.message)});}
finally{await context.close();await browser.close();await writeFile(join(report,'browser-results.json'),JSON.stringify({results,errors:errors.map(redact),apiFailures,recovered401,blockedExternalOrigins:[...new Set(external)]},null,2));}
for(const r of results)console.log(r.status+' '+r.name+(r.error?' — '+r.error:''));
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
