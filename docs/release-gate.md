# Release acceptance checklist

Current status: engineering release deployed to `https://rightful-benefits.web.app/` for hackathon evaluation, not certified production-ready or legally validated. Checkboxes below reflect directly verified steps only.

## Build and deployment

- [x] Use Node 24.15.0 or compatible later version. Run `npm ci`, `npm run typecheck`, `npm test`, `npm run test:regression`, `npm run build` in `web/` with the locked dependencies (`111/111` unit, `68/68` regression, `0` sourcemaps). Run `npm run check:secrets`, `npm audit --json`, and `npm run build:preview`; documented the transitive `@grpc/grpc-js@1.9.16` advisories in `SECURITY.md`.
- [x] Deploy the deny-client-write Firestore rules, configure App Check (reCAPTCHA Enterprise) and enforce it in the console for Firebase AI Logic.
- [x] Configure the cloud model (`gemini-3.5-flash-lite`) and Remote Config defaults (`prompt_versions: {}`, `news_enabled: false`). P-01 is at 1.2.0; P-02, P-06 and P-07 are at 1.1.0; P-03, P-04 and P-05 remain 1.0.0. Live news stays disabled.
- [x] Test deployed HTTPS site (`https://rightful-benefits.web.app/`), not only the manual preview. Verified manual fallback path when local model is unavailable.

## Demonstrate actual hybrid behavior (synthetic only)

- [x] Prepare compatible desktop Chrome (`158.0.8127.37`) and local model from a user click; verified unavailable-model path in headless Chromium.
- [x] Process `web/public/demo-payslip.png` locally on both local dev and the hosted HTTPS URL (`https://rightful-benefits.web.app/`): verified `P-02` `ON_DEVICE` `ok` (`890` EUR; local dev extracted `2026-10-01` to `2026-10-31` accurately, while the hosted run extracted `2026-01-10` to `2026-10-31`, illustrating the need for manual confirmation before submission).
- [x] Show the earlier-period mismatch and alternative route. Verified **María: October payslip** and **Compare income routes** on `https://rightful-benefits.web.app/`.
- [x] Run `P-01`, `P-02` (`ON_DEVICE`) and `P-05` (`IN_CLOUD`) with outcome `ok` in a single session on `https://rightful-benefits.web.app/` with production reCAPTCHA Enterprise App Check enforced, and exported `rightful-production-inference-ledger.json`.
- [ ] Record a synthetic network HAR on production including request bodies. Inspect all requests; run `python tools/audit-har.py --help` and use the exact arguments documented there. HAR scan is a supplementary check, not conclusive proof. Do not publish raw HAR with credentials, identifiers or real private data.

## Storage and legal review

- [x] Verified loopback `tools/test-secure-preview.py` AND live HTTPS encrypted save, reload restore, second-tab restore, and cross-tab deletion on `https://rightful-benefits.web.app/`. Other tabs may retain in-memory values; close them before wipe.
- [ ] Review statutory economic values, rounding and source references with a qualified specialist. In particular check CAPI shared criteria, Annex IV, Article 20 asset valuation, employment incentives, income exclusions, pension interactions and special household cases. Record unresolved interpretation and limit automated conclusions.
- [ ] Have at least two external testers use synthetic cases and record comprehension, missing steps and errors. Do not invent user research.
- [ ] Verify public README, screenshots, demo video and submission claims all match the deployed behavior. Do not imply that preloaded examples represent live inference.
