# ORVIA frontend

From the workspace root, run `pnpm.cmd --filter web dev` and open the URL printed by Vite. The public landing page is at `/`. The Phase 1.4 component preview is available at `/design-system` in development. Production static hosting needs history fallback to `index.html` for account and information routes.

- `src/pages/landing-page.tsx` loads the landing sections.
- `src/components/landing` contains the presentation and its informational content.
- `src/components/public` provides navigation, the footer and one persistent background.
- `src/components/ui` and `src/index.css` provide the shared UI primitives and semantic tokens.

Account routes display availability information. Booking and protected services are future authenticated simulation workflows.

## Violet Universe

The installed implementation is a CSS fallback with an abstract foreground planet, subtle stars, and no network-loaded visual assets. The landing page exposes pause and resume when motion is enabled. Reduced motion uses a static view and background animation pauses when the tab becomes hidden.

To activate the approved scene, supply the static background, Earth colour, cloud and night-light textures from the asset register. Build a single lazy Three.js / React Three Fiber renderer, with Drei only if the implementation needs it, and pass it to SpaceBackground. The scene receives a paused flag and a maximum device pixel ratio of 1.5. Use demand-based rendering when paused, check for a usable WebGL context in the renderer, and keep Earth, lighting and stars in one canvas. Position the camera responsively. The scene slot retains the CSS background during loading, render failure and context loss. Match the dark overlay to foreground contrast in browser tests before activating the scene.

## DevTools

The normal development server keeps the Vite DevTools dock off the page. Developers can opt in with `pnpm.cmd --filter web dev --mode inspect`. Use the dock’s trusted connection workflow if Vite prompts for authorization. HMR and backend security configuration are independent of this setting.

## Performance budgets

- Initial JavaScript ≤ 150 KiB gzip and initial CSS ≤ 20 KiB gzip.
- No network visual assets or WebGL download on the initial CSS fallback.
- Lazy-load approved media below the fold with intrinsic dimensions. Target ≤ 250 KiB per responsive card image and ≤ 450 KiB for a static hero fallback.
- Keep optional 3D JavaScript and texture tiers off the initial route and target a combined ≤ 2.5 MiB for the first desktop scene tier.
- Target p75 LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 once field data is available. Local measurements are recorded separately from field results.

See [the asset approval register](./ASSET_MANIFEST.md).
