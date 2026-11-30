# PCC-14B — native subset acceptance (2026-11-30)

Candidate inspected: c6f66262ec27b29324a90f0715d7fc203b2f911e. Five exact source blobs recovered using the GitHub connector, copied into an isolated local test directory and verified with git hash-object:

- veto-charts-v133-owner-guard.ts: 2d6c185c809884fe4567371ec2ee961a3c02b9ef
- veto-decision-memory-review.ts: ed207d993527e6cc8459acbe2d793ad9ac5e690f
- veto-pcc-ai-context.ts: c06f5d6bb0d06badacd11316428892bc6636c718
- veto-pcc-ai-handoff.ts: 2b131202a4bc5ff82ab72be6258ea3dd75b1c317
- veto-pcc-risk-attention.ts: 98ee2bdc214532743bc82dbc8a2454d61eb867a9

Node v22.16.0, native node --experimental-strip-types --test acceptance.test.mjs: 10 passed, 0 failed. Local harness reproduced the pure-function cases from existing PCC tests plus two memory outcome integrity cases. No network, database, React or server execution was used. TypeScript 5.8.3 strict no-emit check of context, review dependency, handoff and owner guard: exit 0. The risk module was executed by Node but not included in the isolated typecheck (type-only dependency not copied).

Coverage: exact asset navigation, standalone preview exclusion, stale owner generation, Paper risk and missing marks, overdue watch, explicit consent scope, asset-filtered bounded context, future/corrupt/duplicate archive rejection, censored and cross-receipt/partial outcomes.

NOT full npm test:pcc; NOT full repository build; NOT hosted QA. Direct git clone unavailable (DNS resolution failed in local container). GitHub Actions run 46426498987 on earlier candidate 26afe42a ended startup_failure. Render inventory showed no service bound to PCC branch. Existing free QA service srv-dc1on3qjnfac739bfglg points to fix/veto-charts-responsive-hardening-20261123. Connector cannot rebind branch. Do not change its old branch or deploy an unrelated commit.

Minimal remaining infrastructure action in existing Render QA dashboard: after confirming the old QA service is no longer required, set branch to work/pcc-private-memory-20261130, retain free plan and auto-deploy off, use npm ci --no-audit --no-fund && npm run qa:charts-v134-candidate, retain npm run start:charts-server-v124. The PCC gate is now nested in the server build. Do not enable private AI context flags or add secrets for this build. Verify build commit and complete logs, then actual owner/session isolation, billing and device acceptance. No production merge/deploy authorized by this evidence; no new resources.
