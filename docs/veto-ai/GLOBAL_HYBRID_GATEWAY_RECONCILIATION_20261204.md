# Global / Hybrid frontend and gateway reconciliation — 2026-12-04

HOLD. In-memory source rehearsal only; no merged runtime code.
Global #1038 a77a50fef14de847ec607062c83b61f8e9ae3c0d; Hybrid #1044 e6aaa4fd6937db705130e1e1f953230c5aaf0667 (advanced since server audit); base 1ea382c57a163847e753d213e43e9aa6c2538ca1.

| Path | Base / Global / Hybrid blobs | Rehearsal |
|---|---|---|
| src/components/ai/veto-ai-dialogue.css | 20c5d57b159a2184ac5c101772467da1f98fee2e / 762e3964a5ee33ec1a70c188de38c1eaf02a1b22 / bb8e34a59e43541075f735bd2feacc51643c6950 | 3/3 automatic hunks |
| src/components/ai/veto-ai-dialogue.tsx | d203297c7b4179f7dc94a0747c810d3f9708bf1f / 77f780c9ddfc9a6c3328fa6ffe73f348645b426c / fc8d71bb97eb1727ebb1dcb77ab84445d7cd1275 | 1 automatic + 1 manual |
| src/routes/api.veto-synapse.ts | ee50e8bf430e8c47f0af4e849eb82acfc081252c / c2f2aa368baf6afbda25463dc49963cd343dd7d8 / 6bee9d16e3b5a9aa919448808b6095e06ef6dc3e | 1/1 automatic |
| tests/veto-synapse-gateway.test.mjs | 8dbd6ce9d63ebb813a57197b7a8d3d3ca80ba3d9 / a8585d1b8b2e262c4b16c12c84b6b5642f89dd58 / dde543794c1f78df795f6ce1d30d37c72be13eba | 2 automatic + 1 manual |

Seven automatic context-matched LCS hunks and two manual repairs applied to temporary strings. Manual repairs:
1. Retain Hybrid's founder panel and existing operator gate. Replace its final `{restrictedWorkspace}</section>:` with Global's `{typeof restrictedWorkspace==="function"?restrictedWorkspace(asset):restrictedWorkspace}</section>:`. Preserve Global's callable prop union. No change to actor-key or feature flag.
2. Add the Global chart-context-review mock immediately after the v3 rights mock in Hybrid gateway test imports map; retain the existing Hybrid wallet mock and unified-turn tests.

Ten static presence checks passed: active asset callback, callable prop type, founder flag/actor key, operator gate, native gateway flag, wallet handler, chart review handler, chart review mock, wallet mock, unified-turn fixture. Resulting files have 262, 327, 346, 572 lines respectively. Neither syntax compilation nor actual gateway tests were run.

Required before landing: reconcile parent route's asset callback, all transitive parser/decoder imports, CSS cascade, VETO ID, wallet/recovery flags and ordinary versus operator authorization. Run complete gateway regression with both actor identities, no cross-account data or write authority, consent/IDs checks, feature flags off by default, replay/stale chart handling, owner switch and asset switch. Validate Native and Mobile response decoding without suppressing citations. The previous missing-state classification issue remains open until Hybrid confirms a fix. Do not replace entire files or widen entitlements. Re-read active heads before merging. No migration, deployment, new resource, paid action or department branch edits.
