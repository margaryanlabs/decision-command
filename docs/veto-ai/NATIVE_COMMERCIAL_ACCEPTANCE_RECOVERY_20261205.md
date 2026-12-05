# Native Financial Brain — commercial acceptance recovery
Date: 2026-12-05. Scope: AI-NATIVE-001–080 and acceptance scenarios 1–60.
Decision: QA preparation only. No release authorization or production change.

## Pinned audit baseline
- PR #1058 open/draft; head f2da1b3bd2b3328570f4cfb12e0ebe7b4c5f0234; base feat/veto-native-cpi-yoy-change-20261204.
- 168 commits, 118 changed filenames at this baseline. No workflow files in its changed-file list.
- Registry blob 8b78fbcc4bed36d398a2cd486fb6d03cd2c0b73d. Direct enumeration of all rows confirms sequential requirement IDs 001–080 and scenarios 1–60.
- Requirements: 65 PARTIAL, 1 IMPLEMENTED, 4 RESEARCH ONLY, 6 NOT RUN, 4 BLOCKED.
- Acceptance: 37 PARTIAL, 23 NOT RUN, 0 VERIFIED.
- GitHub Actions PR run 47515446249 and push run 47515442965: completed/startup_failure, zero jobs in each. Cause not established.
- Combined status: Vercel – veto-charts-v28-isolated-qa failure, target https://vercel.com/labsmargaryan-5386?upgradeToPro=build-rate-limit. This is a separate status from GitHub Actions; do not infer a common cause.

## Branch integration inventory
| PR | Observed state | Pinned head | Integration handling |
| --- | --- | --- | --- |
| #1058 | open draft | f2da1b3bd2b3328570f4cfb12e0ebe7b4c5f0234 | Resolve stacked base ancestry before QA; do not blindly merge |
| #1044 | open draft | 320e9a2afc9abb61ca2661fa1f555e5d445f2bf2 | UHI owner aligns turn, evidence, provider and memory contracts |
| #1014 | open draft | a4709a267a8dd61582f54957f20969a1279dfc87 | Separate frozen spot holdout; not part of #1058 source |
| #1016 | closed merged | e260e6183e68ea83d727d9f4d074d88b64f95ebc | Verify ancestry in target candidate; not proof of device acceptance |
| #1017 | open draft | da701f691f34c2e3ec8d6b397d25a8921a56d1f7 | Preserve historical data/capture-clock lineage |
| #1018 | open draft | 23eaebb2e16b695c8ee4e82dadd4cf401490ed67 | Private document scope stays separate |
These are observations, not approvals. Re-pin all heads before integration. Do not merge parallel owners' work without reconciliation and approval.

## Ordered acceptance recovery
| Gate | Owner / dependency | Required evidence | Stop condition |
| --- | --- | --- | --- |
| G0 | AI + Global release owner | Pinned integration candidate, base ancestry and changed-file review, per-service rollback identifiers | Unresolved shared-file or base conflicts |
| G1 | CI / infrastructure owner | Restore actual job execution or approved existing QA lane; exact SHA and complete logs; full Python/Node builds and tests | Startup failure, missing jobs, paid upgrade required without approval |
| G2 | AI + UHI | Actual HTTP route with same request scope and verified sources; Native reply through full Web and Mobile decoder; missing/stale/conflicting evidence; RU/EN; no unintended provider calls | Inconsistent facts, IDs, cutoff, authority or route |
| G3 | Security + identity | Two distinct ordinary authenticated QA users; reciprocal list/read/delete controls; RLS; session expiry; quota and entitlement expiry; cleanup receipt | Any cross-user data, unauthorized capability or missing positive control |
| G4 | Data rights owner + LABS | Per-source permitted storage, display, redistribution and commercial use; approved source scope; no silent new commercial feeds | Unknown or unapproved rights |
| G5 | Web + Mobile + CoPilot owners | Actual signup, chat, charts, evidence links, history, research export, accessible Dark/Light RU/EN; desktop, Android, iPhone, Fold, tablet, PWA | Missing required device receipts or unusable flows |
| G6 | Research + LABS independent evaluator | Precommitted 50-task held-out protocol, equivalent access, sealed labels, fixed versions, full denominators, independent scoring | Visible development cases represented as independent, missing evaluator, unapproved provider cost |
| G7 | Commercial + release owner | Accepted plan/credits lifecycle, real access expiry, safety and performance receipts; explicit authorization; rollback and post-deploy tests | Any unresolved mandatory gate |

G0–G4 are critical path prerequisites, not proof of final release. G5–G6 and rights review may proceed in parallel when dependencies allow. G7 never authorizes itself. Maintain the entire original 80/60 scope, including voice and documents; do not reduce coverage to obtain a PASS.

## Existing test entry points
- Registry structural audit: `python scripts/native_release_audit.py docs/veto-ai/NATIVE_INTELLIGENCE_COMPLETION_REGISTRY_20261202.md`.
- Python Native suite: run repository-defined test environment in services/veto_research, including finance evaluator, protocol, research, evidence and dialogue suites.
- Cross-language gate: `node --experimental-strip-types --test docs/veto-ai/native_reply_parity.test.mjs` from repo root with supported Node and Python.
- Existing ordinary dialogue A/B gate: docs/veto-ai/ordinary_dialogue_gate.mjs. Inspect target and credentials before any execution; it historically targets production, and must not be run there under QA-only authorization.
- Use actual existing QA service lane after owner approval. Do not create services, purchase subscriptions, retry production deploys, or export secrets. A new QA target requires verifying the gate's origin and authorization contract rather than silently substituting a URL.

## Evidence discipline
This is a read-only source/metadata audit plus a planning artifact. No runtime suite, database, browser, provider inference, source rights approval, or real-user session was exercised in this checkpoint. Prior local counts are individual recorded development receipts and must not be summed as unique independent tests or promoted to full acceptance. The final tested source commit, environment, commands, output and target must be recorded per gate. Missing evidence stays open. No requirement or acceptance status promotion.
