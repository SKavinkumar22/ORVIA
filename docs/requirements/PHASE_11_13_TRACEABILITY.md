# ORVIA Phase 11–13 Traceability

## Evidence boundary

The repository's authoritative product source is [ORVIA_MASTER_REQUIREMENTS.md](./ORVIA_MASTER_REQUIREMENTS.md). It defines product areas and design principles at roadmap level, but does not contain Phase 11–13 acceptance criteria. No prior Phase 11 audit or traceability artifact was found in the repository. The detailed Phase 12–13 criteria used below are therefore the implementation request supplied for this work, not an independently verified master specification. Complete traceability to the original product requirements remains unavailable.

## Phase 11 master-roadmap reconciliation

| Master requirement area | Current evidence | Reconciliation |
| --- | --- | --- |
| Authentication and passenger profiles | Auth, session, and passenger-profile modules and protected dashboard routes exist. | Implemented at source level; full account-security regression is covered only by the existing suite. |
| Discovery and simulation | Public destination, mission, spacecraft, and departure catalogs plus a 2D passenger explorer exist. | Partially implemented; the master design calls for a realistic rotating Earth, while the current web documentation describes a 2D environment. |
| Travel products and commerce | Reservations, parties, sandbox payments/installments, cart, stock holds, orders, and product catalogs exist. | Paid cancellation/refunds and commerce restocking are source- and isolated-DB-tested; rescheduling success and inventory transfer remain unverified. |
| Passenger preparation | Training, readiness, baggage, check-in, and boarding flows exist. | Existing flows remain; a boarded party member is verified to block cancellation. Training transfer/prerequisite and full boarding/check-in browser journeys remain unverified. |
| Mission changes | Existing reservation cancellation existed without paid refunds or rescheduling. | Paid party cancellation and replacement-reservation source paths exist; cancellation is isolated-DB-tested. Successful rescheduling remains blocked by the skipped cabin fixture and needs separate verification. |
| Passenger service and operations | Auth mail, staff APIs, audits, sandbox billing, and departure operations exist. | Persistent notifications and a provider-capable concierge are added; notification ownership/read states and deterministic concierge fallback are isolated-DB-tested. External delivery is intentionally disabled. |
| Design, licensing, and performance | ORVIA black/violet and Inter UI conventions are present in the web application and asset register. | Partial; asset-owner/license approval, 320–3840px coverage, performance budgets, and the master rotating-Earth requirement were not verified in this cycle. |

## Phase 12 request reconciliation

| Requirement group | Source implementation | Verification status |
| --- | --- | --- |
| Paid party cancellation | Owner-scoped, idempotent cancellation; configurable full/partial/no-refund windows; integer-minor-unit calculations; party release; boarding denial; history and notifications. | Isolated PostgreSQL e2e passed for a paid three-person party, full refund, billing closure, immutable payment, repeat request, and boarded-member denial. Training/hospitality reconciliation trigger effects were not fixture-tested. |
| Refund ledger | Immutable payment-linked refund rows, request-key idempotency, successful-payment ownership, per-payment/cancellation cap enforcement, history, and net billing balances. | Isolated PostgreSQL e2e passed for partial/full order refunds, duplicate request replay, concurrent excessive refunds, and fulfillment restrictions. Unit refund tests passed 5/5 in the previous focused run. |
| Rescheduling | Server quote, live availability recheck, party-size/class checks, replacement link, credit, new obligation/refund, and training transfer. | Source builds; no successful or concurrent reschedule e2e. The passenger/class cabin fixture seed was skipped, so this workflow remains unverified. |
| Instalments | Successful attempts remain immutable; cancelled obligations close in billing; replacement credit and upcoming reminders are represented. | New cancellation integration verifies a paid obligation closes. Full/two-/three-instalment full-suite result is not certified in this cycle. Reminder scheduler and due-date behavior remain unverified. |
| Commerce cancellation/refunds | Pending cancellation retained; paid unfulfilled refunds; fulfillment restrictions; unique full-refund restock and state/event history. | Isolated PostgreSQL e2e passed for partial/full refund, request replay, one-time restocking, post-fulfillment refusal, and concurrent refund cap. |
| Passenger interfaces | Cancellation reason/policy estimate/history, replacement ticket links, billing totals/history, order refund form, notifications, and concierge. | Public responsive suite passed 8 viewports (320–3840px); public Axe suite passed 6 cases. Authenticated Phase 12–13 browser journeys were not verified. Screenshots are in the external verification directory, but integrated-browser viewport sizing was constrained. |

