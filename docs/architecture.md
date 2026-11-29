# Rightful V3.1 architecture

## Scope and trust boundaries

Rightful is an English-language, Chrome-first prototype for two Spanish social benefits. The public/private boundary is based on the content, not whether an AI model is powerful enough to process it. Household facts, notes, document images and extracted facts are private; official passages and fixed legal demonstration texts are public. The model drafts information for human confirmation; the rule engine alone computes screening results. The prototype does not authenticate documents, calculate actual benefit amounts, establish entitlement or replace INSS review.

## Data flow

1. Intake and payslip extraction call the AI gateway with ONLY_ON_DEVICE. No cloud fallback is allowed. Model output is parsed and draft values are confirmed by the household; unreadable dates stay empty until entered. No statutory income/asset value is copied from AI suggestions or document amounts.
2. The local profile validator filters malformed, unconfirmed and invalid values. The evaluation uses a public rule pack with explicit annual effective dates. JsonLogic-style expressions use three-valued logic: true, false and unknown; invalid expression execution leaves the requirement pending. Money comparisons convert both sides to integer cents. Annual income is compared with twelve times the rounded monthly threshold. Published legal interpretation of monetary thresholds must still be checked.
3. Evidence is assessed by accepted type and declared dates. Calendar intervals are merged, excluding future-ending documents. Full interval coverage does not demonstrate completeness across household members, authenticity or legal sufficiency. A deterministic action plan shows which facts and evidence require review.
4. Official legal explanations may use PREFER_ON_DEVICE; the fixed public Article 11.5 demo explicitly requests ONLY_IN_CLOUD. The editor's fixed two-article comparison is not a historical amendment comparison. The SDK-reported source must be explicit, not inferred from the requested mode. Gateway metadata can be exported; independent traffic inspection is separate.
5. Session storage is optional and requires consent. The browser vault stores AES-GCM ciphertext and a non-extractable key in IndexedDB. Web Locks serialize storage operations where available; this is not protection against same-origin malicious code or a compromised device. Close other tabs before wipe. The source records failures rather than silently reporting successful deletion.

## Rule pack 2026.2

The statutory basis is [Ley 19/2021, consolidated text dated 3 October 2026](https://www.boe.es/buscar/act.php?id=BOE-A-2021-21007&p=20261003&tn=0), Articles 4–13 and 20–21 and Annexes I–IV. The rule pack records references, source excerpts, thresholds and interpretation notes. English summaries are convenience explanations, not authoritative translations.

The Article 11.5 route uses the preceding year's economic failure, Annex IV prior-year income and net-asset limits, the Annex III asset test, the April–December window, current-year vulnerability and a reviewed countable-income value. Statutory net assets and non-corporate assets must be independently supplied; old balances/debts are not used to calculate them. A qualifying ended unemployment or cessation benefit may change the current-year income calculation, and later regularisation may require repayment. The engine does not calculate those statutory adjustments automatically.

Review gates cover legal household classification, all members' residence, individual beneficiary status and single-parent classification. The individual independence condition distinguishes under 30 and over 30; the exact age-30 interpretation is explicitly referred for review. The disability supplement is parameterised at 22%. Complex pension, employment incentive, custody, residence, statutory asset and income cases remain outside complete automation. The pack is an engineering prototype, not a legal review; do not rely on a passing or non-passing result to decide whether to apply.

## Publication trust model

The browser cannot write any Firestore pack or source record. A user can validate a draft's schema, rule references and expression types, then export it to a local file. A trusted operator reviews original sources, checks legal semantics, runs regression and emulator tests, and publishes a new immutable version using an IAM-authorized administrative process. Use a strictly increasing same-year revision and effective dates. The Firestore envelope has `packJson` (the exact JSON text), SHA-256 hex of that exact text, `version`, `publishedAt` (server timestamp) and `publishedBy` (operator identifier). A hash detects inconsistency, not an unauthorized administrator; IAM governance and review are essential. Old revisions or wrong-year revisions fall back to the bundled 2026.2 pack. A future annual release requires a reviewed source deployment. A dedicated server publisher is not implemented in this candidate.

## Remaining trust limitations

App Check initialization is not equivalent to enforcement. Real SDK behavior, model download and routes, network traffic, persistent storage, admin publication and regulatory interpretation must be verified externally. Public request scanning is defense in depth and can both miss transformed private values and block coincidentally identical public text. Live grounded HTML rendering is disabled. Browser developer tools and user-provided data are not an adversarial security boundary. Do not test with real family data.
