# ORVIA Space Store

## Review state · 14 December 2026

Phase 8 was activated locally after a fresh backup and isolated PostgreSQL restore. All 31 existing application tables and 38 foreign keys were preserved. The commerce migration added 14 foreign keys. The seed ran twice without changing the second snapshot. The primary catalogue has 15 products, 33 variants and 42 mission links. Local verification evidence stays outside Git under backups/phase8-verification/viewport.

## Passenger experience

Open Space commerce in the passenger workspace at /dashboard?panel=commerce. The showroom, Wishlist, Cart and My Orders share the existing authentication and navigation. The shop, product and order query parameters retain the selected view through refresh and browser history. A checkout refresh returns to the cart for a new review. Each product page includes a variant picker, current stock, quantity, optional mission themes and related items.

The small authenticated catalogue is fetched together with the passenger's saved flags and current cart. Search, category, availability, price bands, featured products, essentials, recommendations and sorting are local. Six cards appear per page. Order history is paged on the server. Recommendations use only upcoming confirmed, uncancelled reservations on scheduled simulations. Europa has no mappings. Purchases do not affect readiness, booking or boarding.

All prices below are fictional USD amounts. Product slugs are stable identifiers and each variant has its own SKU. The seed creates 33 variants and 42 mission links.

| Category | Products and demonstration prices |
| --- | --- |
| Apparel | Passenger flight suit $349, aerospace gloves $42, flight footwear $128, premium mission jacket $195 |
| Travel equipment | Space helmet $239, travel backpack $89, compact sleeping bag $110, hydration pouch $24 |
| Personal care | Travel medical kit $55, personal hygiene kit $32 |
| Nutrition | Freeze-dried space meal $18.50, space snacks $9.50 |
| Accessories | Space-inspired wristwatch $179 |
| Collectibles | Spacecraft scale model $79, mission commemorative coin $35 |

The showroom, suit, helmet and medical kit use seven approved local WebPs. The three products each have two concept views. Hydration pouch, personal hygiene kit and freeze-dried space meal have one illustrative kit view each pending visual approval. These views preserve the original featured selection. The seed fills only empty image lists for these three products. Nine other products retain category icons labelled Artwork pending. The model and XL suit demonstrate zero stock. No item claims safety, medical or flight certification.

The latest isolated review uses 127.0.0.1 on ports 5176 and 5003 with Mailpit. Local instructions and evidence live under backups/phase8-verification in workflow.md, mapping.md and final/review.html. Keep credentials and private verification files outside version control.

## Architecture and API

The Nest CommerceModule imports AuthModule and PrismaModule. Product stores a category enum, ordered artwork keys and integer unit price. ProductMission links existing missions. Variant stores stock counts, with append-only application movement records. SavedProduct and CartLine join the authenticated User to the product or SKU. StoreOrder owns immutable OrderLine snapshots and StoreEvent entries. A pending line is its hold, avoiding a second quantity source.

All routes use /api/commerce. Use bearer authentication and a permitted Origin for POST. Verified active CUSTOMER accounts can access only their own resources. User IDs come from the session. ADMIN and INVENTORY_MANAGER have the two inventory operations. The controller applies the existing JWT, role, throttling and write-origin guards. DTO validation rejects unexpected fields on commerce data inputs. Reads are no-store. Successful GET returns 200 and POST returns 201. Errors use the Nest statusCode and message structure. Expect 400 invalid input, 401 authentication, 403 origin or role, 404 missing or inaccessible record, 409 conflict and 429 rate limit.

| Method and relative path | Request and response |
| --- | --- |
| GET / | Account display name, products including variants, available quantities and optional themes, wishlist flags, cart lines, price changes, totals, currency and cartHash |
| POST /wishlist | slug and boolean saved. Returns saved. A compound key prevents duplicates |
| POST /cart | sku, absolute integer quantity 0–10 and optional boolean move. Zero removes. A positive move also removes the product from saved items atomically. Returns authoritative cart |
| POST /checkout | requestId UUID v4, cartHash, preference SPACEPORT or SIMULATED_DELIVERY. Returns order and line snapshots |
| GET /orders?page=1 | Positive page number. Returns items newest first and count, six per page |
| GET /orders/:id | Owned order by reference UUID, timestamps, state, preference, currency, totalMinor and lines |
| POST /orders/:id/cancel | Empty body. Returns the current owned order including terminal state on a retry |
| GET /inventory | Staff only. Variants with onHand and reserved counts |
| POST /inventory | Staff only. sku, requestId UUID v4 and nonzero integer delta within ±10,000. Returns the movement |

## Checkout and stock rules

1. Review the cart. The server prices in integer USD cents, with ten units per SKU and at most 100 lines at checkout. The unit price limit is 1,000,000 cents. The maximum possible total fits a signed 32-bit integer. The display uses the shared money utility. No simulated fees are added.
2. Confirm the account display name. No address or additional contact record is collected.
3. Choose simulated spaceport collection or delivery.
4. Review the summary. The cart digest covers the sorted SKU, quantity, current price, name and label. It is a stale-review check only. The server re-reads the cart and prices, checks active products and stock, and rejects changed quotes before writing.
5. Confirmation creates PENDING_PAYMENT, records a 15-minute database-clock deadline, snapshots names, labels, prices and amounts, increments reserved stock, logs each HOLD and clears the cart in one transaction. Resubmitting the same user and request ID returns the original order. A changed digest or fulfilment preference with that ID conflicts.

