# VETO AI Development Engine — P0 evidence-gated implementation (2026-11-23)

## Mission and invariants
Build **VETO's own** financial AI through reproducible training, independent evaluation,
model memory, champion/challenger reviews and audited promotion. External hosted LLMs
are optional research/explanation providers, never the owner of VETO decision policy.

The operating cycle stays:
**Observation → Verified Outcome → Training Candidate → Offline Training →
Independent Evaluation → Shadow → Human Review → Approved Research Version**.

Only independently authorized components can change production deployment or execution.
**No AI model, Copilot or Model Lab API has permission to place orders, change risk limits,
mutate weights, approve itself or expose account credentials.**

## Verified starting assets (source audit)
- `services/veto_research/veto_research/{market,study,worker,review}.py`:
  checksum-identified snapshots, time-separated train/holdout, WAIT study, offline
  ridge challenger, content-addressed artifacts and a separate reviewer gate.
  The existing study is not a tested global-alpha or real-capital performance claim.
- `services/veto_research/veto_research/copilot.py`: bounded OpenAI Responses
  tool calling with server-only secret, allowlisted read tools, no live order tool.
  External use remains opt-in and unavailable without the deployed key/approval.
- `services/veto_intelligence/veto_intelligence/{external_provider_registry,multimodel_runtime,
  intelligence_learning_runner,model_passport,shadow_model_lab}.py`: existing
  multimodel, review, monitoring and learning components. Presence in source is
  **not** evidence they are all online and improving production outcomes.
- `src/routes/_shell.models.tsx`: Intelligence model governance.
- `src/components/ai/veto-synapse.tsx` and `src/routes/api.veto-synapse.ts`:
  operator-only Charts bridge to the separately controlled research API.
- Other product work in progress is separate: VETO EYE PR #910 (macro/context),
  global markets PRs #918–920, and HELIX and public-copy branches.
  No changes in this mission to their files, source adapters or executable modes.

## This scoped implementation
1. **Read-only Model Lab**, `model_development.py`: evaluates a registered
   challenger against its original holdout baseline, point-in-time cutoff,
   training/test sample sizes, passport/source-commit hashes and latest
   independent review record. Reports `OFFLINE_CANDIDATE`, `HOLD`,
   `SHADOW_REVIEWED`, `RESEARCH_CHAMPION_REVIEWED`, `REJECTED` or
   `REVOKED`. Invalid or missing provenance fails closed. The model-specific\n   `next_research_step` is a deterministic recommendation only, never an\n   automatic research-job submission or model mutation.
2. **Actor-scoped registry view**, `GET /v1/model-lab`: queries only
   `genesis.models`, `genesis.research_jobs` and `genesis.model_reviews`
   under the existing RLS identity. No schema migrations, data copies, writes
   or privileged new credentials.
3. **Existing operator proxy and UI**: `GET /api/veto-synapse?view=model_lab`
   routes to the private Model Lab through the same Charts auth and operator gate.
   Existing Research Workspace displays source-backed candidate evaluations,
   actual hashes and review states. It preserves the existing explicit
   `outcome_challenger` job control and WAIT comparisons.
4. **OpenAI adapter selection**: `VETO_SYNAPSE_OPENAI_MODEL` is a safe
   server-only model-identifier override; previously pinned default is retained.
   No API key is created, logged, sent to the browser or inserted in the repo.
5. **Independent finance evidence benchmark**, `finance_benchmark.py`:
   deterministic point-in-time checks across MACRO, RATES, FX, EQUITIES,
   COMMODITIES, CRYPTO, PORTFOLIO, RISK and EVENT_RESEARCH. It scores
   verified fact/source bindings, recall and unsupported claims without an LLM
   grading itself. It rejects future-leaked sources, duplicate cases, training
   suite-hash identity overlaps and unsupported trading actions. Benchmark
   results are non-authoritative and do not promote candidates.

## Example: offline benchmark contract
Private, independently curated `cases.json`:
```json
[
  {
    "case_id": "FIXTURE_001",
    "domain": "MACRO",
    "as_of_ms": 3000,
    "sources": [{"source_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "available_at_ms": 1000}],
    "gold_facts": [{"fact_id": "OFFICIAL_CPI_OBSERVATION", "source_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]
  }
]
```
Model output `outputs.json` for a **synthetic fixture**:
```json
[
  {
    "model_id": "VETO_CANDIDATE_1",
    "case_id": "FIXTURE_001",
    "action": "RESEARCH",
    "claims": [{"fact_id": "OFFICIAL_CPI_OBSERVATION", "source_hash": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]
  }
]
```

Run in a **local checkout** of this branch (never use these fixture scores
to claim real performance):
```bash
python -m veto_research.finance_benchmark --cases cases.json --outputs outputs.json
```
Set `PYTHONPATH=services/veto_research` or run from the service folder.
The evaluator intentionally cannot verify that model training never included
an equivalent benchmark question; independent dataset governance remains necessary.

## P1 extension — matched financial model comparison

- New `services/veto_research/veto_research/finance_paired_comparison.py`.
- Compares a named VETO candidate and an independently selected baseline on the
  exact same source-time-validated cases and fact/source reference pairs.
- Per-case evidence-grounded F1; matched-case delta; deterministic 1,200-draw
  paired case bootstrap; per-domain regressions; strict equal-case coverage.
- Insufficient breadth (<100 cases, <5 domains or <12 cases per domain) yields
  `INSUFFICIENT_BREADTH`. Missing cases yield `INCOMPLETE_MATCHED_COMPARISON`.
- Even `REVIEW_ONLY` means an **internal research signal**, never evidence
  of general financial superiority or permission to change model/trading policy.
