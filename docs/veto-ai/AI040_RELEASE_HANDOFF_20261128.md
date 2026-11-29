# VETO AI — AI-040 release handoff

Status: HOLD — offline evidence refreshed, deployment not approved.
Reviewed candidate: 1f94f256d38490ea267d122556d94e58be911e6b
Reviewed release base: 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553
Original AI PR #964 HEAD: fd1d464b90de659d7fdaecb5534a83bf619a5769 (unchanged; mergeable against its parent d554ae2ac2a76746a4d5d64e392132306b48e92b).
Root PR #923: head 00344b2da188192280fab4acce1e74235223ff34, mergeable=false against the release base. No merge or rebase performed. Candidate remains detached; retain and pin its SHA on an approved non-deploying review ref before any full checkout, after checking provider branch-trigger behavior.

## Refreshed offline evidence

All six local suites rerun against verified copies, in separate fixture directories, on November 28, 2026.

| Suite | Passed | Scope |
| --- | ---: | --- |
| Gateway | 11/11 | Actual TS handlers, mocked auth, providers and transport |
| Selected FastAPI handlers | 10/10 | Extracted actual operator and three handlers, mocked dependencies |
| Council Memory | 9/9 | Actual module, mocked SQL |
| Sentinel publication | 7/7 | Actual module, stub market constants/scope, mocked SQL |
| Memory lifecycle, checkpoint, agent evidence | 23/23 | Actual three modules, copied canonical/digest, synthetic observations and agent envelopes |
| External planner | 7/7 | Selected actual routing functions, mocked provider/renderer |
| Total | 67/67 | Unique tests in these six suites; not the full repository suite |

Local runtime: Python 3.13.5, Node 22.16.0, TypeScript 5.8.3. Local GitHub clone/ls-remote failed DNS; duckdb and psycopg absent. The full pinned runtime was not imported. No paid inference, real exchange acquisition or database access was used for the rerun.

Fifteen complete source/test file Git blob hashes match the reviewed candidate exactly. Two further local excerpts were independently reconstructed from candidate sources and hashed:
- selected API excerpt: a0b7d66a0d48f13ef793d735127ccb9a9eefec9f;
- planner/routing excerpt: 1a5a20c0d29e444679a240e5c0cf56b45c5b7d76.

Recursive, nontruncated Git trees: release base 3566 blobs; reviewed candidate 3729 blobs; 176 changed paths = 163 added + 13 modified, zero deleted. No .github paths changed. All delta paths fall within research/AI source, AI docs and tests. This is a path-level check, not proof of no shared runtime regressions. This handoff commit adds only this document.

## Full-checkout offline gate (not executed)

Use a disposable checkout of the approved exact candidate, a clean environment with no production credentials, blocked outbound provider access, installed locked JS dependencies and Python requirements from services/veto_research/requirements.txt. Do not use a production database. Review fixture dependencies and environment flags before running. Run:

```sh
git rev-parse HEAD
npm run typecheck
npm run test:synapse-gateway
node --experimental-strip-types --test tests/veto-ai-rc-gateway.integration.mjs tests/veto-ai-wire-contract.integration.mjs
export PYTHONPATH=services/veto_research
for suite in test_rc_api_handlers test_council_memory test_sentinel_publication_boundary test_memory_checkpoint_boundary test_agent_evidence_boundary test_memory_agent_lifecycle test_planner_boundary test_financial_memory test_contextual_agent test_scenario_sentinel test_live_sequence_acceptance; do
  python -m unittest discover -s services/veto_research/tests -p "$suite.py" -v || exit 1
done
npm run build
```

Execute the original gateway regression too, including existing Council and shared HELIX contract tests; do not modify their behavior to obtain a pass. Record exact SHA, dependency versions, complete logs and exit codes. The prior isolated green results do not substitute for this full-checkout gate.

## Release gates (all required; pending until supported by direct evidence)

1. Reconcile against the current owner-approved release base, preserve Council/Eye/public fallback and existing shared APIs; verify no other product changes. If release base moves, rebuild candidate and repeat all checks.
2. Full checkout offline gate, Python full import/worker startup, pinned requirements, full TypeScript check and build, original regressions.
3. Authorized disposable QA database: review migrations 002_market_observations_PROPOSED, 003_ai_sentinel_watches_PROPOSED, 004_contextual_agent_read_PROPOSED, 005_ai_observatory_PROPOSED and existing Council schema. Check actor isolation with two principals, grants, rollback and immutable artifact reads. Never apply proposed migrations to production without owner approval.
4. Authorized real-source QA: approved market receipt acquisition and two consecutive hourly observations using existing live_sequence_acceptance v2; capture actual timestamps/raw hashes, source scope and derived replay. Verify worker heartbeat separately; no synthetic data counted as live. Optional data sources must stay disabled if approval or licensing is absent.
5. Browser QA: RU/EN, dark/light, signed-out and nonoperator access, research workspace, Council, market/agent/memory/watch states, stale/unavailable/error paths and mobile/Fold layout; confirm no regression in Chart and Eye. No real orders, no automatic paid requests.
6. Production release only after explicit approval and recorded rollback target. Keep external planner disabled until separately approved and tested. No forecast accuracy, superiority, model training or trading authority claim inferred from these checks.

## No changes outside scope

No branch refs updated; no production deploy, GitHub Actions configuration, billing, provider approval flags or migrations changed. No release authorization. Current decision: HOLD. The first unresolved dependency is an approved full checkout/build environment; further isolated unit tests cannot remove this blocker.
