# Phase 6 simulated reservations

The mission planner carries the departure and class into cabin selection. A class allocation defines its accommodation range from 1 through capacity. The cabin configuration assigns the spacecraft's visual columns and section sizes. Each class has a distinct accommodation prefix. Position labels describe simulator accommodations.

`DepartureClassInventory` remains authoritative for capacity and price. Availability subtracts confirmed reservations and unexpired holds from the existing allocation. `Reservation` records the accommodation claim and its ownership. `ReservationEvent` records creation, release, expiry and confirmation. Confirmations record immutable minor-unit amounts and currency. The confirmation event is available as the future notification integration point.

The reservation transaction acquires a PostgreSQL transaction-scoped lock before changing occupancy. Partial unique indexes enforce one active claim per accommodation, one current hold per passenger and one confirmed reservation per passenger per departure. A composite foreign key ties each admission to the departure class and its capacity. The preserved history constrains deletion of used classes and capacity reductions that would invalidate an assigned position. Expiry is applied on writes and evaluated on reads, so stale holds cannot consume available capacity.

## API

| Method and path | Purpose |
| --- | --- |
| `GET /api/reservations/departures/:id/accommodation` | Class comparison, layout and current availability |
| `POST /api/reservations/holds` | Create or replace a hold with a client request UUID |
| `GET /api/reservations/holds/current` | Resume the signed-in passenger's current hold |
| `GET /api/reservations/holds/:id` | Retrieve a hold and current server quote |
| `DELETE /api/reservations/holds/:id` | Release the signed-in passenger's hold |
| `POST /api/reservations/holds/:id/confirm` | Confirm with the reviewed quote and return the existing reference on retry |
| `GET /api/reservations` | List the signed-in passenger's confirmed and cancelled journeys |
| `POST /api/reservations/:reference/cancel` | Cancel the entire party before departure and release all its units |
| `GET /api/reservations/:reference` | Retrieve an owned confirmation |
| `GET /api/admin/reservations[/:reference]` | Verified administrator read access |

## Parties and inventory

The account holder can reserve for one to six travelers, subject to available units in one departure and class. The current hold endpoint reports the limit. Each traveler occupies one distinct position, including in private cabins. The catalog has no shared occupancy configuration. A single traveler can still submit just `position`. For a group, `positions` must start with the primary position. The returned traveler list orders the remaining positions numerically. Supply only the additional names in that order at confirmation.

The server checks the reviewed currency and total in minor units against the current class price multiplied by party size. Each position records its individual price and events. The party leader supplies the public reference. Older single rows retain their reference and fall back to the account name. Each account can hold one party at a time and have one active confirmed party per departure.

Cancellation records a timestamp and a CANCELLED event for each traveler. The confirmed snapshots retain their original status in storage. Availability excludes cancelled rows from occupancy and the API presents them as CANCELLED. Expired holds become available immediately and the next reservation write records expiry. The ticket is for simulation only. No payments, refunds, boarding credentials or rescheduling are provided.

## Activation

After explicit approval for the main database, verify the target, create a fresh private backup and check migration status. Review any unexpected pending migrations before proceeding. The reservation migrations are `20261212140000_reservations` followed by `20261212180000_reservation_parties`. From `apps/api`, apply pending migrations, generate the client, and seed cabin configurations if missing using the approved database connection.

```powershell
pnpm.cmd exec prisma migrate deploy --config prisma7.config.ts
pnpm.cmd exec prisma generate --config prisma7.config.ts
node prisma/seed-cabins.mjs
```

Enable `ORVIA_RESERVATIONS_ENABLED=true` for the API and `VITE_RESERVATIONS_ENABLED=true` when building or starting the web app. `ORVIA_HOLD_SECONDS` defaults to 600. Restart the API with the existing approved mail profile and use isolated mail for automated checks. Verify existing records, five cabin configurations, the five published destinations and the reservation smoke workflow before requesting visual approval.

## My Journeys and Cancellation

My Journeys groups confirmed reservations by the API clock and scheduled departure and arrival. It keeps unavailable departures separate. The Cancellation history link opens cancelled records ordered by cancellation time. The Cancel reservation view checks the server-provided eligibility flag, and the server rechecks ownership and departure time at confirmation. Active holds have a separate release action.

After a successful cancellation the workspace opens history and reloads authorized records. History shows the original departure, passenger assignments, booking reference and recorded cancellation time when available. The traveler selector controls the individual preview, print and A4 download. The combined download includes everyone. Cancelled digital passes have a watermark and distinct status badge. Both itinerary status cells emphasize cancellation. No separate cancellation identifier or financial adjustment is generated.

## Digital pass and travel itinerary

My Journeys displays a platinum digital pass with a three-dot route connector and deep violet passenger stub. The download and print actions use a separate white A4 portrait itinerary. The browser loads the exporter on demand, using only the authorized reservation detail and its ordered travelers. Individual actions pass one selected traveler. The combined action passes all travelers in order, one per page. There is no new endpoint, migration, external rendering service or persistent server copy.

The renderer in `ticket-pdf.ts` computes row heights from font measurements and wraps long names and unbroken labels. It draws vector rules, light gray headings and searchable text through pdf-lib with subsetted DejaVu Sans via @pdf-lib/fontkit. Browser printing uses the same coordinates and font files in a temporary print-only element. Text is inserted as text nodes. The browser removes the print element after printing and revokes download object URLs after one minute.

The document identifies the traveler, public reference, actual mission, spacecraft, reservation state, class and seat, berth or private cabin. The current catalog departs from Earth and each reservation has one departure. Arrival, weekday and elapsed time come from the UTC schedule. No synthetic return, terminal, second booking number or boarding credential is added. Cancelled documents retain the original itinerary and show CANCELLED in both tables. Every page includes its sequence number and the simulation disclaimer.

### Operational limits

Keep exports on trusted devices. Downloaded copies remain with their recipients and cannot reflect later cancellations. Reopen My Journeys for the current status. Embedded fonts cover common Latin, Greek and Cyrillic names. Other scripts, complex shaping, fully tagged PDF accessibility and physical printers need separate validation. The layout rejects content that exceeds the supported page area. Before public release, review font and media licenses, test target mobile devices and printers, and assess the lazy PDF bundle size. Keep PDF evidence and private references outside Git.

### Phase 6 closure verification · 12 December 2026

The isolated API runs passed 179 unit and 13 integration tests. Nine separately run browser scenarios passed, including 19 automated accessibility scans. Tests covered ownership, aggregate pricing, contention, expiry, idempotent confirmation, cancellation, inventory release and desktop, tablet and mobile booking. Type checks, lint, production builds and Prisma validation passed. The PostgreSQL client warned about concurrent calls on a single client and Vite warned about the size of the on-demand PDF module.

The local evidence folder `backups/phase6-final-closure/` contains 18 documents and 30 page renders. PDFium verified A4 dimensions, searchable text, weekdays, margins, status and disclaimer. API-backed pages matched isolated passenger names, references, accommodation and UTC timestamps. The two- and six-person export tests used synthetic fixtures including leap day and multilingual names. The three-person tests used isolated confirmed bookings. Europa remained blocked and was previewed only through a cancelled browser fixture.

The export change required no database migration. A stale Vite dependency cache and depleted disposable cabin inventory affected early test runs. Reloading Vite and using a fresh copy of an isolated rehearsal database resolved these issues without changing application limits.