Available stock equals onHand minus reserved. OPENING and ADJUST affect onHand. The same staff member and request ID cannot apply a second adjustment. A shared PostgreSQL transaction advisory lock serializes commerce operations across API instances. Every store operation first expires due orders with a set-based SQL operation, writes events and negative RELEASE entries and reduces reserved quantities. Cancelling an owned pending order also checks the clock. A conditional transition and unique movement key enforce one release per order and SKU. The migration rejects edits or deletion of snapshots and disallows order mutations other than a pending-to-cancelled or pending-to-expired update. No worker is required. An idle store materializes expiry on its next successful transaction.

The store-wide lock deliberately favours consistency for this small installation. The catalogue and reads are also serialized. Test contention and consider per-SKU locking and indexed catalogue queries before high-volume public use. Order times in the UI are UTC. Browser refresh timers are advisory only.

## Phase 9 boundary

There is no payment route, charge, payment credential, payment record or shipment confirmation. PAYMENT_CONFIRMED is reserved and the Phase 8 database trigger prevents that transition. A later reviewed migration must explicitly extend the transition guard and movement types. A future simulated payment must lock and re-read the owned pending order, verify database time is strictly before expiry, match the authoritative totalMinor and currency, validate the held quantities, enforce unique payment idempotency and atomically convert the hold, record the outcome and append an event. Reject expired, cancelled and duplicate outcomes. No payment code is started here.

## Database and startup

Use only the authorized local PostgreSQL target. The additive [migration](../apps/api/prisma/migrations/20261213100000_commerce/migration.sql) creates nine tables and four enums, two trigger functions and two triggers. It has no data rewrite of existing tables. The separate [seed](../apps/api/prisma/seed-commerce.mjs) requires the four simulation missions, inserts missing rows in one transaction and never restocks existing variants. No previous migration changed.

Before primary activation verify database identity, current migration status and a fresh private backup. Restore the archive in isolation and compare all public tables using UTC, counts and sorted JSONB fingerprints with identical C collation. If the baseline has changed, refresh the evidence. After explicit authorization, check that only 20261213100000_commerce is pending, run Prisma migrate deploy from apps/api against that local target and run node prisma/seed-commerce.mjs. Compare all original data and prior Prisma rows separately from the new history entry. Stop on unexpected differences. Do not reset or use an automatic rollback.

For normal local operation use the existing development API profile in scripts/start-api-mail.ps1 with Mode mailpit and UseBuild after pnpm run build in apps/api. Use pnpm run dev from apps/web with VITE_API_URL aligned to the API and existing reservation flags enabled. Preserve the secure provider profile. The ordinary frontend and API use localhost ports 5173 and 5001. The isolated validation pair uses 5175 and 5002. Use only synthetic accounts in the latter. The ignored local verification harness loopback.mjs uses a loopback-only in-memory mail sink and the production build in apps/web/dist/regression. It is not a production service.

## Repeatable verification

Run pnpm run lint and pnpm run build in each app, pnpm test in apps/api and Prisma validate with the isolated environment. The commerce e2e suite insists on orvia8_store on 127.0.0.1 port 55437 in ORVIA_COMMERCE_TEST_DB. Use a seeded test copy only. Build the web app to dist/commerce-fixture with VITE_API_URL pointing to localhost port 5003 and VITE_RESERVATIONS_ENABLED=true. Set ORVIA_COMMERCE_BROWSER=1 to include the 5176 Chromium preview. Run pnpm run test:e2e test/commerce.e2e-spec.ts from apps/api. Use separate test windows for high-frequency sign-in and refresh flows. No limits are disabled.

The isolated run passed seven commerce API tests plus the six-size browser workflow. All 66 full-page axe scans had zero violations and all measured widths fit. The product button uses its visible content as its name. The dashboard wrapper preserves native header and aside landmarks. The navigation and filters support keyboard use. Automated Chromium checks do not establish complete WCAG compliance or cross-browser support.

The verification report records the other regression suites, backup comparison, release decisions and known risks. Local timing data is indicative only. The existing PDF chunk-size warning and pg client deprecation warning remain. No credentials, archives, private fixtures or screenshot data belong in Git.

## Phase 8 acceptance and deployment backlog

On 14 December 2026 the owner approved 89/100 for this interim milestone. Public deployment still requires at least 95/100 overall and a fresh assessment against the original category floors. Functional, security, financial integrity, accessibility and data protection gates remain in force.

| Area | Score | Remaining work before final reassessment |
|---|---:|---|
| Visual identity | 14/15 | Replace repeated placeholder treatments on later catalogue pages. |
| Typography | 9/10 | Improve compact mobile stage labels and reduce metadata density. |
| Navigation | 9/10 | Restore filter and list context across full reloads. |
| Discovery | 9/10 | Reduce expanded mobile filter height and improve tablet layout. |
| Product presentation | 7/10 | Obtain approved artwork for nine remaining subjects and alternate detail views. Preserve existing artwork and product identities. |
| Wishlist and cart | 9/10 | Provide immediate undo for removal with fresh stock validation. |
| Checkout and orders | 14/15 | Make references easier to scan and add relative hold deadlines alongside exact dates. |
| Responsive | 7.5/8 | Improve long single-column browsing and stage visibility above sticky checkout at 240 CSS pixels. Retest on physical phones. |
| Accessibility | 6.5/7 | Validate screen reader announcements, focus and reading order with assistive technology. Repeat keyboard, zoom and Axe checks. |
| Performance | 4/5 | Reduce redundant catalogue refreshes while retaining authoritative updates. Measure constrained network performance. |

The optional integration wrapper runs tests/commerce-browser.mjs when ORVIA_COMMERCE_BROWSER is enabled. The December review exercised the Chromium journey separately on a loopback preview. Evidence includes 72 journey scans, 36 product and cart zoom views and 48 dashboard checks. Keep the manual checks alongside automated coverage.
