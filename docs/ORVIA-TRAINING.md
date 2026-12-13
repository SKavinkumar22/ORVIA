# Passenger training and simulated readiness

## Passenger workflow

With the existing reservation features enabled, open Training or choose Training readiness on an upcoming journey. Choose the journey and traveller. Overview shows mandatory completion and the next two sessions. Explore Programmes shows the mission catalogue, prerequisite and duration. Schedule Training offers fictional sessions in UTC, followed by a review step. My Training supports cancellation and replacement before the start. Training History lists registration events. Medical Readiness shows only a demonstration status. Cancelled journeys retain their history.

The passenger who owns a party manages each of its one to six travellers. Each reservation row identifies one traveller on one departure. No additional passenger identity or health profile is created. No clinical fields, documents, diagnosis, measurements, medical certification or flight clearance are supported.

## Storage and consistency

The NestJS TrainingModule uses Prisma and PostgreSQL. See [the transactional migration](../apps/api/prisma/migrations/20261213090000_training/migration.sql). Programme prerequisites reference other programmes. TrainingRequirement joins each mission to the compatible programmes and marks mandatory items. Earth Orbit requires three, Moon five, Mars six and Saturn seven. Europa has no training plan and remains concept-only. Mission seeding fills absent mappings after a fresh installation. The dashboard divides completed mandatory programmes by all mandatory programmes and rounds to the nearest percent. Optional completion and medical status do not affect that percentage.

TrainingSession links a programme, centre and fictional instructor. Enrolment links a reservation and session. ProgressEvent records each change with actor and time. DemoAssessment has at most one current state per reservation and a separate AssessmentEvent trail. The initial state is implicit.

Writes lock the reservation row. Registration also locks the target session before counting occupied seats. This serializes competition for the final seat and same-traveller changes. Replacements cancel the old registration and create a new one in one transaction. Conflicts roll both operations back. A reservation cancellation trigger releases future scheduled seats and records events for each affected row in the existing cancellation transaction. Prior attendance remains in history.

## HTTP contract

All paths below use /api/training. Supply a bearer token for an active verified account and a permitted Origin for writes. The controller applies the existing JWT, role, origin and throttling guards and rejects unexpected body fields. IDs are version 4 UUIDs. The path parameter id is the individual reservation row. Reads return 200. Writes return 201. Nest errors carry statusCode and message. Typical failures are 400 invalid input, 401 unavailable session, 403 role or origin, 404 unavailable traveller or registration, 409 eligibility or schedule conflict and 429 rate limit.

| Method and path | Role | Input and output |
| --- | --- | --- |
| GET / | CUSTOMER | Owned parties with reference, mission, cancelled and travellers containing id and name |
| GET /:id | CUSTOMER | eligible, programmes, done, total, percent, medical and bookings with session, editable flag, state and event times |
| GET /:id/sessions?code=orientation | CUSTOMER | Up to 50 upcoming compatible sessions before departure, including starts, ends, instructor, centre, capacity, remaining and AVAILABLE or FULL |
| POST /:id/register | CUSTOMER | sessionId and fresh requestId. Optional replace holds the old booking ID for the same programme. Returns bookingId. Retry the same request ID for the same traveller and session |
| POST /:id/cancel | CUSTOMER | bookingId. Returns state CANCELLED |
| POST /:id/attendance | TRAINER or ADMIN | bookingId and state. Returns state |
| POST /:id/assessment | MEDICAL_OFFICER or ADMIN | state only. Returns state |

Attendance moves from SCHEDULED to IN_PROGRESS during the session and then COMPLETED at or after its end. A scheduled absence can be marked MISSED after the end. Customers can cancel only future scheduled registrations. Staff updates require an eligible journey. Repeating a current state does not append an event.

The demonstration review moves from NOT_STARTED to PENDING_REVIEW, then DEMO_ASSESSMENT_COMPLETED or DEMO_FOLLOW_UP_REQUIRED. Follow-up can return to pending. Staff operations are API-only and require the relevant IDs. No automatic attendance or assessment is inferred.

## Verification on 13 December 2026

Evidence is local in backups/phase7-verification/. After authorization, Prisma applied only 20261213090000_training to the local orvia_db on port 5432. The preflight backup matched its saved SHA-256 and decoded completely. All 23 baseline fingerprints matched before activation. After activation all 22 application tables and the original ten migration records matched their prior fingerprints. The only metadata change was the new migration record. Its checksum matched the reviewed SQL. Prisma reported the database up to date.

The migration ledger ensures the transactional programme and session inserts run once. Requirement seeding ignores existing mappings. The live catalogue contains nine programmes, 35 mappings, two centres, two instructors and 252 future sessions with 3,024 seats. All durations matched. No concept missions have requirements. No enrolments or assessments were inserted into the primary database. The API health check reported a connected database, anonymous training access returned HTTP 401 and the local frontend returned HTTP 200. Development services use the loopback Mailpit profile.

After activation all nine isolated reservation tests and all three training tests passed, including the browser workflow. All 21 scoped axe scans returned zero violations. Screenshots and results are in the verification directory. The isolated PostgreSQL service was stopped after testing. The isolated cluster used loopback port 55437. A clean Prisma deployment followed by destination, mission and cabin seeds produced 35 mappings and an empty schema diff. The populated rehearsal preserved 22 table fingerprints, including 24 fixture reservations and 50 inventory rows. All nine reservation tests passed before and after migration.

The training suite covers single and six-person reservations, concurrent capacity, duplicate and overlap rejection, prerequisites, replacement, cancellation history, ownership, staff boundaries, attendance, assessment transitions and progress. Its optional browser case uses a temporary fixture password and a local production web build configured for localhost port 5002. Run the API e2e configuration with ORVIA_TRAINING_TEST_DB pointing only to orvia_browser_qa at 127.0.0.1 port 55437. ORVIA_TRAINING_BROWSER=1 enables Chromium and the preview on localhost port 5175. The browser checks the training region with axe and captures seven views at each of 1440, 768 and 390 pixels.

All 12 source PNG hashes are distinct. The simulator and harness have alternate v2 artwork. Eight concept illustrations use WebP derivatives totalling 498,778 bytes. The clinical photograph and both simulator alternatives are omitted. The fixture calendar provides 28 days of sessions starting the day after migration. Additional dates require new session rows. Browser checks cover Chromium and automated accessibility checks only. The existing PDF bundle size warning and PostgreSQL driver deprecation warning remain.
