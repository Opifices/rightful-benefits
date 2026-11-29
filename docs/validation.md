# V3.1 validation record

## Phase 3 deployment & verification (29 November 2026)

Observed on Windows 10 Pro (`Node v24.22.3`, `npm 11.19.1`, `Firebase CLI 15.37.0`) against the stabilized V3.1 build configured for project `rightful-benefits`:

| Check | Result |
|---|---|
| `npm ci` (locked `package-lock.json`, 204 packages) | Passed |
| `npm run typecheck` (`tsc --noEmit`) | Passed |
| `npm test` (`vitest run src`) | 111 / 111 passed (14 test files) |
| `npm run test:regression` (`vitest run regression`) | 68 / 68 passed (2 test files) |
| `node --test tools/check-secrets.test.cjs` | 1 / 1 passed |
| `python tools/test-audit-har.py` | 5 / 5 passed |
| Secret scanner (`tools/check-secrets.cjs`) | Passed (0 findings; verified in ZIP mode and Git-index `--git` mode) |
| Production build (`npm run build`) | Passed (`0` sourcemaps; `6` JS chunks, largest `537,809` bytes lazy Firestore chunk; `0` literal `grpc-js`/`getAuthContext` matches) |
| `npm audit` | 4 transitive high-severity findings (`firebase@13.4.0` -> `@grpc/grpc-js@1.9.16`, `GHSA-m9gg-hp2v-232j` and `GHSA-f596-whhp-79r4`); documented in `SECURITY.md` |
| Firebase Hosting deployment (`https://rightful-benefits.web.app/`) | Deployed (`live` channel); `index.html` and all 7 asset SHA-256 hashes matched `web/dist`; HTTP 200 on `/` and `/demo-payslip.png` |
| Live HTTPS `P-01`, `P-02`, and `P-05` in desktop Chrome `158.0.8127.37` (`https://rightful-benefits.web.app/`) | Passed in a single session ledger (`P-01` v1.2.0 `ON_DEVICE` `ok`, `P-02` v1.1.0 `ON_DEVICE` `ok`, `P-05` v1.0.0 `IN_CLOUD` `ok` with production reCAPTCHA Enterprise App Check and zero debug tokens). Note: on that hosted `P-02` run, the local model extracted `periodStart: 2026-01-10` instead of `2026-10-01` (`periodEnd: 2026-10-31`, `amount: 890`), confirming why human review before confirming is required. |
| Live HTTPS functional, date-edit, two-tab encrypted storage, manual fallback, Law editor, and 390px mobile checks | Passed (`verify_https.py`; note `tools/test-date-edit.py --url` timed out on `networkidle` due to persistent Firebase/reCAPTCHA connections, while the same assertions passed on `domcontentloaded`) |
| Independent production HAR network capture & legal/external-user review | Not yet completed |

---

## Historical record (28 November 2026 — prior pre-stabilization snapshot)

This section preserves direct observations from the preceding release candidate before the Phase 3 stabilization and deployment run.

| Check | Result |
|---|---|
| Existing direct domain assertions | 27 passed |
| New V3.1 direct domain and expression assertions | 41 passed (including 2 document validation regressions) |
| Chromium manual preview UI checks (resources loaded inline) | 8 passed |
| Additional UI polish regression checks (inline preview) | 14 passed |
| Git-index secret-pattern check | Passed on a temporary Git index; missing-repository and tracked canary paths also tested. Heuristic only. |
| HAR scanner synthetic tests | 5 passed |
| Preview rebuilt against V3.1 rule pack and current screening modules | Passed; pack parser executed on startup |
| Desktop and 390px mobile screenshot / layout | Passed |
| Secure-origin storage flow | Blocked in that environment (`ERR_BLOCKED_BY_ADMINISTRATOR`) |
| Clean npm installation | Blocked in that offline environment |
| Full TypeScript semantic check, Vitest, Vite production build | Not run in that environment |
| Real Firebase AI Logic, App Check enforcement, actual network capture | Not verified in that environment |
| Independent legal and usability validation | Not performed |

### Reproduction

The stabilization revision migrated all 68 domain/regression assertions to native Vitest test files in `web/regression`; use `npm run test:regression`. Rebuild a clean manual preview using `npm run build:preview` inside `web/`.

From the root, run `python tools/test-preview.py --screenshots docs/screenshots` (Python Playwright required). `python tools/test-ui-polish.py`, `python tools/test-civic-ui.py`, `python tools/test-date-edit.py`, and `python tools/test-secure-preview.py` test UI polish, responsive contrast, date editing, and loopback WebCrypto/IndexedDB/Web Locks storage. `python tools/test-audit-har.py` runs the five scanner tests.

### Important findings

The regression suite exercises exact and adjacent asset boundaries, separate statutory asset inputs, CAPI common requirements, age boundaries, general-versus-alternative route logic, review gates, disability, malformed financial inputs, unsupported dates, future evidence, combined document coverage, invalid rule arity/types and dynamic failures.

The included screenshots in `docs/screenshots` show the manual preview, not live inference. No real household data or production credentials were used. The application is an engineering prototype, not a legal or security certification. See also [stabilization.md](stabilization.md).
