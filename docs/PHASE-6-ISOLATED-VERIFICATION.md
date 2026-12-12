# Phase 6 isolated verification · 12 December 2026

This historical rehearsal preceded main database activation. See ORVIA-RESERVATIONS.md for the final export architecture and verification. All database tests used PostgreSQL on loopback port 55437. The browser used a temporary loopback API, production web bundle, Chromium and an in-memory local SMTP inbox. The temporary web, API and inbox services were stopped after testing.

## Preservation

The previous rehearsal database had accumulated test fixtures. Selecting the original row counts in creation or event order reproduced all 22 original fingerprints, including eight reservation rows. To avoid relying on that reconstruction, a separate rehearsal cloned the isolated pre-party database orvia_browser_qa into orvia_party_recheck. Prisma applied only 20261212180000_reservation_parties. All 22 before and after fingerprints matched, including the eight reservations. The two snapshots are distinct isolated datasets.

The comparison uses counts and MD5 of sorted JSONB row projections in UTC, excluding Prisma migration metadata and the three new reservation fields. All three new fields were null for all eight existing rows. The resulting before.json and after.json share SHA-256 F8197A73F9CB419DCBD352E0A951511CB98894B3E8867774FCE7408F53B8E5DD. These checks establish preservation of the isolated data only.

## Results

| Check | Outcome |
| --- | --- |
| Prisma validation, API TypeScript, web TypeScript, web ESLint, API and web production builds | Passed |
| API Oxlint | Zero errors, five existing class spread warnings in mission-admin.service.ts |
| Vitest unit | 179/179 across 17 files with two workers after an initial health test timeout |
| HTTP integration | 13/13 including nine reservation scenarios and four app checks |
| Chromium | Five distinct scenarios passed across separate runs |
| Axe | Ten scans with zero reported violations in the tested states |

The integration suite clears all isolated throttler stores between cases. Production limits remain unchanged. Repeated dashboard loads from one IP triggered HTTP 429 during combined browser testing. The two single-traveler cases passed together. The conflict case timed out in that run and passed independently with a fresh local API. Both party cases passed together. The PostgreSQL driver emitted a concurrent query deprecation warning. The browser checks cover Chromium desktop and narrow viewports, without real devices, screen readers or a full accessibility certification.

## Booking and inventory

- Single confirmations, retry, ownership checks, invalid input, quote changes, expiry and competing release passed.
- Two groups competing for a shared seat produced one HTTP 201 and one 409. Only two claims existed. Aging both claims produced HTTP 410 and two expiry events. A six-person group then obtained all six positions. Two simultaneous confirmations returned the same public reference with six confirmation events and a USD 1,500,000 total. Seven positions were rejected.
- A two-person confirmation with one Elite Suite failed. Two separately allocated suites succeeded with assignments C4-01 and C4-02 at a fixture total of USD 1,000,000. This fixture uses a custom price. The catalog has no shared occupancy rule.
- Three Explorer travelers at USD 250,000 each confirmed at USD 750,000. Duplicate positions, insufficient inventory and a partial conflict failed without partial allocation. Cancellation recorded three events, restored three available units and allowed another account to hold all three. An additional cancellation request was idempotent.
- Browser tests covered Europa preview, gallery keyboard dismissal and focus return, guided booking, save and resume, keyboard selection, list view, assignments, history, cancellation, contention and expiry recovery. Ticket and accommodation overflow checks exercised 320, 390, 768, 1024, 1366 and 1920 pixel widths. Primary actions required zero extra scrolling in the measured cabin and accommodation views.

## Review material and activation

The local folder `backups/phase6-party-visual-approval/final/` contains 13 desktop and 13 mobile PNGs, paired migration manifests and test summaries. The combined regression log includes the failed attempt and conf.log records the successful focused run.

Review the implementation and isolated evidence before authorizing any main database work. Follow [the activation checklist](ORVIA-RESERVATIONS.md#activation) only after approval. Keep both reservation flags off until migration, client generation, cabin checks and preservation checks succeed. The global transaction lock serializes inventory writes. These contention tests establish correctness for the tested races and do not measure sustained throughput.