## Phase 13 request reconciliation

| Requirement group | Source implementation | Verification status |
| --- | --- | --- |
| Notifications | User-scoped records, unread count, pagination, mark-one/all, dedupe, preferences, and event producers. | Isolated PostgreSQL e2e passed persistence, ownership, paging, read-state, preference suppression, payment/refund/cancellation events, admin targeting, and pending outbox consistency. Training/boarding producers are source-wired but not separately exercised. |
| Communications | Transactional outbox, claim lease, bounded retries, stable IDs, and Mailpit-only worker. | Outbox rows remain pending and no message was sent. SMTP/Mailpit delivery, retry recovery, and terminal suppression worker behavior were not run. No external SMTP provider was contacted. |
| Concierge | Authenticated, rate-limited endpoint; HTTPS provider adapter; deterministic fallback; sensitive-input rejection and bounded output. | Isolated e2e passed authentication, fallback, sensitive-input rejection, injection-style prompt handling, and rate limit. Mocked provider behavior passed focused unit tests; no live provider was used. |
| Passenger UI | Notification centre, unread indicator, preferences, concierge panel, suggestions and responsive styles. | Public page responsive/Axe suites pass. Authenticated notification, concierge, billing, and reservation browser workflows remain unverified; browser API interception did not work in the integrated pane. |

## Release gates

- Additive migration sources: `20261216090000_commerce_refund_states` and `20261216100000_phase12_13_foundation`.
- Isolated database: PostgreSQL 17 in a dedicated Docker container, published only at `127.0.0.1:55440`, database `orvia_phase13_verify`, role `orvia_verify` (verified non-superuser/no createdb/no createrole); separate shadow DB `orvia_phase13_shadow`. The primary listener on `5432` was not connected to.
- Baseline: all 16 historical migration SQL files applied to the fresh verifier DB using the restricted role; Prisma recorded 16 applied migrations before rehearsal. The 16-migration SQL baseline, destination/mission seeds, and one sentinel were backed up to `orvia-pre-phase12.dump` (165,466 bytes, 390 catalog entries) in the external temp verification directory. Restore to `orvia_phase13_restorecheck` succeeded; all 52 baseline table fingerprints matched (0 differences).
- Migration rehearsal: both additive migrations applied successfully. Prisma reports 18/18 current; `migrate diff --from-migrations ... --to-config-datasource --exit-code` reported no difference. Post-migration fingerprints matched all 52 baseline tables (0 differences); total tables are 58. Counts: 6 new tables, 3 new enum types, 12 new foreign keys, 6 new triggers, 20 indexes.
- Isolated PostgreSQL e2e: 7/7 tests passed. Covered paid party cancellation/refund, immutable payment/billing closure, boarded-member denial, notification persistence/ownership/paging/read/preferences/announcement/outbox state, concierge fallback/input/rate limits, commerce partial/full refunds, one-time restock, fulfillment denial, and concurrent refund caps. No real money movement or external email occurred.
- Frontend browser: existing responsive suite passed 8 viewports from 320px to 3840px; accessibility suite passed 6 checks with no Axe violations. Screenshots: `landing-desktop.png` and `landing-mobile.png` in the external verification directory. Authenticated dashboard screens were not browser-verified.
- Prisma validation/client generation, API/frontend builds, API/frontend lint, `git diff --check`, and `pnpm audit --prod` passed; audit reported no known vulnerabilities.
- Full unit suite: the previous intermediate report was 294 tests, but the latest full rerun was explicitly skipped and is not certified. Focused tests from the prior cycle passed; the new isolated e2e suite is verified separately above.
- Not verified: successful/concurrent rescheduling and seat transfer, failed-reschedule rollback, transfer of training prerequisites, training/boarding event producers, live Mailpit dispatch/retries, authenticated browser flows, and final full unit regression. The cabin fixture seed and commerce seed commands were skipped; a narrow product fixture was created inside the isolated e2e test only.
- Primary activation readiness: **FAIL** until the full unit suite is explicitly run to completion, the remaining rescheduling/training/Mailpit/browser gates are addressed, and a controlled activation approval is provided. Never run these migrations against port `5432` or `orvia_db`.

