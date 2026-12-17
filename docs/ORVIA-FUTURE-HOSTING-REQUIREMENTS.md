# Future ORVIA hosting requirements

Recorded during Phase 6 on 12 December 2026 from the owner's description. These are planning notes only. They do not authorize deployment, provider access or changes to the local application.

| Item | Owner-reported preparation |
| --- | --- |
| Hosting budget | Zero. Obtain a new decision before enabling anything that could incur charges. |
| Source | Private GitHub repository `SKavinkumar22/ORVIA` |
| Production database | Neon project `ORVIA-PRODUCTION`, database `orvia_db`, branch `production`, Ohio region |
| Web service | Render Node web service configuration opened, Ohio region and Free instance selected. Deployment has not been initiated. |
| Transactional mail | Brevo production API key generated. Keep the value outside the repository and review artifacts. |

Before a separately authorized deployment, confirm current free-tier limits, matching regions and secure secret storage. Distinguish the Neon target from the identically named local database by checking the host and branch. Production migrations, mail delivery and release each require explicit authorization.