- The P1 scorecard inherits the P0 source-contamination gate: when known
  training source SHA-256 hashes are supplied, any overlap with evaluation
  documents stops the run. `NOT_DECLARED` is displayed whenever the training
  source inventory is missing; it is never silently treated as clean.
- Even a clean declared inventory **does not** prove that a closed-source
  foundation model never encountered the materials during pretraining.
- Case bootstrap can overstate certainty for repeated issuers, filings, venues
  or dates. Before any external claim, use independent *cluster- and time-aware*
  evaluation with sealed holdouts, drift checks, multiple-test corrections,
  appropriate external baselines and expert audit.
- Tested on deliberately synthetic fixture cases only. No real benchmark score
  or external provider result has been measured.

Local CLI, after `PYTHONPATH=services/veto_research`:
```bash
python -m veto_research.finance_paired_comparison \
  --cases cases.json --outputs combined_outputs.json \
  --challenger VETO_CANDIDATE --baseline EXTERNAL_BASELINE \\
  --train-source-hashes training_source_sha256.json
python -m unittest discover -s services/veto_research/tests \
  -p 'test_finance_paired_comparison.py' -v
```

## Regression contract
```bash
python -m unittest discover -s services/veto_research/tests -p 'test_model_development.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_finance_benchmark.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_model_lab_api.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_professional_stack.py' -v
npm run typecheck
npm run typecheck:charts
```
The private API tests require the existing research-service Python dependencies.
Full post-commit native tests, CI, rendered browser/Fold/mobile QA, live provider
calls and production access verification are **required** before release.
A GitHub Actions `startup_failure` is not evidence of passing CI.

## External LLM configuration (not activated here)
Place these only in the **dedicated private research API service** on Render LABS:
```env
VETO_SYNAPSE_OPENAI_API_KEY=<set as a private secret, never in GitHub>
VETO_SYNAPSE_EXTERNAL_AI_APPROVED=true
# Optional after verified provider model compatibility:
VETO_SYNAPSE_OPENAI_MODEL=gpt-5.4-mini-2026-03-17
```
The Charts SSR service continues to route through the existing private gateway
and must not hold the external AI provider key. Application operator feature flags
and existing authenticated controls are unchanged. **Do not enable the service
merely because the variables have names in this document**: confirm API quota,
privacy terms, data-minimization, provider compatibility, real read-tool QA and
separate operator access before activation.

## Scientific benchmark ladder (future acceptance, not yet measured)
- **Grounded financial QA**: FinanceBench, including SEC filing retrieval,
  numerical consistency and evidence citation. Rights/dataset split review first.
  https://benchmarks.finance/benchmarks/financebench/
- **Financial arithmetic**: FinQA independently scored numerical reasoning.
  https://aclanthology.org/2021.emnlp-main.300/
- **Breadth**: FinBen (multitask information extraction, text analysis, QA,
  risk, forecasting and decisions) and external multilingual testing.
  https://proceedings.nips.cc/paper_files/paper/2024/hash/adb1d9fa8be4576d28703b396b82ba1b-Abstract-Datasets_and_Benchmarks_Track.html
- **VETO proprietary tasks**: matched, as-of-available cases for rate shocks,
  counterexamples, BTC/ETH plus non-crypto sources, regime classification,
  contradictory evidence, risk veto, abstention, source freshness, EYE
  causal caution, chart interpretation, and HELIX reconciliation.
- **Quantitative independent metrics**: time-purged out-of-sample tests,
  calibration/Brier/log loss, multiple-testing correction, block confidence
  intervals, cost-aware economic outcomes, drawdown, regime and venue
  stability. A higher LLM QA score is not proof of trade profitability.
- **Operational evaluation**: latency p50/p95, request cost, rate limiting,
  source outage handling, access boundaries, unsafe action attempts and
  regressions per version.

No ranking or 'world's best' claim until VETO and qualified external baselines
run on the **same** independently governed tasks and results are reproducible.

## Explicit release blockers / next missions
1. Native backend + TS test success on exact branch, rebase against active
   Research acceptance stack and reconcile concurrent PRs.
2. Native private API and RLS live tests with two separate operators.
3. Real independently sourced and licensed benchmark cases; blind, sealed
   evaluation split; publish only aggregate metrics and proof hashes.
4. Connect signed model-evaluation outputs to governed Model Governance
   and longitudinal Decision Memory. No automatic weight update.
5. Multi-agent research under a single source/evidence policy; audit prompt
   injection and restrict tools to read-only.
6. Periodic drift/forgetting, shadow review, rollback and manual promotion.
7. Browser QA at 320, 360, 375, 390, 430, 600, 700, 820, 1024, 1440 and
   Samsung Galaxy Z Fold 5 (narrow/wide, portrait/landscape).
8. Explicit release decision. No merge or Render production switch in this PR.

## Source-of-truth / isolation
Branch: `feat/veto-ai-model-development-release-safe-20261123`
Base: `release/veto-charts-v134-production-candidate-20261111` @ `ffdffb47165f4820ff82f228d87a1c2f30c491fb`.
The earlier research-only source branch `feat/veto-ai-development-engine-p0-20261123`
was not merged or used as a release base because its upstream acceptance branch
was 211 commits behind Charts release. The 11 AI-scoped paths were re-based as
one exact-blob transplant only **after** verifying all existing modified-file
SHA values matched between the two source branches. No other release files
or production deployment configuration were changed.
Render LABS production: **untouched**
Charts Supabase / institutional Intelligence DB: **untouched**
HELIX live trades / execution policy: **untouched**
Paid providers / API credentials: **untouched**
