# ORVIA frontend

From the workspace root, run `pnpm.cmd --filter web dev` and open the URL printed by Vite. The public landing page is at `/`. The Phase 1.4 component preview is available at `/design-system` in development. Production static hosting needs history fallback to `index.html` for account and information routes.

- `src/pages/landing-page.tsx` loads the landing sections.
- `src/components/landing` contains the presentation and its informational content.
- `src/components/public` provides navigation, the footer and one persistent background.
- `src/components/ui` and `src/index.css` provide the shared UI primitives and semantic tokens.

Account routes display availability information. Booking and protected services are future authenticated simulation workflows.

## Violet Universe

The landing page uses a cinematic 2D background with subtle CSS star motion. Passengers can pause the background, and motion also pauses when requested by system preferences or when the tab is hidden. The passenger Explorer and Fleet use 2D imagery, a shared search and selection layout, and progressive disclosure for reference material.

## DevTools

The normal development server keeps the Vite DevTools dock off the page. Developers can opt in with `pnpm.cmd --filter web dev --mode inspect`. Use the dock’s trusted connection workflow if Vite prompts for authorization. HMR and backend security configuration are independent of this setting.

## Performance budgets

- Initial JavaScript ≤ 150 KiB gzip and initial CSS ≤ 20 KiB gzip.
- Keep the background and catalog independent of graphics hardware.
- Lazy-load approved media below the fold with intrinsic dimensions. Target ≤ 250 KiB per responsive card image and ≤ 450 KiB for a static hero fallback.
- Target p75 LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 once field data is available. Local measurements are recorded separately from field results.

See [the asset approval register](./ASSET_MANIFEST.md).
