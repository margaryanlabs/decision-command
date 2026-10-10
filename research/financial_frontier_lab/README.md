# MARGARYAN LABS · Financial Frontier Autonomous Research Lab (Foundation 0.1)

**Location:** `margaryanlabs/decision-command`, stacked on existing Project Zero E1 research PR #447. **Not a separate VETO platform.**

This is an **executable research-only foundation** for the Project Zero scientific-discovery workflow. It preserves prior hypotheses and does not import or modify production decision, admission, execution, bot or customer APIs. It does **not** claim 100 active agents, autonomous 24/7 execution, a novel finding, a calibrated trading edge, or confirmatory statistics.

## Real capabilities now

- Local SQLite hypothesis/experiment registry seeded with existing E1 historical-L2 research plan and exploratory E1a proxy. Previously reported E1a metrics are **not** fabricated into this new run's ledger.
- Public read-only Binance USD-M 15m **closed** kline acquisition for BTCUSDT, ETHUSDT and SOLUSDT. No keys or VETO credentials required.
- Strict fail-closed CSV validation: timestamps, continuous interval, nonfinite, invalid OHLC, volume/taker bounds; SHA256 provenance.
- Frozen, deterministic exploratory E1a runner (60% train, unused 20% validation/buffer, 20% holdout minus purge) with training-only normalization and two logistic baselines; Brier and **descriptive** seeded circular block bootstrap interval.
- Independent role-specific deterministic scientific review (methodologist, falsifier, question discovery). Each run is explicitly **RESEARCH_ONLY / NOT APPROVED**.
- Optional opt-in OpenRouter critique (max 2 LLM calls × 650 output tokens; paid credits; no model outputs executed or trusted as evidence). No background scheduler.
- Content-addressed experiment JSON, idempotent append-only registry. Replay with identical inputs produces identical scientific report.

## Run (Python >=3.12; repository root)

```bash
python -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v
python -m research.financial_frontier_lab.cli init
python -m research.financial_frontier_lab.cli fetch-binance --symbol BTCUSDT --limit 1000
python -m research.financial_frontier_lab.cli run-e1a \
  --csv research/financial_frontier_lab/.local/binance_futures_BTCUSDT_15m.csv \
  --source 'Binance USD-M BTCUSDT public 15m closed klines'
python -m research.financial_frontier_lab.cli status
```

OpenRouter **optional** and **consumes credits**. Requires `OPENROUTER_API_KEY` environment variable and `--ai --model your-model-id`. Never put secrets into Git.

No external data calls occur unless `fetch-binance` or `--ai` is explicitly invoked. Network refusal or regional blocking is surfaced as error, not silently bypassed.

## What remains unverified / gated

- E1 **direct historical L2** recovery is **not** measured here. Aggregated taker flows cannot reconstruct L2. It requires sequence-complete, properly licensed historical L2 (and validity checks across venues, gaps, split/censoring).
- Existing exploratory E1a pilot found Brier change −0.000226 and bootstrap interval crossing zero, as reported in `docs/research/FINANCIAL_FRONTIER_E1_2026-10-10.md`; **not a discovery**. This runner uses a simpler frozen method and is not a replication of that historical pilot.
- The 20% holdout in this MVP is an **exploratory test set**, not an untouched independent confirmatory dataset. No multiple-testing adjustment or truly independent replication.
- Current local SQLite registry is single-writer, file-based. Not a distributed multi-agent scheduler. Role separation is genuine code separation, not independently hosted AI scientists.
- Candidate questions from the critic are **not automatically registered as discoveries**. Novelty requires literature review and independent scientific checking.
- No deployment into VETO, no auto-trading, no production migration, no Supabase or Railway cost increase.

## Next gates

1. Verify historical multi-venue L2 availability and license, wire E1 replay to existing `research_e1_resilience.py` behind offline-only adapters.
2. Add pre-registration governance + lock truly untouched external holdouts, multihypothesis corrections, calibration and cross-venue replication.
3. Add an audited human-approved LLM hypothesis-generation cycle, scientific-literature provenance and cost controls, rather than pretending simulation is validation.
4. Add opt-in compute scheduler/workers and a research dashboard once a reproducible scientific experiment is established.

Research results may be proposed to VETO only through the existing shadow/governance process; **never** through this package.

## v0.2 — bounded scientific cycle, not a background agent

A new orchestrator at `autonomy.py` now implements the **offline and explicitly invoked** cycle:

`validate data → frozen E1a experiment → methodology/falsification review → 1–6 misaligned-flow negative controls → propose a new scientific question → persist immutable cycle + proposal`.

This follows from the pre-existing Project Zero E1a experiment. Hypothesis IDs, data hashes, protocol versions, actual results and proposed future investigations are stored in `research/financial_frontier_lab/.local/registry.sqlite3`. Execution is idempotent for a matching dataset + protocol + budget. Proposed questions are **NOT** converted into executable tests without a separately approved protocol, and all production/trade authority remains **BLOCKED**.

