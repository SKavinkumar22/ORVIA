# Phase 15 production release

- Phase 14 baseline: 37134189d34232e4c9b8bba6c8b6ed4a4ed89405.
- Neon: 19 migrations applied, 58 application tables verified.
- Reference catalogue: 10 destinations, 5 spacecraft, 5 classes, 10 missions,
  14 departures, 5 cabin configurations, 15 products, 33 variants.
- Production administrator provisioned with existing password hashing service.
- Brevo HTTPS provider accepted delivery of a one-message test; operator
  confirmed inbox receipt. Application email routes still require live acceptance.
- Production uses one same-origin web service for the web client and API.
  The API retains its existing routes and cookie settings.
- Sandbox transactions and fictional passenger services only; no real payment processing.
- Development SMTP and Mailpit preserved. Production notifications retain
  communication preferences, retry limits and lease-based delivery; provider
  acceptance is not proof of inbox receipt and an ambiguous retry may duplicate mail.
- Render configuration: free service, automatic deployments disabled.
- Provide database connection, JWT secret, Brevo key and sender privately
  in hosting configuration. Do not commit their values.
- Build generates Prisma client without connecting to a database. No automatic
  migration or seed operations at build or startup.
- Pending: local verification, scoped secret scan, commit, private repository
  push, deployment, public browser and API acceptance, and final traceability.