## Final local closure addendum - 2026-12-17

The acceptance results below supersede the preliminary
verification results recorded in earlier sections.

### Phase 11 - Requirements reconciliation

- Master roadmap reviewed.
- Available requirement areas reconciled against implementation.
- Original detailed Phase 11 acceptance criteria remain unavailable.
- The 2D explorer replaces the previously proposed rotating Earth
  in accordance with the revised project direction.
- Full historical traceability is not certified.

### Phase 12 - Cancellation, refunds and rescheduling

- Local functional implementation accepted.
- Financial and scheduler integration: 21/21 passed.
- Successful and competing rescheduling verified.
- Failed-replacement rollback verified.
- Transferred payment credit and refund reconciliation verified.
- Training transfer and capacity cases verified.
- Latest sequential-query correction passed API regression.

### Phase 13 - Communications and concierge

- Communications integration: 12/12 passed.
- Local Mailpit delivery, retry and suppression covered.
- Notification ownership and preferences verified.
- Concierge fallback and request limits verified.
- Live external AI and SMTP providers are not certified.

### Consolidated acceptance

- API unit regression: 300/300.
- Authenticated browser acceptance: 58/58.
- Session renewal: 6/6.
- Final automated gates: 14/14.
- Backup restore and migration rehearsal: 8/8.
- Primary database activation: 9/9.
- Final local UI acceptance: 9/9.
- Manual browser and zoom acceptance: user approved.
- Primary API database health: passed in read-only configuration.
- Original application table data preserved: 52/52.
- Primary application tables: 58.
- Completed primary migrations: 19.
- Production dependency audit: zero known vulnerabilities
  at the time of verification.

### Deferred production release requirements

- Investigate the unresolved PostgreSQL concurrent-query
  deprecation warning before production release.
- Review and optimize the Vite bundle-size warning.
- Verify production configuration, network security,
  external services, and asset licensing.
- Primary runtime health was checked in read-only test mode,
  not through a complete production passenger journey.
- Latest refund mutation browser coverage was not independently
  rerun after the sequential-query correction.
- Persist and verify the required feature flags in the intended
  deployment environment.

### Closure disposition

Phase 11: scoped reconciliation complete with a documented
historical traceability exception.

Phase 12: local development and acceptance complete.

Phase 13: local development and acceptance complete.

Formal Git checkpoint: pending explicit user authorization.
Public deployment: not authorized or performed.

Phase 14 development may proceed after closure approval.
Production release remains subject to the deferred release gates.


## Authorized local closure checkpoint - 2026-12-17

The project owner has authorized a local Git checkpoint
for Phases 11, 12 and 13, subject to secret scanning.

Closure disposition:

- Phase 11: scoped reconciliation complete, with the
  documented historical requirements traceability exception.
- Phase 12: local implementation, testing, primary schema
  activation and application acceptance complete.
- Phase 13: local implementation, testing, primary schema
  activation and application acceptance complete.

The primary read-only API health check passed.
All 52 original application table fingerprints were unchanged.
The primary database contains 58 application tables and
19 completed migrations.

The original backup and isolated databases are preserved.

This checkpoint records local phase closure only.
Outstanding production release requirements remain open.

No Git push or public deployment is authorized.

Next development phase:
Phase 14 - Administration and Analytics.