```bash
# In repository root, following explicit read-only data import above:
python -m research.financial_frontier_lab.cli cycle \
  --csv research/financial_frontier_lab/.local/binance_futures_BTCUSDT_15m.csv \
  --source 'Binance USD-M BTCUSDT closed 15m OHLCV public data' \
  --negative-controls 4
python -m research.financial_frontier_lab.cli cycles
python -m research.financial_frontier_lab.cli status
python -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v
```

**Research guards:** One allowlisted experiment per invocation, no network requests within the cycle, no language model calls, no trading actions, no self-modifying scripts and at most six deterministic negative controls. Data fetching is a **separate explicit CLI command**. Existing optional OpenRouter red-team remains opt-in on the *original* `run-e1a --ai` command, not the bounded cycle, because a reliable dollar-denominated spending limit is not yet enforced.

**Interpretation:** Negative controls are deliberately temporally misaligned taker-flow predictors; shifts are deterministic diagnostics, not independent experiments or exact randomization p-values. The scientific registry never claims a discovery, profit, independence, 24/7 operation, or a validated novel financial law. Extra robustness, real historical L2 acquisition, calibrated multi-hypothesis statistics, external literature provenance, independent replicators and approval workflows remain to be implemented.

## v0.3 — Research Command Center / historical L2 audit / opt-in AI panel

All components are under `research/financial_frontier_lab/` and remain disconnected from production VETO. This release adds three new **explicitly invoked** capabilities; nothing runs 24/7 merely because source code has been committed.

### 1. Premium Research Command Center (read-only static HTML)

```bash
python -m research.financial_frontier_lab.cli dashboard
# Open research/financial_frontier_lab/.local/research-command-center.html
```

Generates a mobile-friendly, self-contained, offline HTML from the actual SQLite registry. Shows hypothesis counts, recorded cycles, proposed questions and deployment blocks. **If no evidence exists, reports zero.** It does NOT claim to monitor live markets or make discoveries. Hypothesis metadata is HTML-safe and never executed.

### 2. Historical L2 sequence reconstruction (offline proof of plumbing)

```bash
# Your own licensed and complete historical archive of snapshot + updates:
PYTHONPATH=services/veto_intelligence:. python -m research.financial_frontier_lab.cli \
  audit-l2 --jsonl /path/to/BTCUSDT-depth.jsonl --symbol BTCUSDT
```

Input format: one JSONL snapshot `{"type":"snapshot","symbol":"BTCUSDT","E":1700000000000,"lastUpdateId":100,"bids":[["99.9","5"]],"asks":[["100.1","5"]]}` followed by diff events `{"type":"diff","s":"BTCUSDT","E":1700000000100,"U":100,"u":101,"pu":99,"b":[["99.9","7"]],"a":[]}`. Real sources may carry additional fields. The snapshot can be captured *after* buffered diff events: do not assume snapshot clock-time precedes first buffered event. Do not import isolated snapshots or OHLCV as genuine L2 history.

**Hard rules:** instrument consistency; nonnegative finite levels; monotonic event times with bounded gaps; snapshot-bridging first diff; every subsequent `pu == previous u`; no locked/crossed books. Any gap or corrupt event fails closed. With enough frames, the already-existing E1 offline `measure_resilience` estimates **descriptive** past completed recoveries. This is still **NOT a scientific E1 validation**, because no real complete L2 archive, independently verified provider rights, paired outcomes or held-out data has yet been established.

Binance USD-M futures local-book reconstruction documentation should be validated against the current exchange specification before using new external archives.

### 3. Independent-role AI scientists (opt-in / paid)

```bash
# First run an offline cycle, then use its recorded exact cycle ID:
export OPENROUTER_API_KEY='<YOUR_KEY_FROM_YOUR_SECRET_MANAGER>'
python -m research.financial_frontier_lab.cli scientist-panel \
  --cycle-id <RECORDED_CYCLE_ID> --model <OPENROUTER_MODEL_ID> \
  --max-calls 3 --approve-paid-ai
```

Separate prompts run a **mathematical theorist, adversarial critic and replication planner**, returning text-only, unverified hypotheses. Three calls maximum, output token ceiling 450/call, 25s request timeout and stop on failure. Provider charges are possible; **a USD spending budget is not guaranteed**, so the command requires opt-in and is never called by the bounded offline cycle. These roles do not constitute independent empirical validation.

The AI panel sees only anonymized aggregate E1a results and limitations; it cannot execute tools, change VETO risk controls, publish claims or start trading. Results are saved in separate local `agent-reviews` artifacts rather than injected as validated hypotheses.

### Validation

```bash
# From repository root:
PYTHONPATH=services/veto_intelligence:. python -m unittest discover \
  -s research/financial_frontier_lab/tests -p 'test_*.py' -v
```

Synthetic-only tests cover sequence reconstruction, gap/crossed-book fail-closed checks, static dashboard injection defense and no paid inference without explicit permission. They cannot prove historical completeness, scientific novelty, predictive uplift or profit. At time of writing the linked GitHub Actions has `startup_failure` before any job starts. Until independently repaired, GitHub CI is **NOT verified green**.

### Scientific classification

