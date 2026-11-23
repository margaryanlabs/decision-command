# VETO AI Development Engine — scoped QA evidence (2026-11-23)

## Scope / no production mutation
Branch: `feat/veto-ai-model-development-release-safe-20261123`, Draft PR #923.
VETO Charts Render LABS service `veto-charts-live`: untouched.
No merges, payments, provider secrets, client tokens, SQL migrations,
HELIX order mode or live trading were changed.

## Native Render LABS testing
All services below are independent, non-production QA resources with
`autoDeploy=no`, in the Labssss workspace, Frankfurt.

| QA service | Deploy | Tested SHA | Outcome | Scope |
| --- | --- | --- | --- | --- |
| `veto-ai-model-lab-python-qa-20261123` | `dep-dc1scg2fngtc738hgh70` | `f99865b3544e9af1513e3eb03d44500d9dbfd5b3` | FAILED | Initial test fixture changed metrics without updating the corresponding Evidence Passport; the engine correctly quarantined it |
| `veto-ai-model-lab-python-qa-20261123` | `dep-dc1sd6l6e07s73e8n3gg` | `52b03d19232164ec618268eb3bd502d99ee868da` | PASS | Python compile + 13 governance + 10 finance facts + 1 authenticated private API test = **24/24** |
| `veto-ai-model-lab-node-qa-20261123` | `dep-dc1sdc56e07s73e8nhe0` | `52b03d19232164ec618268eb3bd502d99ee868da` | PASS | `npm ci`, route tree, TypeScript, Charts TypeScript, Vite client and SSR build |
| `veto-ai-paired-eval-python-qa-20261123` | `dep-dc1sff7f3r2c73dks9m0` | `b0e0d65185de79b54b5bf686a64ca449c0c5e5d2` | PASS | Python compile + 13 model governance + 13 source-grounding + 9 paired evaluation + 1 API auth tests = **36/36** |

Render QA build logs were inspected after each build. `live` deployment status
for the passing QA resources only means their build and non-production static
documentation server/site became available; **not** that VETO AI or the protected
API is activated for real users.

The Node QA SHA predates only Python benchmark/paired-comparison test modules and
documentation changes, not updates to TypeScript code. Native TypeScript build
must be rerun if TypeScript/UI files change again.

## Security and correctness invariants tested
- Registered candidates remain `RESEARCH_ONLY` regardless of review state.
- Broken passport lineage is quarantined and cannot appear as a normal sample gate.
- Training/holdout temporal overlap is blocked.
- No evidence => no invented model evaluation; unavailable service state is explicit.
- Source-time future leakage, case duplication and unsupported order actions fail closed.
- Declared training-source SHA-256 overlap with evaluation evidence is rejected;
  absent source inventories remain `NOT_DECLARED`, not independently certified.
- Paired VETO-vs-baseline comparisons require identical case coverage and disclose
  case/bootstrap limitations; they do not grant trading or promotion authority.
- Private API authenticates machine token and actor in tests, using a fake DB
  to assert read-only query behavior.

## Still mandatory before merge or production
- GitHub Actions remains subject to `startup_failure`; it has not certified
  the exact current branch. Verify latest workflow independently.
- Real RLS database integration for two distinct operators and a revoked operator.
- Real provider/OpenAI key configured only via private Render environment;
  confirm model supports Responses/function tools before enabling.
- Independently audited real FinanceBench/FinBen/FinQA/FinanceReasoning cases,
  licensing, as-of data rights, sealed model holdouts, cluster-aware comparisons.
- Real financial candidate training, baseline outcomes and shadow results:
  **none were claimed or generated** by these fixture tests.
- Operator Research Workspace Playwright QA, error boundaries, accessibility,
  Galaxy Z Fold 5 and other mobile widths.
- Explicit merge/release authorization after review of parallel EYE, Charts and
  HELIX work. Production release remains prohibited by the Draft PR.

## Links
- Draft PR: https://github.com/margaryanlabs/decision-command/pull/923
- Python P1 QA service: https://dashboard.render.com/web/srv-dc1seiff3r2c73dkpovg
- Node QA service: https://dashboard.render.com/static/srv-dc1sdbt6e07s73e8nh1g
