# FINANCIAL FRONTIER · RESEARCH WORKER v0.6
### Controlled computation, evidence archive, manual scientific publication

**Repository:** `margaryanlabs/decision-command`  
**Software boundary:** `research/financial_frontier_lab`  
**Website:** VETO `/research` → Research Command Center → Research Worker  
**Status in this PR:** implementation and schedule definition only. No proof of working cron while GitHub Actions startup is blocked.

## Scientific operating model

We are **not** granting an agent the ability to deploy trading code or produce financial signals. The daily worker runs a strictly allowlisted E1a observational proxy experiment, using public (read-only) Binance USD-M closed fifteen-minute candles. It can produce limited research receipts and an exploratory mission; it **does not automatically publish anything to VETO**, place orders, use customer funds, or spend OpenRouter credits.

One run: `budget → fetch up to 3 allowlisted instruments → validate freshness/continuity/source receipts → prepare a frozen manifest → execute a bounded E1a mission → archive run receipt → human scientific review → optional reviewed public ledger export`.

The scientific questions and direct L2 hypothesis remain separate. 1,000 15-minute bars represent around **10.4 days**, and consecutive daily runs have **highly overlapping** windows. These are **not** independent scientific replications. Positive exploratory metrics must never be called a scientific discovery, guaranteed alpha, or a deployable strategy.

## Explicit manual execution (requires public network)

```bash
# From repo root. No Supabase, OpenRouter or trading credentials needed.
python -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v

python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  worker --allow-public-data-fetch --symbols BTCUSDT ETHUSDT SOLUSDT
```

The default CLI omits network permission; the worker refuses to fetch without `--allow-public-data-fetch`.

It rejects duplicate symbols, >3 public-market requests, stale market data, unclosed bars, discontinuities, unsupported data sources, nonfinite prices, invalid volumes, simultaneous local workers and unreasonable budgets. The run has a bounded wall-time checked between phases; the CI job has a hard 12-minute timeout.

**Default approved compute budget per batch:** up to 3 public HTTPS requests, 3 instruments, one E1a exploratory mission, two negative controls per instrument, zero LLM calls, zero trading calls. No unattended dollar-denominated paid API requests.

Failure writes a `FAILED_CLOSED` receipt with safe error class and excludes external error messages. Success writes `EXPLORATORY_COMPLETE_REVIEW_REQUIRED` (NOT validated). An unfinished prior lock must be inspected and cleared manually — never bypassed by a second runner.

## Repository schedule — prepared, not live yet

`.github/workflows/financial-frontier-daily-worker.yml`

Defined: `workflow_dispatch` and **daily 03:17 UTC**, `permissions: contents: read`, single concurrency group, Python 3.12, offline scientific tests before fetching, 12-minute job ceiling, final artifact upload even on failure with retention **14 days**.

**Activation requirements:**
1. Scientific research PR #447, Lab PR #449, VETO website PR #460, Ledger PR #465 and this PR must be reviewed in dependency order and integrated into protected `main`.
2. Organization/repository **GitHub Actions startup_failure** must be resolved first; earlier workflows registered **zero jobs**. The schedule YAML alone does not constitute a running system. Repository administrators should check Actions policy, runner access, GitHub billing/minutes, paused workflows and usage limits, then verify an actual run with at least one started job.
3. Verify `actions/checkout`, `setup-python`, `upload-artifact` pin integrity and public Binance futures API regional accessibility from the runner. If access fails, record a failure; no proxy bypass.
4. Run an authorized manual `workflow_dispatch` on main, check workflow jobs/test logs, archived provenance and total observed costs before treating daily scheduling as active.

**Important:** GitHub artifacts held for 14 days are NOT permanent, independent, durable scientific storage. A separate access-controlled long-term research archive, integrity audit and retention policy are still needed.

## Evidence publication into VETO

The website's `frontier-ledger-v1.json` contains a `workerRuns` array of **only reviewed metadata**, with a strict public schema. It starts empty `[]` intentionally; do not show scheduled activity until a real reviewed record is released.

After actually running the worker, retrieve its artifact to a safe machine (authorized researcher), audit integrity/source methods/metadata and use:

```bash
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  publish-ledger --approve-publication \
  --output public/research/frontier-ledger-v1.json
```

This creates a LOCAL FILE ONLY. Independently review the Git diff, create a PR, check frontend schema and production deployment separately.

The publication module verifies local SHA256 receipts, experiments, scientific cycles, bounded mission IDs and parent links. The public feed includes only run status, timestamp, selected BTC/ETH/SOL symbols, validation count, evidence checksum and linked mission ID. It excludes private error messages, credentials, AI prompts/text, trading controls and raw market CSV.

This process cannot prove upstream exchange records were authentic; SHA256 is an integrity fingerprint, not a cryptographic market-data signature.

## Financial scientific gates

- Existing E1 direct depth replenishment: not confirmed, historical sequence-complete L2 missing.
- E1a: exploratory volatility-vs-taker-flow proxy only; prior P04 intervals crossed zero.
- Independent out-of-sample datasets and literature novelty evaluation: pending.
- Science → VETO strategy shadow-testing and approval: still **BLOCKED**.
- Python worker only: not a continuously running LLM scientist or self-reprogramming discovery machine.
