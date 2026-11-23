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


## P1.1 browser hardening and exact-release rebase certification

### Corrections after initial native QA
- Strict schema guard added to Synapse operator's model list; a malformed HTTP
  200 can no longer be treated as a validated registered model. A failed read
  displays an unavailable state without erasing the existing research workspace.
- Real Chromium QA found non-idempotent `/veto-ai?symbol=ETHUSDT` search
  validation: an already-normalized `ETH` was reset and the context silently
  fell back to BTC. Fixed source parsing so `ETHUSDT` and `ETH` normalize
  consistently; added a native repeat-validation regression check.
- New gateway tests assert Model Lab GET-only routing, machine token/actor,
  operator allowlist, rejected POST, and preservation of HELIX Paper evidence.

### Browser QA before and after rebase
- Old-base QA `dep-dc1sj1ifngtc738i38dg` on commit
  `3932963064f59dbbe6afc3630170b4cdc26ae914`: native TypeScript,
  Charts TypeScript, seven gateway/route tests, Vite client and SSR build,
  and real Chromium **PASS** on 320/390/820/1440 px.
- Final exact-rebased QA `dep-dc1sldmc6qcc73boi2rg` on commit
  `4a61dc4d399413555c68ecb89f7c95f23d938726`: native TypeScript,
  Charts TypeScript, seven gateway/route tests and Vite/SSR build, with Chromium
  **PASS** for all four widths. Assertions cover selected ETH context,
  well-formed candidate vs malformed response, read-only evidence, deliberate
  research-job confirmation and no document horizontal overflow.
- Browser suite uses authenticated **test fixtures** and intercepted endpoints.
  It does not validate genuine user tokens, real financial candidates,
  production API availability, Fold-specific rotation or live trading.

### Parallel release integration
During development, the consumer Charts release branch advanced by 110 commits
relative to the initial PR base. Eight existing modified files were confirmed
to have identical base blob SHAs on both release revisions, while all nine new
paths did not exist on the newer release revision. Rebased with an exact 17-blob
transplant on `a263fd6e5b166ccfb95de6a408834aa5a29f1013`, producing
`4a61dc4d399413555c68ecb89f7c95f23d938726`. The PR was at
**ahead 1 / behind 0**, with no unrelated files changed, immediately
after this rebase. Render LABS production was not touched.

### Final native Python verification
Render deploy `dep-dc1sld6tlv9c73d0pln0` on exact rebased commit
`4a61dc4d399413555c68ecb89f7c95f23d938726` ran Python compilation
and **36/36 passing tests**, grouped as 13 registered-candidate governance,
13 finance evidence, 9 matched comparisons and 1 private API-auth test.

### Remaining gates
- Native tests use fixtures. A separate live, multi-actor Genesis database RLS
  test and actual registered candidate history are still required.
- Real independently audited financial benchmarks and model-versus-baseline
  datasets do not yet exist in this delivery; no financial superiority claim.
- External OpenAI API key has **not** been attached or used.
- No full FOLD/mobile orientation/keyboard accessibility certification yet.
- GitHub Actions' historical startup failures do not become passing CI because
  of Render QA. Release review and explicit merge/deployment approval remain
  separate from these tests.
- Dependency installation reported seven moderate npm audit findings on this
  dependency tree. Treat these as security review backlog; do not apply blanket
  updates to the shared application without testing.
