# VETO Alpha Factory AF-02 — operations and evidence rules

## What is actually automated

The workflow `.github/workflows/alpha-factory-research.yml` requests an **isolated research-only job four times daily** at 03:17 / 09:17 / 15:17 / 21:17 UTC and supports manual `workflow_dispatch`.

A successful run:

1. Tests the read-only AF-01/AF-02 mathematical and source contracts.
2. Fetches up to 500 public Hyperliquid hourly perpetual candles per instrument for the **precommitted BTC, ETH, SOL universe**.
3. Rejects stale/incomplete/non-monotonic candles and records independent per-asset source failures; it does not repair gaps or invent prices.
4. Reuses Discovery Bench 011 train-selected candidate magnitude MAE vs baseline on holdout; separately reuses Research Lab 009 historical fee-adjusted SMA walk-forward vs passive.
5. Writes three artifacts: `af02-summary.json` (safe status), `af02-evidence.json` (dated source price rows and compact reproducible mathematical outputs), and `af02-report.md` (plain-English restrictions).
6. Uploads the artifacts to the GitHub Actions run with 14-day retention, **even if the batch is partial**. Partial batches return a failing job exit code.

This is **not** an autonomous invention/discovery engine, an independently attested exchange, nor an automatically approved Paper Trading strategy. No user wallets or trading credentials are involved. No writes to Supabase, trading engine or live portfolios; GitHub token has `contents: read` only.

## Truth model

The public Alpha Factory console displays **actual workflow run statuses** from the GitHub Actions API, or an explicit API unavailable/no-run state. A registered cron is not proof of a running worker. In particular:

- GitHub `startup_failure`: a runner was never provisioned. No investigation took place; no batch artifact is expected.
- `completed + success`: the research job executed and all three source-protocol cases completed. This **does not validate trading alpha**.
- `completed + failure`: inspect the per-asset output in the workflow artifacts if present; it may be a network failure, skipped observation, or test failure.
- `in_progress`: the GitHub runner was started but there is no final report yet.
- `UNKNOWN / UNAVAILABLE`: GitHub's public API may not expose private repository workflow data to anonymous visitors. Never print green status from a missing API response.

## Troubleshooting GitHub Actions startup failures

At implementation time, existing repository GitHub Actions runs showed `startup_failure` with zero jobs allocated. A workflow file cannot repair that GitHub infrastructure / organization-permission / billing / runner-allocation problem.

To validate runtime:
1. Open GitHub → `margaryanlabs/decision-command` → Actions → **VETO Alpha Factory Research (quarantined)**.
2. If visible and enabled, invoke **Run workflow** on `main` for a manual execution. Only after completion inspect the run's steps and artifacts.
3. If runs fail before **any** job or checkout starts, review repository/organization Actions permissions and runner policy, account billing/usage controls, and any GitHub status incident. Contact GitHub Support with the workflow and failing run URL if the control plane never allocated a runner.
4. Confirm artifacts include a full `af02-summary.json` showing `COMPLETE_UNVERIFIED` and three `RESEARCH_ONLY` asset records. A missing or partial dossier must not be green.
5. Check all labels clearly state `scientificValidated:false`, `tradingEnabled:false`, `promotionAuthorized:false` and `independentSourceAttestation:false`.

## Local developer reproduction (Node 24+)

```bash
node --experimental-strip-types --test tests/alpha-factory-af01.test.mjs tests/alpha-factory-runner.test.mjs
node --experimental-strip-types scripts/alpha-factory-runner.mjs --output-dir .research-artifacts/af02
```

The second command requires public Hyperliquid network access, may fail under network/rate-limit restrictions, and writes local artifacts only. It does not send orders. The first command uses fixed offline test fixtures and must not be represented as real exchange evidence.

## Next planned scientific gate

Before any production promotion to paper or live models: source attestation, pre-registered hypotheses and multiplicity control, independent time-disjoint OOS validation, independent replication, funding + slippage stress, sample stability, capital safety review, human sign-off, and explicit execution authority checks. AF-02 confers **none** of these permissions by itself.