- E1 direct L2 predictive hypothesis — `NOT_EMPIRICALLY_EVALUATED`.
- E1a price/taker proxy historical pilot — `EXPLORATORY_NON_SIGNIFICANT` (see prior Project Zero report).
- v0.3 historical L2 replayer — `CODE_IMPLEMENTED; ACTUAL_HISTORICAL_DATA_NOT_VALIDATED`.
- v0.3 dashboard — `LOCAL_STATIC_READ_ONLY`.
- AI scientist discussions — `PAID_OPT_IN; HYPOTHESES_ONLY`.
- All new proposals — `UNVERIFIED_NEEDS_PROTOCOL_APPROVAL`.
- VETO production integration — `BLOCKED`.

**Next research quality gate:** confirm a provider/venue's L2 historical archive is licensed, sequence-complete and replayable; pre-register experiments and preserve a genuinely unseen OOS test period. Do not use VETO trade authorization for exploratory findings.

## v0.4 — scientific missions, reproducible acquisition receipts, literature frontier

This is an incremental **Project Zero** upgrade, not a new independent project. The v0.4 runner can execute a bounded multi-asset mission on already collected, verified-local-hash public Binance USD-M 15m bar CSVs. It creates **real computational experiments** (or refuses invalid input), runs v0.2 fail-closed red-team checks and misaligned-flow controls for each instrument, and compares their Brier deltas **descriptively**.

### End-to-end explicit workflow (from repository root)

```bash
python -m research.financial_frontier_lab.cli fetch-binance --symbol BTCUSDT --limit 1000
python -m research.financial_frontier_lab.cli fetch-binance --symbol ETHUSDT --limit 1000
python -m research.financial_frontier_lab.cli fetch-binance --symbol SOLUSDT --limit 1000
python -m research.financial_frontier_lab.cli prepare-mission --symbols BTCUSDT ETHUSDT SOLUSDT
python -m research.financial_frontier_lab.cli mission \
  --manifest research/financial_frontier_lab/.local/mission-manifest.json \
  --negative-controls 2
python -m research.financial_frontier_lab.cli dashboard
```

Each explicit `fetch-binance` call obtains only **closed** 15-minute Binance USD-M candlesticks and saves a local `*.receipt.json` with the source, instrument, acquisition time and SHA256 data fingerprint. `prepare-mission` validates receipts against bytes of saved data, refuses edited files and generates a typed manifest. This is **local checksum provenance, not proof of upstream provider authenticity**.

Each `mission` call has a hard maximum **three datasets**, each its own E1a frozen analysis and 1–4 controls, **zero network requests**, zero LLM calls and zero trade operations. It writes an immutable SHA256-identified JSON mission artifact plus individual SQLite cycles. Re-running identical inputs replays evidence without repeating experiments. Descriptive Brier differences across BTC, ETH and SOL **are not independent replication**: the assets share a venue and correlated risk, while prior work already examined similar data. A prospective independent confirmatory holdout is still missing.

### Bibliographic scientific frontier discovery

```bash
# Explicit public HTTPS Crossref API query; one request, up to five metadata items.
python -m research.financial_frontier_lab.cli literature-search \
  --query 'order book replenishment market microstructure' --rows 5
```

Uses Crossref's public REST API (`https://api.crossref.org/works`) to retrieve **candidate bibliographic metadata**: DOI, title, author, publication year, type and source hash. Does **NOT** fetch/read paper full text, verify the paper's mathematical claims, assert novelty, or determine whether research is exhaustive. The remote API can rate-limit or be unavailable; it is never called by the offline mission and is not used as validated scientific evidence automatically. Literature output remains locally archived and clearly marked `CANDIDATE_REFERENCE_NOT_YET_EVALUATED`.

### Command Center v0.4

The offline dashboard now includes `04 / Missions`, showing only content-integrity-checked actual multi-asset mission runs (asset, measured Brier deltas, descriptive confidence interval and scientific admission gate). **Zero** confirmed scientific discoveries remains the default; nothing represents a live 24/7 agent or production trading authority.

### Hard scientific and financial limits

The v0.4 mission is **not** a self-running server, automatic hypothesis selection engine, confirmatory trial, novelty proof or profit-generation system. Automatic funding and paid OpenRouter usage are not enabled. The existing v0.3 text-only scientist panel remains a separately consented CLI command. VETO trading, strategy, risk and admission engines are untouched.

Real historical sequence-complete L2 archives and an independently verified external holdout remain prerequisites for direct E1 research. The alternative E1a OHLCV/taker-flow proxy is not equivalent to L2 replenishment. All questions proposed by agents remain unverified until manually registered, reviewed and tested with an appropriately frozen protocol.

### Validation

```bash
PYTHONPATH=services/veto_intelligence:. python -m unittest discover \
  -s research/financial_frontier_lab/tests -p 'test_*.py' -v
```

**GitHub Actions currently fails at workflow startup (zero jobs)**, unrelated to a passing Python test suite. A green GitHub CI status must not be claimed until it executes. Any numerical experiment on already-viewed data remains exploratory even if diagnostics are positive.
