# Civic stabilization — external audit follow-up

This revision follows the Windows audit of the preceding Civic Interface ZIP (Node `v24.22.3`). No change has been made to the 2026.2 rule pack, thresholds or Civic stylesheet.

| Audit item | Disposition in this revision |
|---|---|
| P0-1 derive tests | Updated cent-rounded amount and explicit disability/classification fixtures; added missing-confirmation test (`6/6` passing in Vitest). |
| P0-2 TypeScript 7 | All 68 original assertions migrated to Vitest (`68/68` passing); legacy compiler hook removed. Preview rebuild calls Vite in explicit manual mode (`npm run build:preview`). |
| P1-1 date | Temporary empty/invalid date blocks conclusions without destroying values. Valid changed date invalidates date-dependent reviews/current-year income; only a different year invalidates prior-year amounts. Verified via `test-date-edit.py` and live HTTPS checks. |
| P1-2 intake | P-01 v1.2.0 only returns the six editable non-financial facts; no hidden savings/debt suggestions. Legacy hidden entries discarded on restore and removed from the demo. |
| P1-3 build | Disabled production sourcemaps (`0` `.map` files in `dist/`) and excluded map files from Hosting. Firebase initialization and AI backend loaded dynamically only with full config; Firestore imported only when needed. |
| P1-4 deployment | Firebase project `rightful-benefits` (Spark) configured with AI Logic (`Gemini Developer API`), App Check (`reCAPTCHA Enterprise`, enforced), Firestore (`eur3`), Remote Config, and Hosting deployed at `https://rightful-benefits.web.app/`. Root `firebase.json` consolidated for Firebase CLI 15.37.0. |
| P2-1 portability | Chromium path optional in all browser scripts; verified on Windows without `--chromium`. |
| P2-2 secret scanner | Cross-platform Node scanner (`tools/check-secrets.cjs`), index mode (`--git`) for CI, filesystem mode for unpacked ZIPs. Heuristic only. |
| P2-3 dependencies | Four high advisories confirmed via `npm audit --json` (`firebase@13.4.0` -> `@firebase/firestore@4.20.0` -> `@grpc/grpc-js@1.9.16`: `GHSA-m9gg-hp2v-232j` and `GHSA-f596-whhp-79r4`). Zero literal `grpc-js`/`getAuthContext` matches in `web/dist/assets/*.js`. Accepted as scoped browser-only risk in `SECURITY.md`. |
| P2-4 title | Corrected to `Rightful 3.1`. |
| P2-5 dead features | Remote Config explicitly documents disabled news; legacy P-04/P-07 kept intentionally for historical tests and catalog, not enabled in the UI. |
| P3-1 packaging | Removed bytecode and legacy preview-base assets; expanded `.gitignore` to exclude generated caches and private evidence artifacts. |
| P3-2 Firebase | Removed redundant site-key branch. |

## Observed in the Windows / Node 24.22.3 verification environment (29 November 2026)

- `npm ci` (204 packages), `npm run typecheck`, `npm test` (111/111), `npm run test:regression` (68/68), `npm run build` (0 sourcemaps), `npm run build:preview`, `node --test tools/check-secrets.test.cjs` (1/1), `python tools/test-audit-har.py` (5/5), and `tools/check-secrets.cjs` (0 findings) all passed.
- Playwright preview/E2E suites (`test-preview.py`, `test-date-edit.py`, `test-ui-polish.py`, `test-civic-ui.py`, `test-secure-preview.py`) passed on Windows without `--chromium`.
- Live HTTPS (`https://rightful-benefits.web.app/`, Chrome `158.0.8127.37`): exact SHA-256 match on `index.html` and all 7 JS/CSS assets; `P-01` (`ON_DEVICE`, `ok`, v1.2.0), `P-02` (`ON_DEVICE`, `ok`, v1.1.0), and `P-05` (`ONLY_IN_CLOUD` -> `IN_CLOUD`, `ok`, v1.0.0 with production reCAPTCHA Enterprise) verified in a single session ledger alongside María, Compare income routes, date regression, two-tab encrypted save/restore/wipe, manual fallback, Law editor, and 390px mobile layout.
- Remaining open checks: production HAR capture and independent legal/external-user review.
