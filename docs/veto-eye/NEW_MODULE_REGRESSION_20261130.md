# EYE-012.2B — remaining new-module regression acceptance

Baseline 0674b23965dec929a39b8bd5afaeb1d3de5a51e1. Reconstructed exact source and test blobs in a local isolated directory; all nine SHA-1 blob hashes match the GitHub tree. Node v22.16.0 --experimental-strip-types --test tests/*.mjs: 18 tests, 18 passed, 0 failed, 0 cancelled, 0 skipped. The three test files cover six tests each: Narrative Tracker, Risk Transmission and Opportunity Radar. No production code changes were necessary.

Combined with the preceding targeted regression report (71 tests, 11 files), this brings cumulative targeted acceptance to 89 distinct tests in 14 of 41 EYE test files, 28 distinct source/test blobs (two shared dependencies). The two reports apply to unchanged source/test blobs; the intervening commit only added documentation.

Remaining 27 EYE test files, full checkout/typecheck/build, live server ingestion, browser/device acceptance, source licensing and scientific evaluation are not established. Fixtures are not real market observations. No new infrastructure, CI/billing changes, branch integration or production deployment. Next: inspect existing QA runtime and source activation prerequisites while completing broader regression in the approved environment.

## Verified local blob manifest
- d9f3e23dcdbb33afb82ebb9df1bbc5921fef7a7b  src/domain/eye-causal-evidence-gate.ts
- fb2591cd810ccf200ecc3652f0f210323e82a81a  src/domain/eye-lite-context.ts
- a29d60d2644fa8e3c1a90a4398550468e40ca700  src/domain/eye-narrative-tracker.ts
- 5937e327b814d4c5c2abdc8ee34e60208fe2e0d1  src/domain/eye-opportunity-radar.ts
- a517a63b1b61f4de9560a7ca05f550a43b79cde4  src/domain/eye-risk-transmission.ts
- 352a0006c01710431371d14b4bf6856e038ff875  src/domain/eye-scenario-intelligence.ts
- 780c3cb2d421daeb6bf76bc690ae75e396d8a9de  tests/veto-eye-narrative-tracker.test.mjs
- ddff1dd1873b81237158dac3a20fa8c1ee33734b  tests/veto-eye-opportunity-radar.test.mjs
- 8b5fcd4da82b6f3a14fc2daf42d7f50e807e6d92  tests/veto-eye-risk-transmission.test.mjs
