# AI-043 — Release lineage reconciliation

Status: HOLD; detached integrated candidate, no release branch update.

Release baseline 532e6702b924685afef4624a06d245dc5c4999f9; AI candidate 622c0f5b86607c3734b2d14ebfcca42d586c9dc6; common ancestor 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553.
All three recursive Git trees were returned non-truncated. Relative to common ancestor, AI changes 192 blob paths, release changes 164; exactly one differing overlapping path, src/routes/veto-ai.tsx. No AI deletions. 191 AI blobs transplanted without overriding a changed release blob. The conflicting route was manually reconciled to retain explicit BTC/BTCUSDT, ETH/ETHUSDT, SOL/SOLUSDT and 15m/1h/4h search normalization and paper/live links. The owner-rejected public readout page is replaced by the protected dialogue in this candidate only. Existing public readout API remains unchanged; nonoperators cannot use private dialogue. No Chart/HELIX/Eye routes, workflows, billing, provider configuration or production resources edited. This is not proof of runtime compatibility.

## Isolated local validation performed
Node v22.16.0, TypeScript v5.8.3. Reconstructed exact source and test blobs; independently checked with git hash-object:
- src/domain/veto-ai-dialogue.ts: 3757ecafd2b3508a643dbc7698c9447b14348015
- tests/veto-ai-dialogue.test.mjs: a69495104258944bb574726afc24513a6078fa69
Command: node --experimental-strip-types --test tests/veto-ai-dialogue.test.mjs. Result 10 passed, 0 failed; fixtures only.
Command: tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution Bundler --noPropertyAccessFromIndexSignature --noUncheckedIndexedAccess --exactOptionalPropertyTypes --noImplicitReturns src/domain/veto-ai-dialogue.ts. Exit 0. No full checkout or UI typecheck.

## Remaining gates
Full exact integrated candidate install/import, native TypeScript/build and Python suites, existing gateway regressions, authorized disposable DB migrations and cross-actor RLS, real source capture, worker/runtime/API health, two authenticated dialogue turns, durable conversation history, user-facing separate nonoperator access policy and full verified candle series, mobile/browser/visual QA and preview. No fake data and no automatic merge into release.
