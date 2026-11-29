# Rightful

**Private AI for public benefits.**

[Try the live demo](https://rightful-benefits.web.app/)

Rightful helps families and caseworkers understand Spain's Minimum Living Income (IMV, *Ingreso Mínimo Vital*) and Child Support Supplement (CAPI, *Complemento de Ayuda para la Infancia*), identify what their documents can support, and plan the next steps.

**The cloud reads the law. The device reads your life.**

Private household text and payslip images are processed through Firebase AI Logic with on-device-only inference on supported Chrome installations. Public statutory excerpts can be explained in the cloud. A deterministic rule engine, not generative AI, performs preliminary screening.

**For judges:** no account is required. Use the fictional **María: October payslip** case or **Compare income routes**. Do not enter real personal data. If the local model is unavailable, the manual screening path remains available.

This is an independent hackathon prototype, not an official government service, legal advice, or an entitlement determination. The interface uses a restrained public-service visual language inspired by USWDS; see `docs/design-refresh.md`.

## Why hybrid inference matters

| Task | Data | Requested route |
|---|---|---|
| P-01 profile draft | Private household description | ONLY_ON_DEVICE |
| P-02 payslip extraction | Private photo | ONLY_ON_DEVICE |
| P-03 exception suggestion | Private notes | ONLY_ON_DEVICE |
| P-05 public passage explanation | Published law | PREFER_ON_DEVICE |
| P-05 public demonstration | Fixed public excerpt of Article 11.5 | ONLY_IN_CLOUD |
| P-06 public legal excerpt comparison | Fixed excerpts of Articles 11.2 and 11.5 | ONLY_IN_CLOUD |

P-04 generated action sheets are retained as a legacy prompt, not used in the UI. P-07 live news is disabled in this release pending a security review. The only module importing Firebase AI Logic is `web/src/ai/firebaseBackend.ts`. The gateway rejects private cloud-capable requests and unverified inference routes. It records metadata, not request bodies. These are engineering controls, not proof of actual network isolation. Independent capture is required.

## V3.1 improvements

- Money comparisons use integer cents at the comparison boundary, with the monthly guaranteed threshold rounded to cents before annual comparison. No income is extrapolated from a payslip or copied from AI-extracted narrative.
- Rule pack 2026.2: explicitly reviewed household and residence status; shared screening gates for CAPI; prior-year statutory net and non-corporate assets; Article 11.5 prior-year failure and Annex IV ceiling, worsening and adjusted-income review; older individual residence review; disability supplement. Ambiguous cases remain pending or require review.
- Engine checks date validity, rejects malformed facts and malformed rule expressions, and does not issue a conclusion outside the annual pack's effective dates.
- Invalid or future-ending evidence is excluded; combined intervals distinguish complete calendar coverage from unverified contents. Printable and interactive plans omit inapplicable evidence requests.
- Public cloud demonstration uses fixed inputs. Browser publication and free-text cloud comparison are removed for safety; the editor validates and exports public rule-pack drafts locally for trusted administrator review.
- Session encryption uses AES-GCM, non-extractable local keys, transaction completion and Web Locks when supported. Wipe failure is reported. Other tabs can retain in-memory data; close all other tabs before clearing sensitive sessions. Older saved income and asset inputs must be re-entered under the revised definitions.

## Build, configure, and deploy

Use Node **24.15.0 or a compatible later version**; `.nvmrc` is included.

1. Copy `web/.env.example` to `web/.env.local` and fill in your Firebase web configuration and reCAPTCHA Enterprise site key (`VITE_APPCHECK_DEBUG=false` for production builds).
2. Install locked dependencies and verify before building:

```bash
cd web
npm ci
npm run typecheck
npm test
npm run test:regression
npm run build
```

When a local Git repository is present, run the index secret check from the repository root (or via `web/`):

```bash
node tools/check-secrets.cjs --git
```

3. In Firebase, enable AI Logic with the **Gemini Developer API**, Firestore, Remote Config, and App Check (reCAPTCHA Enterprise). Enforce App Check for Firebase AI Logic in the console; client initialization alone is not enforcement.
4. Deploy `firebase/firestore.rules` **before** exposing the editor (client writes are denied). From the repository root, deploy using the canonical root `firebase.json`:

```bash
firebase deploy --only firestore:rules,firestore:indexes --project <YOUR_PROJECT_ID> --config firebase.json
firebase deploy --only remoteconfig --project <YOUR_PROJECT_ID> --config firebase.json
firebase deploy --only hosting --project <YOUR_PROJECT_ID> --config firebase.json
```

Hosting serves `web/dist` after a clean configured build, never `preview/`. Do not deploy to a shared project without authorization.

5. On a compatible desktop Chrome with the built-in model available, open the site, press **Set up on-device model** if needed, then use **Documents** to process the included `demo-payslip.png`. Inspect the **Privacy audit** ledger and run **Run public cloud inference** to exercise the public cloud route without reviewer credentials.

## Manual preview (no AI fallback demo)

A static rules-only preview is also available in `preview/` for offline inspection and Playwright UI checks. It deliberately disables Firebase and AI and does not demonstrate live hybrid inference.

```bash
python -m http.server 8080 --directory preview
```

Open `http://localhost:8080` in Chrome. To rebuild `preview/` from current sources, run `npm run build:preview` inside `web/`.

## Validation status

Observed on Windows (Node `v24.22.3`, npm `11.19.1`) for the stabilized V3.1 revision:

- Full locked-dependency installation (`npm ci`), TypeScript semantic check (`tsc --noEmit`), and Vite production build (`web/dist`, 0 sourcemaps): passed.
- Vitest unit suite (`npm test`): **111 / 111** tests passed across 14 files.
- Vitest regression suite (`npm run test:regression`): **68 / 68** assertions passed across 2 files (`domain.test.js` and `v31.test.js`).
- Git-index and filesystem secret checks (`check-secrets.cjs` and `check-secrets.test.cjs`): passed (heuristic only).
- Dependency audit (`npm audit`): exits non-zero with 4 transitive high-severity findings from `firebase@13.4.0` → `@firebase/firestore@4.20.0` → `@grpc/grpc-js@1.9.16`; see `SECURITY.md` for the scoped browser-only risk disposition.
- Public Firebase Hosting (`https://rightful-benefits.web.app/`): `index.html` and all 7 asset hashes matched the local `web/dist` build.
- Live HTTPS verification (`https://rightful-benefits.web.app/`, Chrome `158.0.8127.37`): `P-01` (`ONLY_ON_DEVICE` → `ON_DEVICE`, `ok`, v1.2.0), `P-02` (`ONLY_ON_DEVICE` → `ON_DEVICE`, `ok`, v1.1.0, `demo-payslip.png`), and `P-05` (`ONLY_IN_CLOUD` → `IN_CLOUD`, `ok`, v1.0.0, `gemini-3.5-flash-lite` with production reCAPTCHA Enterprise App Check enforced) all succeeded in the same session ledger. On that hosted run, `P-02` parsed `01/10/2026` as `2026-01-10`, highlighting why the UI requires human verification before confirming extracted document dates.
- Functional HTTPS checks: María case, income-route comparison, action plan navigation, date-edit regressions, encrypted two-tab save/restore/wipe, manual fallback when the local model is unavailable, Law editor, and 390px mobile layout all passed.
- Pending: independent network/HAR capture on production and independent legal and external-user validation.

See `docs/demo-guide.md` for the judge-facing walkthrough, `docs/release-gate.md` for the deployment checklist, `docs/validation.md` and `docs/stabilization.md` for detailed verification logs, and `docs/architecture.md` and `SECURITY.md` for limitations and security posture.

## Repository

`web/src/domain` — deterministic screening, rule schema, evidence and plans; `web/src/ai` — prompts, routing and metadata; `web/src/data` — Firebase and local vault; `web/src/ui` — five-stage workspace and editor; `shared/rule-packs` — public annual rules; `firebase` — Firestore rules, indexes, and Remote Config template (`firebase.json` at repository root); `tools` — verification scripts; `preview` — manual-only preview.

License: Apache-2.0.
