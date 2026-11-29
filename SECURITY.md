# Security and privacy

Rightful is a prototype. Use only synthetic records until the release gates pass. Do not store or upload real family records for the hackathon demonstration.

- Private AI calls use ONLY_ON_DEVICE and no cloud fallback; SDK source must be explicit. Metadata is not a network audit. A response reported from the cloud for a private task is a suspected incident, even if discarded.
- Public inference uses fixed official demonstration texts and trusted rule-pack passages. The editor accepts no free-form text for cloud comparison. The private-value scanner is a secondary check, not a data-loss prevention guarantee.
- Client Firestore writes are denied. Administrative publication must be independently reviewed and restricted through IAM. Validate public content before publication. Do not put personal data in a rule pack.
- Live search rendering is disabled. App Check must be enforced in the Firebase console. Keep project secrets and raw captures out of source control.
- Local vault encrypts at rest; a compromised device or same-origin script can use the key. Close other tabs before wiping; there is no guarantee that another active tab has cleared its own memory. Use storage cleanup and check results. If deletion is blocked, close other tabs and retry.
- If a security issue is found, stop using the affected feature and report it privately to the project maintainer with a synthetic reproduction. Do not include real personal records or tokens.

## Known transitive dependency advisory

The locked Firebase `13.4.0` dependency resolves `@grpc/grpc-js@1.9.16` through Firestore. The November 29, 2026 `npm audit` run reported four high-severity transitive findings propagated through this chain (`GHSA-m9gg-hp2v-232j` and `GHSA-f596-whhp-79r4`). No new findings were reported relative to the preceding audit.

Rightful is a browser-only client, not a Node.js gRPC server. Inspection of the built production browser JavaScript (`web/dist/assets/*.js`) found no literal `grpc-js` or `getAuthContext` references. This supports a limited exposure assessment, not proof of absence of all vulnerabilities.

- **Risk disposition:** Accepted for this browser-only hackathon release, pending upstream remediation. No forced downgrade or unverified override was applied. Reassess upon SDK updates, new advisories, or server-side execution.
- **Upstream tracking:** https://github.com/firebase/firebase-js-sdk/issues/10400
