
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { once } from 'node:events';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TokenService } from '../src/auth/services/token.service.js';

const database = process.env.ORVIA_PHASE13_TEST_DB;
const reportDir = process.env.ORVIA_G3_REPORT;
const origin = 'http://127.0.0.1:5179';

function childEnvironment() {
  const allow = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|SYSTEMDRIVE|COMSPEC|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|HOMEDRIVE|HOMEPATH|PROGRAMFILES|PROGRAMFILES\(X86\)|NUMBER_OF_PROCESSORS|PLAYWRIGHT_BROWSERS_PATH)$/i;
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => allow.test(key)));
}

describe.skipIf(!database || !reportDir)('G3 live isolated passenger browser', () => {
  let app: INestApplication | undefined;
  let vite: ChildProcess | undefined;
  let browser: ChildProcess | undefined;
  let viteLog: ReturnType<typeof createWriteStream> | undefined;
  let browserLog: ReturnType<typeof createWriteStream> | undefined;

  afterAll(async () => {
    for (const child of [browser, vite]) {
      if (child && child.exitCode === null && child.signalCode === null) {
        const exited = once(child, 'exit').catch(() => undefined);
        child.kill();
        await Promise.race([exited, new Promise<void>(r => setTimeout(r, 3000))]);
      }
    }
    viteLog?.end();
    browserLog?.end();
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('runs authenticated live dashboard navigation, rescheduling and browser quality checks', async () => {
    const target = new URL(database!);
    if (!['postgres:', 'postgresql:'].includes(target.protocol) || target.hostname !== '127.0.0.1' ||
      target.port !== '55440' || target.pathname !== '/orvia_phase13_verify' || target.username !== 'orvia_verify' ||
      [...target.searchParams].some(([k,v]) => k !== 'schema' || v !== 'public')) throw new Error('Unsafe DB target');
    for (const [k,v] of Object.entries({ DATABASE_URL: target.href, NODE_ENV: 'test', CORS_ORIGINS: origin,
      ORVIA_RESERVATIONS_ENABLED: 'true', ORVIA_SANDBOX_PAYMENTS: 'true', ORVIA_DEPARTURE_ENABLED: 'true',
      ORVIA_SMTP_MODE: '', SMTP_HOST: '', ORVIA_AI_CHAT_COMPLETIONS_URL: '', ORVIA_AI_API_KEY: '', ORVIA_AI_MODEL: '' })) vi.stubEnv(k,v);
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
    app.enableCors({ origin, credentials: true, methods: ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'], allowedHeaders: ['Content-Type','Authorization'] });
    await app.init();
    const db = app.get(PrismaService);
    const [identity] = await db.$queryRaw<{database: string; role: string; privileged: boolean}[]>`
      SELECT current_database() AS database, current_user AS role, (rolsuper OR rolcreatedb OR rolcreaterole) AS privileged FROM pg_roles WHERE rolname=current_user`;
    expect(identity).toEqual({ database: 'orvia_phase13_verify', role: 'orvia_verify', privileged: false });
    const email = 'phase13-browser-' + randomUUID() + '@example.test';
    const password = 'OrviaQA!' + randomBytes(24).toString('hex');
    const user = await db.user.create({data:{firstName:'Browser',lastName:'Verification',email,
      passwordHash:await argon2.hash(password),role:'CUSTOMER',status:'ACTIVE',emailVerifiedAt:new Date(),
      passengerProfile:{create:{country:'India',city:'Coimbatore',timezone:'Asia/Kolkata'}}}});
    const mission = await db.mission.findUniqueOrThrow({where:{slug:'earth-orbit-circuit'}, include:{spacecraft:true,classes:{where:{travelClass:{slug:'explorer'}}}}});
    const classId = mission.classes[0].travelClassId;
    async function departure(days:number, price:bigint) {
      const at = new Date(Date.now()+days*86400000+Math.floor(Math.random()*600000));
      const d = await db.missionDeparture.create({data:{missionId:mission.id,spacecraftId:mission.spacecraftId,
        passengerCapacity:mission.spacecraft.passengerCapacity,departureAt:at,arrivalAt:new Date(+at+3600000),
        durationMinutes:60,status:'SCHEDULED',currency:'USD'}});
      await db.departureClassInventory.create({data:{departureId:d.id,missionId:mission.id,travelClassId:classId,capacity:2,priceMinor:price}});
      return d;
    }
    const price = 25000000n;
    const original = await departure(12,price);
    const replacement = await departure(13,price+10000n);
    const now = new Date();
    const leader = await db.reservation.create({data:{userId:user.id,departureId:original.id,travelClassId:classId,classCapacity:2,position:1,
      status:'CONFIRMED',requestId:randomUUID(),createdAt:new Date(+now-1000),expiresAt:new Date(+original.departureAt+3600000),confirmedAt:now,
      reference:'ORV-'+randomBytes(12).toString('hex').toUpperCase(),amountMinor:price,currency:'USD',travelerName:'Browser Verification',
      events:{create:{status:'CONFIRMED',occurredAt:now}}}});
    const session = await db.session.create({data:{userId:user.id,familyId:randomUUID(),refreshTokenHash:randomUUID(),expiresAt:new Date(Date.now()+3600000)}});
    const token = await app.get(TokenService).generateAccessToken(user.id,session.id);
    await request(app.getHttpServer()).post('/api/billing').auth(token,{type:'bearer'}).set('Origin',origin).send({id:leader.id,kind:'trip',currency:'USD',amount:price.toString(),parts:1,sequence:1,method:'wallet',requestId:randomUUID()}).expect(201);
    await app.listen(0,'127.0.0.1');
    const address = app.getHttpServer().address() as {port:number};
    const api = 'http://127.0.0.1:'+address.port;
    const web = resolve(process.cwd(),'../web');
    const baseEnv = childEnvironment();
    viteLog = createWriteStream(resolve(reportDir!,'vite.log'));
    vite = spawn(process.execPath,[resolve(web,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5179','--strictPort'],{
      cwd:web,env:{...baseEnv,VITE_API_URL:api,VITE_RESERVATIONS_ENABLED:'true',VITE_SANDBOX_PAYMENTS:'true',VITE_DEPARTURE_ENABLED:'true'},stdio:['ignore','pipe','pipe'],windowsHide:true,
    });
    vite.stdout?.pipe(viteLog,{end:false}); vite.stderr?.pipe(viteLog,{end:false});
    let ready=false;
    for(let i=0;i<60;i++) {
      if(vite.exitCode!==null) throw new Error('Dedicated Vite process exited');
      try { const r=await fetch(origin,{signal:AbortSignal.timeout(1000)}); if(r.ok){ready=true;break;} } catch { /* startup */ }
      await new Promise<void>(r=>setTimeout(r,500));
    }
    expect(ready).toBe(true);
    browserLog=createWriteStream(resolve(reportDir!,'browser.log'));
    browser=spawn(process.execPath,[resolve(web,'tests/phase13-live-browser.mjs')],{cwd:web,env:{...baseEnv,
      ORVIA_QA_ORIGIN:origin,ORVIA_QA_API:api,ORVIA_QA_EMAIL:email,ORVIA_QA_PASSWORD:password,
      ORVIA_QA_TARGET:replacement.id,ORVIA_QA_SOURCE:leader.reference!,ORVIA_QA_REPORT:reportDir!},stdio:['ignore','pipe','pipe'],windowsHide:true});
    browser.stdout?.pipe(browserLog,{end:false}); browser.stderr?.pipe(browserLog,{end:false});
    const [code]=await once(browser,'exit');
    expect(code).toBe(0);
    const change=await db.reservationChange.findFirstOrThrow({where:{originalReservationId:leader.id}});
    expect(change.transferredCreditMinor).toBe(price);
    expect((await db.reservation.findUniqueOrThrow({where:{id:change.replacementReservationId}})).departureId).toBe(replacement.id);
  }, 600000);
});
