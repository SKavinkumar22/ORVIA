<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

### ORVIA destination catalog

Apply migrations to an isolated or explicitly approved PostgreSQL database, then set `DATABASE_URL` for the seed process and run the following from `apps/api`.

```sh
pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm exec prisma generate --config prisma7.config.ts
node prisma/seed-destinations.mjs
```

The seed inserts nine destinations by slug and preserves existing catalog entries on repeat runs. It does not load environment files or send email.

| Method and path | Access and behavior |
| --- | --- |
| `GET /api/destinations` | Public catalog with `q`, `category`, `status`, `featured`, `page`, and `limit` filters. Page size defaults to 20 and is capped at 50. |
| `GET /api/destinations/:slug` | Public detail with scientific sources, the distance basis, and separately labeled simulation fields. |
| `POST /api/destinations` | Verified administrator with a bearer token and allowed request origin. Creates a validated record and rejects duplicate slugs. |
| `PATCH /api/destinations/:slug` | Same administrator requirements. Updates the status and featured flag. |

Planet distance values are Sun-centred reference orbital distances. The Moon uses a rounded mean distance from Earth. Earth Orbit uses an illustrative altitude. These measurements describe astronomical references, and journey durations and experiences describe the fictional simulation. The Explorer distinguishes cinematic 2D imagery from credited scientific references.

### ORVIA mission and fleet catalog

Migration `20261211110000_passenger_catalog` introduced indexed public catalog visibility and Europa's scientific reference. After the initial exploration rollout, migration `20261212100000_passenger_destination_selection` limits passenger discovery to Earth Orbit, Moon, Mars, Saturn and Europa while preserving the ten-record catalog. Visibility is independent of mission status and inventory. The mission seed includes the Europa Ice-Shell Flyby with an unavailable concept departure. Verified administrators can inspect the complete catalog through `GET /api/destinations/admin/catalog` or `GET /api/destinations/admin/catalog/:slug` and the complete mission list through `GET /api/admin/missions`.

Migration `20261211100000_mission_catalog` adds a catalog for the fictional simulator. Destinations link to missions, each mission defines an assigned spacecraft and compatible classes, and each departure records UTC times and a per-class inventory and price. Spacecraft specifications, facilities, itinerary stops and mission and departure eligibility are separate records. Composite foreign keys enforce spacecraft assignment, capacity, and class compatibility. A PostgreSQL trigger updates each departure's allocated capacity atomically when class allocations change. The migration preserves the existing destination and passenger records.

Run the following from `apps/api` once the target database is explicitly approved. Configure `DATABASE_URL` and `SHADOW_DATABASE_URL` for Prisma and provide `DATABASE_URL` in the shell for seed processes. Use a separate database for testing.

```powershell
pnpm.cmd exec prisma validate --config prisma7.config.ts
pnpm.cmd exec prisma migrate deploy --config prisma7.config.ts
pnpm.cmd exec prisma generate --config prisma7.config.ts
node prisma/seed-destinations.mjs
node prisma/seed-missions.mjs
```

An already populated destination catalog can skip the destination seed. With Europa, the mission seed produces five spacecraft, five classes, ten missions, 14 departures and 46 class allocations. It preserves records on repeat runs. The dates are fixed 2027 demonstration fixtures. The API treats past departures as unavailable. Restart the application after generating the production client when the service owner approves the restart.

| Public read | Parameters and response |
| --- | --- |
| `GET /api/spacecraft` | `q`, `page`, `limit`, `sort=name\|-name` |
| `GET /api/spacecraft/:slug` | Specifications, facilities and mission compatibility |
| `GET /api/missions` | `q`, `destination`, `spacecraft`, `travelClass`, `status`, `departureStatus`, inclusive UTC dates `from` and `to`, `page`, `limit`, `sort=name\|-name` |
| `GET /api/missions/:slug` | Mission, destination, spacecraft and eligibility |
| `GET /api/missions/:slug/departures` | `from`, `to`, `status`, `departureId`, `page`, `limit`, `sort=date\|-date`; includes class inventory and simulated prices |
| `GET /api/missions/:slug/classes` | Mission compatibility, or pricing and availability for an optional `departureId` |
| `GET /api/missions/:slug/itinerary` | Ordered mission itinerary |
| `GET /api/travel-classes` | `q`, `page`, `limit`, `sort=name\|-name` |

List limits default to 20 and allow up to 50. Prices use decimal strings representing integer ISO currency minor units. The mission list starting price applies to the earliest matching selectable departure and its currency. Availability reflects allocated simulator capacity. Archived missions are hidden from public reads.

Verified administrators with bearer authentication and an allowed origin can use `PUT /api/admin/spacecraft/:slug`, `PUT /api/admin/travel-classes/:slug`, `PUT /api/admin/missions/:slug`, `POST /api/admin/missions/:slug/departures`, and `PUT /api/admin/missions/:slug/departures/:departureId`. PUT accepts a complete representation. Each successful mutation and its catalog payload commit in the same transaction as an actor-attributed audit row. Fleet capacity changes can conflict with assigned departures. Administrators can cancel a departure or archive a mission.

The `(departureId, travelClassId)` inventory key is the integration point for simulated reservations. Phase 6 adds accommodation holds and confirmation using the existing class allocations. See the [reservation API and activation notes](../../docs/ORVIA-RESERVATIONS.md).

### Windows mail startup profiles

From the repository root, use `pnpm run dev:mailpit` for loopback SMTP on port 1025 and view messages on the local dashboard at port 8025. Use Mailpit or mocks for automated tests.

Use `pnpm run dev:brevo` for Brevo on port 587 with STARTTLS. The launcher reads the existing sender from the ignored `apps/api/.env.brevo.local` profile and the SMTP credentials from the existing DPAPI-protected `%LOCALAPPDATA%\ORVIA\brevo-smtp-credential.xml` under the Windows account that saved it. It passes credentials to the backend process environment. Set `FRONTEND_URL` in `.env.brevo.local` to persist the intended public HTTPS origin for recipients outside the local development machine.

Append `-CheckProfile` to validate local settings without a network connection or `-Diagnose` to verify the SMTP handshake without sending mail. Production uses server-injected SMTP settings and a public HTTPS `FRONTEND_URL`. Supply `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, and provider credentials `SMTP_USER` and `SMTP_PASSWORD` through your secret configuration. Never use the Brevo profile in automated tests.

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ pnpm install
```

## Compile and run the project

```bash
# development
$ pnpm run start

# watch mode
$ pnpm run start:dev

# production mode
$ pnpm run start:prod
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ pnpm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It installs `@nestjs/observe`, wires it into `AppModule` and `main.ts`, and writes the app key and secret into `.env`, which every `nest start` script (`start`, `start:dev`, `start:debug`) then loads. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand:

```bash
$ pnpm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/sdk) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
