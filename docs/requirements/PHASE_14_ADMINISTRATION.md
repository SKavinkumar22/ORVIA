# ORVIA Phase 14 - Administration and Analytics

## Starting checkpoint

0cac558 - Phases 11-13 formally closed locally.

## Initial backend foundation

The administration foundation reuses existing authentication,
active-session validation and role authorization guards.

All eight initial endpoints are read-only at the business layer.
No database schema change is introduced.

| Route under /api/admin | Permitted roles |
|---|---|
| overview | ADMIN |
| passengers | ADMIN, SUPPORT_AGENT |
| finance | ADMIN, FINANCE_MANAGER |
| operations | ADMIN, MISSION_MANAGER |
| commerce | ADMIN, INVENTORY_MANAGER |
| training | ADMIN, TRAINER |
| communications | ADMIN |
| audit | ADMIN |

All other roles are denied for these endpoints.

## Analytics definitions

- Passenger counts represent CUSTOMER accounts.
- Confirmed seats represent confirmed reservation rows,
  not necessarily unique passenger accounts or booking parties.
- Cancelled seats represent cancelled reservation rows.
- Rescheduling counts represent replacement records.
- Gross collections represent successful immutable payment
  attempts during the selected period.
- Completed refunds represent successful refund records
  during the selected period.
- Net collections are gross collections minus completed refunds.
- Monetary amounts remain integer minor-unit strings,
  separated by currency.
- Transferred reservation credits are not new collections.
- Financial success-outcome literals must be reconciled with
  the existing billing implementation before acceptance.
- Low-on-hand inventory uses an initial threshold of five.
  This is not a complete available-stock warning system.
- Operational lists are limited to the first 100 matching records.
- Pagination limits are 100 rows per request.
- Calendar date boundaries are UTC.

## Privacy

Explicit response fields are selected.
Password hashes, authentication tokens, audit metadata,
medical assessment details and communication payloads are
not exposed by the initial administration endpoints.

## Remaining implementation

- Full permission-matrix integration tests.
- Financial analytics reconciliation.
- Passenger detail and controlled status changes.
- Reservation and mission administration workflows.
- Outstanding-instalment analytics and trend reports.
- Commerce and inventory management.
- Training and departure management.
- Medical-officer workspace.
- Announcement composition and delivery monitoring.
- Unified operational audit reporting and safe CSV exports.
- Responsive administration frontend.
- Isolated database-backed verification.

Phase 14 remains in development.
No primary migration or deployment is authorized.


## Phase 14-A.02 - Administration registers

Added ten protected read-only routes under
/api/admin/registers.

| Route | Roles |
|---|---|
| reservations | ADMIN, MISSION_MANAGER, SUPPORT_AGENT |
| missions | ADMIN, MISSION_MANAGER |
| payments | ADMIN, FINANCE_MANAGER |
| refunds | ADMIN, FINANCE_MANAGER |
| products | ADMIN, INVENTORY_MANAGER |
| inventory | ADMIN, INVENTORY_MANAGER |
| orders | ADMIN, INVENTORY_MANAGER |
| readiness | ADMIN, MEDICAL_OFFICER |
| outbox | ADMIN |
| payments/export | ADMIN, FINANCE_MANAGER |

Payment success literal SUCCEEDED was confirmed against
the existing billing and refund services.

Register pagination is bounded to 100 records per request.
Financial exports are limited to 5000 records and a maximum
366-day calendar range. CSV cells are escaped and formula
prefixes are neutralized.

Inventory availability equals onHand minus reserved.
The register marks available stock at or below five units.

The readiness register is explicitly simulated and excludes
clinical information.

Payment snapshots, credential hashes, notification payloads
and outbox errors are deliberately excluded from responses.

Runtime endpoint authorization, database result accuracy,
export response behaviour and financial reconciliation remain
subject to isolated integration verification.

No schema change or primary database migration is introduced.


## Phase 14-A.03 - Passenger administration

New routes:

- GET /api/admin/passengers/:id
  ADMIN and SUPPORT_AGENT.
- PATCH /api/admin/passengers/:id/status
  ADMIN only.
- POST /api/admin/passengers/:id/revoke-sessions
  ADMIN only.

Management actions are limited to CUSTOMER accounts.

Account suspension and reactivation use conditional
status updates, session revocation and existing
AuthAuditLog records in a single transaction.

Email verification cannot be bypassed through
reactivation. Pending verification and deactivated
accounts remain outside this administrative workflow.

No staff role changes or permanent account deletions
are introduced.

Passenger detail responses contain bounded recent
reservation and order histories.

Existing mission, destination, inventory, fulfilment,
training, medical and notification controllers are
retained for frontend integration.

CSV values are restricted to supported primitive types.

The new account mutation methods require isolated
database integration and authentication-concurrency
verification before primary activation.

Administrative audit metadata is recorded but is not
yet exposed through a dedicated staff activity report.


## Phase 14-B - Administration workspace

The staff dashboard is connected to the existing
authenticated dashboard entry. Customer routing remains
unchanged.

The administration interface provides 18 role-filtered
navigation panels and consumes the protected administration
API endpoints.

Interactive management forms reuse existing APIs for:

- Inventory adjustment.
- Simulated order fulfilment.
- Simulated medical assessment.
- Single-passenger announcements.

Account suspension, reactivation and session revocation
use the new administration management endpoints.

The interface requires explicit confirmation before
management mutations. Inventory and announcement request
identifiers are preserved during unchanged form retries.

Browser behaviour, authorization and mutation integrity
remain subject to isolated integration testing.

No new database migration is introduced.

## Phase 14 final acceptance and closure

Acceptance date: December 17, 2026.

### Verified evidence

- Previous backend unit tests: 349/349.
- Previous administration integration tests: 184/184.
- Previous live passenger browser checks: 58/58.
- Total previous Vitest tests: 534/534.
- Final financial acceptance: 8/8 gates.
- Financial ledger: 185 successful payments and 99 refunds.
- Outstanding arithmetic: 118 plans and 64 dues.
- Administration visual review: accepted by the project owner.
- Navigation corrections: automatic scroll-to-top and
  single-column sidebar accepted by the project owner.
- Financial source aggregation normalized to exact BigInt
  arithmetic and reconciled against the isolated ledger.
- Final navigation build and lint checks passed.
- Final financial backend build and lint checks passed.
- No Phase 14 database schema changes or migrations.

### Security and release boundaries

- Review administrator deactivated in the isolated database.
- Review administrator sessions revoked.
- Temporary review harness removed from the working tree.
- No primary database writes performed by this closure.
- No external emails requested.
- No production deployment performed by this closure.
- All financial and medical workflows remain simulations.

### Verification limitations

- Full automated regression results predate the final targeted
  navigation and financial aggregation corrections.
- Dedicated automated administration accessibility testing
  was not completed.
- Financial acceptance reconciled cash ledger totals and
  existing outstanding plan arithmetic; it was not an
  exhaustive independent eligibility audit.
- Production smoke testing remains a Phase 15 release gate.

Phase 15 production configuration and deployment remain separate
from this local implementation checkpoint.
