# VETO Alpha Factory — experimental division, V0.7

**Owner:** Margaryan Labs · **Mode:** historical research with read-only public data · **Date:** 2026-10-10

## Where to open it

VETO app → **Alpha Factory · Experimental** in public guest navigation, or
**Tools & system → Learn** when signed in. This is a **read-only, local
experiment** and does not require authentication; it never exposes private
VETO account, bot, model-governance or portfolio views.
Route: \`/alpha-factory\`. This is an additive component of the EXISTING
\`margaryanlabs/decision-command\` repository, not a replacement for
Financial Frontier, existing Model Governance, Edge Lab or any trading bot.

## Actually implemented

- Premium, responsive, RU/EN guest-accessible research workbench; desktop/mobile.
- User-uploaded chronological OHLC CSV, validated locally, at most 10k rows.
- Optional deterministic **synthetic** example (clearly labeled as not market data).
- Nine fixed candidate models (3 trends, 3 breakouts, 3 mean-reversion).
- Explicit one-bar signal lag: exposure for close[i-1] → close[i] is
  calculated using data available no later than close[i-2].
- 60/20/20 time split. Validation only in the second segment; the final
  20% is **not evaluated or used for ranking**, leaving a separate holdout
  for a future blinded evaluation.
- Simulated directional returns, estimated turnover fees, full exit fee,
  maximum equity drawdown, position entries and mean absolute peer correlation.
- CSV SHA-256 fingerprint on upload; manual evidence JSON export.
- Explicit zero capital authority, zero exchange connectors, zero autonomous
  strategy promotion, no UI fabrication of real market achievements.
- Tests for invalid CSV, reproducibility, sealed holdout integrity, cost drag,
  no early future-peeking and insufficient-sample state.

## Running

\`\`\`sh
npm ci
node scripts/generate-route-tree.mjs
npm run typecheck
node --experimental-strip-types --test tests/alpha-factory.test.mjs
npm run build
\`\`\`

The UI is not a continuously running cloud agent. A separate **proposed** GitHub
Actions workflow now supports one bounded public Kraken BTC/USD hourly
research snapshot per scheduled day, with a manual dispatch option. It will
only run after the workflow lands on `main` and if GitHub Actions can start.
The snapshots use actual public spot OHLC with strict continuity/freshness
and omit the uncommitted candle, but they are retrospective tests, NOT
forward paper trading. The scheduled workflow is NOT proof of a live feed,
production coverage, predictive alpha or profitable execution. No API keys,
Supabase tables, order routes or private VETO controls are changed.

## Scientific limitations

These prespecified examples are for studying instrumentation, not proof of
alpha. The development segment is a reserved portion of data, **not** a
calibration or parameter-fitting step in V0.1. The validation segment has
already been exposed by the dashboard, so selecting a model repeatedly on
that segment would introduce selection bias. Simply adding more candidates
magnifies multiple-testing risk.

The cost assumption is one configurable bps value per unit of gross turnover,
not a realized execution model. Even for uploaded real candles, funding,
borrow rates for synthetic shorts, market impact, tick size, spread dynamics,
fill probabilities, timestamps of order entry and liquidations are not modeled.
There is no statistical significance or portfolio promotion calculation.
Correlations reflect *validation bar return correlation*, not robust
independent-alpha evidence.

No recommendation, order execution, broker permission or risk budget can flow
from this page to VETO. All outputs remain research artifacts.

## Intended eventual architecture

\`\`\`text
Financial Frontier / AI Research Laboratory
   ↓ signed, reviewed hypothesis manifest (future integration)
Alpha Factory Intake [manual untrusted JSON review only]
   ↓ point-in-time data provenance + deterministic test plans
Candidate Registry [V0.1: nine static candidate specs only]
   ↓ purged walk-forward, untouched OOS, realistic cost model (future)
Strategy Arena [V0.3: local evaluation of verified hourly Kraken or CSV]
   ↓ FDR, dependence / regime / drift review (future)
Governance Approval [UNCONNECTED, separate human authority]
   ↓ private account/portfolio risk gates [NOT AUTOMATIC]
VETO Decision + Execution [UNCHANGED, NO AUTHORITY GRANTED]
   ↓ immutable observations/outcomes [future feedback integration]
Financial Frontier
\`\`\`

### Input contract for a future lab bridge

The \`research/alpha-factory/hypothesis-intake.schema.json\` documents the
minimum required manifest. It is an **interface proposal**, not a feed or
an executable strategy loader. A hypothesis must carry an immutable content
hash, named dataset lineage, as-of time, timestamp availability, falsification
criteria and non-executable experiment specification. Neither a language
model's prose nor a high score grants capital access.

### Before autonomous experimental operation

1. Discover and audit the currently active Research Laboratory and Financial
   Frontier sources. Build a **read-only** intake adapter; never ingest
   arbitrary generated Python or JavaScript into a production worker.
2. Add versioned strategies and point-in-time feature dataset manifests in a
   separate research database and object store, with data access rights.
3. Replace this small browser model with separate reproducible backend
   experiments using purged/embargoed walk-forward, strong baselines, correct
   financing/capacity/latency costs, dependence-aware selection, false
   discovery correction and untouched validation.
4. Run bounded scheduled or queue-driven **paper/shadow** experiments and log
   machine-verifiable failures (with compute budgets, kill switches, dedup
   and audit retention). Monitoring must not be marketed as currently live
   before deployment is verified.
5. Only permit reviewed research outputs to request existing VETO
   governance consideration. Respect VETO institutional trade-admission,
   portfolio firewall and the separate execution authorization.
6. Review exchange risk, the legal basis for brokerage/advisory services,
   capacity, data licenses and infrastructure spending before real capital.

**Non-negotiable invariant:** Research data never authorizes trades.


## V0.2 — Observed research snapshots and safe laboratory intake

Added without joining existing production background loops:

- \`src/lib/alpha-factory-automation.ts\`: validated point-in-time hourly
  public Kraken OHLC response; rejects malformed, stale, discontinuous, or
  unfinished candles. Retrospective research snapshots, not a strategy bot.
- \`scripts/alpha-factory-snapshot.mjs\`: one-shot read-only public HTTP
  acquisition, complete closed candles, SHA-256 fingerprint, nine candidate
  observational report with cost sensitivity and an editable scientific
  Markdown briefing. Retained only as a **private CI artifact**.
- \`.github/workflows/alpha-factory-observed-research.yml\`: scheduled once
  per day at approximately 05:24 UTC and manually dispatchable **only after
  merge to the default branch**. GitHub scheduled workflows can be delayed,
  skipped or fail to start. No automatic external notifications are created.
  All changes remain in the PR until explicitly merged.
- \`src/lib/alpha-factory-frontier-bridge.ts\`: accepts a user-uploaded
  proposed-next-question JSON envelope from Financial Frontier Lab PR #449.
  Imported content is labeled **UNVERIFIED LOCAL PROPOSAL**, cannot execute
  source code and cannot automatically produce trading strategies.
- Explicit RU/EN UI for research intake; source validation is NOT scientific
  approval, and local upload is NOT direct ongoing lab synchronization.
- Dedicated tests and prebuild gate for integrity/authority; deploy preview
  must complete before code can be considered releasable.

### Snapshot command

\`\`\`sh
node --experimental-strip-types --test tests/alpha-factory.test.mjs \
  tests/alpha-factory-automation.test.mjs \
  tests/alpha-factory-frontier-bridge.test.mjs
node --experimental-strip-types scripts/alpha-factory-snapshot.mjs
\`\`\`

The second command performs a real read-only HTTPS request to Kraken;
it intentionally fails closed if the venue is unavailable or returns a gap.
No synthetic fallback is permitted in that worker.

### Operating costs and research boundaries

GitHub-hosted workflow execution and artifact storage can count against
organization billing; inspect quotas before enabling/relying on cadence.
Artifacts are retained for 21 days in this version. The resulting daily
reports overlap heavily (rolling ~30-day market windows). They **cannot**
be summed, compounded or interpreted as daily or monthly investment P&L.
There is still no forward paper-accounting ledger, external holdout,
experiment registry database, formal false-discovery control, scientific
source authentication, or user-approved production admission.

Future work requires durable append-only storage and scientific review
before any automatic promotion. The first real bridge must authenticate
independently reviewed lab artifacts; do not treat unsigned uploaded JSON
as permission to train or trade.


## V0.3 — One-click public market data in the guest interface

The experiment page can obtain **actual public Kraken BTC/USD spot hourly
OHLC**, no API keys, login, account linking or money required. This is not
a trade signal or a market-data monitoring service; data is fetched on user
request. A public, fixed-destination GET server endpoint:
\`/api/alpha-factory/market-snapshot\` calls Kraken, validates format/venue
symbol, timestamps, prices, continuity, freshness and complete candles,
drops the exchange's **always-uncommitted latest candle**, then computes a
SHA-256 content fingerprint. Data is bounded to at most 720 candle rows.
The UI validates the response chronology, age and SHA-256 again before
scoring the nine fixed candidate strategies locally in the browser.

UI gives data source, observation timestamp (UTC), latest closed hourly
bar, content fingerprint, and immediately runs the local research arena
on successful observation. Errors stay visible and **never substitute
synthetic candles**. The demo is still explicit and fictional.

This is a *historical* 60/20/20 study, where the last 20% stays sealed.
It does not establish an independent OOS discovery, forward performance,
profitable alpha, exchange fill realism or a paper track record. HTTPS
server-side access and format validation do not establish statistical
validity or perfect market provenance.

Test with \`npm run test:alpha-factory\`, then \`npm run build\`.
Local upload stays in-browser. Only pressing **Load observed market data**
initiates a read-only request through VETO's own server and Kraken. A
runtime smoke test of the upstream public API is necessary in addition
to the successful Vercel preview build. Do not describe the scheduled
snapshot as active until the workflow is merged and GitHub Actions works.


## V0.4 — bounded parameter-grid evolution + local prospective reference journal

- **156 fixed candidate variations**, namely 56 EMA trend variants, 16
  breakout variants, 84 z-score reversion variants. This is a *parameter
  grid*, **not 156 AI discoveries**. No arbitrary code generation, newly
  trained ML, hyperparameter tuning after seeing validation, scientific
  novelty claim, or trading strategy optimization by an LLM.
- Chronological **development-only** candidate screen (first 60%).
  Starts at index 132 to establish a conservative warm-up. Transparent
  heuristic: development return minus 0.8×maximum drawdown minus 0.03×turnover,
  with a minimum of three entries and a 60% max drawdown exclusion.
  These factors are chosen design defaults, **not validated scientific
  thresholds**. At most **six** candidates (two per family) are selected
  before opening any validation data. Validation is then observed for the
  locked shortlist only. No model is promoted. The last 20% is never
  accessed by the grid evaluator.
- Scientific warnings explicitly state selection bias, dependent
  hypotheses and lack of multiple-testing correction, actual fills,
  spread/impact/capacity, significant edge or evidence of profitability.
- **Locally stored prospective reference journal.** After loading real,
  current Kraken market data and screening the grid, a user may manually
  lock the *development-chosen* top model's LONG/SHORT/WAIT research
  stance for the next hour. The user must lock the stance **after** the
  reference candle closes but **before** the next candle closes;
  backdating and post-hoc forecasts are rejected. Next fresh Kraken
  observation may settle it only after the target candle is closed,
  provided source reference prices still match. Replays never overwrite
  previously settled observations.
- The journal is stored in the **browser's localStorage**, so records can
  be changed, lost or independently created. Export JSON is supported.
  This is **not immutable/audited storage**, **not a real paper broker**,
  **not a verified track record**, **not executions**, **not P&L**.
  An observed reference percentage assumes close-to-close reference
  pricing with fixed per-turnover friction and cannot reflect practical
  tradability or true fees. Real fill timestamps and order books are
  absent.
- No autonomous recurring prospective forecasts, cash ledger, capital
  allocations, broker, account permissions or trading orders have been
  enabled. V0.2's scheduled read-only snapshot workflow is still a
  proposal, not a running continuous paper-trading system.
- The grid is available for chronologically valid real or synthetic
  candles of **500–2,000 rows** without silently truncating an input.
  Prospective journal issuance is permitted ONLY for the specifically
  validated public Kraken source, never for demo/CSV.
- Run \`npm run test:alpha-factory\` to verify chronological separation,
  future-only settlement, rejection of forged journal records,
  source integrity, guest access and research-only permissions. Public
  Vercel preview builds test the code; only manual runtime smoke tests
  can verify the actual Kraken endpoint.

### Next production-grade milestone, not implemented

An isolated durable, append-only research database with signed experiment
manifests and event lineage; a real paper market-fill simulator with bid/ask,
order book, financing, latency and capacity models; a prospective scheduler
with source freshness monitoring and storage costs; independent asset/venue
replication; and false-discovery-rate + regime robustness review. Integrate
only through an intentionally separate, explicitly reviewed science
governance boundary. Never connect this UI or localStorage directly to
VETO execution permission.


## V0.5 — Research Memory: real private database table and independent receipt chain

**Applied to the existing VETO production Supabase Postgres database on
2026-10-10; this schema change has already happened.** The app/UI code
remains in draft PR #452 and must not be mistaken for a production release.

Database: \`veto.alpha_factory_research_memory\` (private, existing veto
schema). This is an **isolated ledger inside the existing VETO database**,
not a separately billed Supabase project or independently controlled
archive. The ledger does not mutate existing VETO datasets, model
governance, worker jobs, bots, orders or capital authority.

### Schema guarantees / limitations

- Only existing internal \`veto_worker\` and
  \`veto_intelligence_runtime\` research roles have explicit read/append
  policies. No \`anon\` or \`authenticated\` grants.
- Database-assigned sequential numbers per research stream under an
  advisory transaction lock, deterministic SHA-256 receipts bound to the
  previous row hash and a unique idempotency key.
- A database trigger rejects UPDATE and DELETE and the check constraints
  enforce \`RESEARCH_ONLY\`, \`allows_execution=false\` and
  \`allows_promotion=false\`. RLS forced. A DB owner with superuser-like
  powers can still rewrite schema/data: **this is tamper-evident, not an
  immutable blockchain, independent third-party attestation or cryptographic
  signature**. PostgreSQL external audit backups remain future work.
- Event kinds distinguish hypotheses, dataset observations, experiments,
  negative controls, adversarial reviews, forward references/outcomes,
  falsifications, unavailable sources, replication reviews.
- The existing VETO platform already has
  \`veto.experiment_registry\`, \`veto.research_snapshots\` and
  \`veto.research_candidates\`. This new ledger is explicitly limited to
  Alpha Factory *scientific audit receipts* and must not replace those
  existing model decision/governance datasets.

### Real database verification

Two **infrastructure-only** receipts were inserted under
\`alpha-factory.infrastructure\`, with sequential index 1 and 2. Their
hashes were independently recomputed by SQL and the previous-hash link
matched; the mutation trigger was exercised and blocked UPDATE/DELETE.
Both grant zero execution/production promotion authority.

**This is NOT proof of actual market experiments, profitable research,
forward paper-trading, continuous autonomous operation, or an active
production connection between the website and the database.** Do not
show two setup receipts as two independent tests, discoveries or alpha.

### Server-side ingestion path

\`services/veto_intelligence/veto_intelligence/alpha_factory_memory.py\`

The Python bridge accepts an **unsigned, explicitly exploratory** research
report JSON, rejects any claim of execution/trade authority, stores a bounded
summary of the nine prespecified strategies without leaking full curves,
idempotently inserts into the private event chain and can independently
verify DB hash integrity.

\`\`\`sh
cd services/veto_intelligence
pip install -e '.[test]'
pytest tests/test_alpha_factory_memory.py

# Operator-only, server-side, with a limited-privilege database role:
# export VETO_ALPHA_RESEARCH_DATABASE_URL='[REDACTED private DB URL]'
python -m veto_intelligence.alpha_factory_memory \
  --verify-stream alpha-factory.infrastructure

# After a genuine public Kraken snapshot has been written by the
# one-shot snapshot runner (not from the synthetic/demo UI):
python -m veto_intelligence.alpha_factory_memory \
  --report ../../.alpha-factory-output/research-report.json
\`\`\`

Never place any database DSN or role/service secret in the browser,
public repository, Vercel public environment variables or research exports.

A **secret-gated optional GitHub Actions step** is included in the draft
research workflow: it writes a compact scientific report only if
\`VETO_ALPHA_RESEARCH_DATABASE_URL\` is configured as a private repo
Actions secret and a valid workflow run actually completes. There is
currently **no proof** that the secret is configured or that GitHub Actions
can start. No unattended ingestion is claimed.

The public Alpha Factory UI shows a truthful **Research Memory** status
panel: isolated DB infrastructure exists; real durable pipeline and
private-to-UI integration remain unconnected. Browser-local journal data
does not auto-upload to Postgres.

Next: connect a dedicated restricted credential to a controlled research
worker, observe a real ingestion end-to-end, enable independent backtest
replication, add external object-store receipt backups and sign evidence,
then only much later consider governance admission. Never conflate Alpha
Factory memory with VETO execution authority.


## V0.6 — Existing VETO evidence bridge and 156-variant worker integration

On 2026-10-10 an **actual read-only aggregate inventory** of the existing
VETO production database was independently queried through connected
Supabase and inserted as receipt sequence **3** in
\`alpha-factory.infrastructure\`; the first two receipts were only
database provisioning events. This third receipt is a **real data inventory,
not a completed Alpha Factory experiment**.

The frozen, verified as-of **2026-10-10 11:24:58 UTC** values:

| Existing source category | Observed rows |
| --- | ---: |
| \`veto.backtest_runs\` completed historical test records | **9,086** |
| \`admission-v0.2\` historical records | 6,009 |
| \`admission-v0.3-empirical-edge\` historical records | 3,077 |
| \`veto.research_candidates\` | **18** |
| Candidate status \`RESEARCH_HOLD\` | 17 |
| Candidate status \`RESEARCH_ELIGIBLE\` | 1 |
| \`veto.experiment_registry\` | 0 |
| \`veto.research_snapshots\` | 0 |
| \`veto.paper_execution_fills\` | 0 |
| \`veto.shadow_enrollments\` | 0 |

**Critical:** 9,086 backtest records are often overlapping rolling windows,
NOT 9,086 independent experiments, actual orders, unique strategies or
profitable simulations. The \`RESEARCH_ELIGIBLE\` flag is NOT proof of
out-of-sample profitability. The zero modeled fills are zero **in that
specific existing VETO table as of this observation**, not a claim that
no external trading ever took place.

Receipt \`row_sha256\`:
\`ccfaa37c657ca2c44be2e504b955400c3b12cd087d8abe5e1b5cc24d5b94e957\`.
The previous receipt hash was checked and the new record was appended,
without mutation to old events. The inventory source SQL, explicitly
**not** a migration or continuous feed, is preserved in
\`research/alpha-factory/veto-existing-dataset-baseline.sql\`.
The public page now presents these metrics as a **frozen, dated,
aggregate-only** evidence chart, not a live count.

\`services/veto_intelligence/veto_intelligence/alpha_factory_dataset_bridge.py\`
provides a reproducible, restricted-credential read-only query over
these known existing tables. It can append a new idempotent
\`DATASET_OBSERVED\` receipt when the counts/watermarks genuinely change,
but only if the optional private DB credential and a successful runner
are available. It does not access private strategy code or research
features. Its aggregate manifest hash is **not** a SHA-256 of raw
market-data rows and must never be marketed as one.

\`scripts/alpha-factory-snapshot.mjs\` now runs **both** the nine fixed
reference candidates and the independent 156-variant *development-only*
screen after reading valid real Kraken data; the report includes a
locked shortlist chosen before validation, unscored final holdout,
per-candidate validation descriptions and strong scientific disclaimers.
The Python private memory import adapter validates these invariants
before accepting a compact summary. The runner has still NOT been
observed executing end-to-end on Kraken in production.

The staged GitHub workflow now:
1. Runs Node scientific-boundary tests.
2. Runs Python research-memory and dataset-bridge tests.
3. Optionally inventories existing VETO data into private research
   memory if an operator-provided limited-privilege DB secret exists.
4. Acquires public Kraken hourly BTC/USD candles; fails closed on
   upstream errors or missing data.
5. Screens nine fixed and 156 parameter-grid candidates, with no
   trade execution and no opening of the final holdout.
6. Optionally persists the resulting non-authoritative research receipt
   in Postgres; exports a private CI artifact.

**Not running yet:** The workflow remains in draft PR #452, cannot run
on the default branch until merged, and there have been GitHub Actions
startup failures. The required dedicated server-only secret is not
confirmed. Vercel successful preview builds do not validate that
GitHub Actions can schedule or that Kraken is presently reachable.

Follow-on science requirements: signed independent data provenance,
purged rolling multi-asset validation, capacity/fill modelling,
multiple-testing corrections, data licensing review, an independently
anchored tamper-evident audit log, real prospective event-time evidence
and an operator-reviewed, isolated paper ledger.

**Non-negotiable: no recorded research event can initiate VETO trades.**


## V0.7 — First completed, reproducible real-data research cycle (AF-A001)

**Actually executed** against the existing VETO Supabase production database,
not against fictional candles or a new Kraken download. This is a
**research-methodology / admission-coverage audit**, not a trading-strategy
discovery, live fill verification, or independent profitability evidence.

The isolated private stream \`alpha-factory.empirical-a001\` now has four
cryptographically chained **tamper-evident database receipts**:

1. \`HYPOTHESIS_PROPOSED\` before the fixed analysis cutoff
   (recorded 2026-10-10 12:23:42 UTC). The hypothesis was NOT
   fully blind because one recent example had already been inspected.
2. \`EXPERIMENT_REPORTED\` (12:25:49 UTC) with the observed primary
   threshold test and v0.2 negative-control baseline.
3. \`ADVERSARIAL_REVIEW\` (12:26:24 UTC) identifying why counts
   cannot establish independent profits, cause, bot downtime or
   risk-policy defects.
4. \`REPLICATION_REVIEW\` (12:33:04 UTC) containing a separate,
   **post-hoc** 12,000-record historical replay diagnosis.

The original three-event infrastructure ledger \`alpha-factory.infrastructure\`
is unchanged. All **seven** receipts were independently rehashed
from the database fields by SQL; there were zero broken row hashes or
predecessor links. A DB superuser/owner could still rewrite history:
external WORM archive / independent signed attestation is not implemented.

### Primary AF-A001 evidence

Between the existing \`veto.backtest_runs\` reports for model
\`admission-v0.3-empirical-edge\` before 12:25 UTC:

- **3,085/3,085** historical completed backtest reports have no
  ENTER observations and majority WAIT; **3,085/3,085** reported
  \`INSUFFICIENT_ENTER_SAMPLE\`; verdict \`WATCH\`.
- Pre-registered descriptive rule (80% for both) was met, but the
  cohort is **not independent** (median immediately-adjacent window
  overlap **88.7%**, with **99.74%** of adjacent windows overlapping
  at least 50%).
- The v0.2 comparison set has **6,009/6,009** zero-ENTER reports,
  but only **3,782/6,009 (62.94%)** WAIT-majority; **6,007** were
  DISQUALIFIED. Median adjacent window overlap: **92.9%**.
- This is NOT proof that the VETO live bot is broken or that its
  trading admission thresholds should be loosened. It shows a
  measurable **research entry-coverage gap** in these stored
  historical report cohorts.

Secondary, post-hoc analysis of the latest **12,000** v0.3 replay
snapshots before the cutoff found **11,964 WAIT / 36 VETO /
0 ENTER**; all 12,000 historical scores were below the
current code's default threshold **64**, but actual historic policy
values may differ. Reason codes: **6,407** edge below cost/risk
hurdle; **5,593** no forecast edge observed (and incomplete independent
evidence); **1,308** degraded market data. Reasons overlap; they
are NOT established exclusive causal mechanisms. Mean observed
coverage was **79.04%**.

The complete report, reproducible fixed read-only SQL, exact receipt
hashes, scientific caveats and proposed next tests are committed at:
- \`research/alpha-factory/AF-A001-report-20261010.md\`
- \`research/alpha-factory/AF-A001-wait-dominance.sql\`

**Important reproduction fix:** SQL needs \`100.0 * count(...)\`
rather than \`100 * count(...)\` to prevent Postgres integer
division truncation; this was corrected and the committed query
re-executed to confirm 62.94%, 99.74% and 99.97%.

The guest Alpha Factory workbench has a visual empirical finding section
and a clearly marked separate post-hoc diagnostic, with evidence chain
SHA-256 references, and displays no private individual replay rows.

### Actual CI evidence

GitHub API investigation of the last 40 repository workflow runs
(2026-10-10) shows **all** \`startup_failure\`, including \`main\`,
Alpha Factory, Financial Frontier and Paper Lab branches. Example run
\`38052553606\` has **zero jobs**; this failure occurred before any
test scripts or research worker could execute. This is **repository/
Actions orchestration-level**, not yet evidence of any individual
test failing or a build-code fix that can resolve it. Vercel preview
builds operate independently and cannot substitute for a verified
scheduled GitHub Actions run.

The hosted environment and Actions billing/permissions must be checked
by the repository owner or operator. Until restored and reviewed
**no unattended job, real Kraken ingestion or automatic private
memory append from GitHub Actions is proven to be running**.


## V0.7–V0.8 — A001 investigation, A002 replication and safe research watch

### A001 (exploratory retrospective, October 10, 2026)

Private database stream \`alpha-factory.empirical-a001\` records a
*proposed* hypothesis, real historical report analysis, adversarial review
and a post-hoc 12k replay diagnostic. Those events form a SHA-256-linked,
private database audit trail, but are **not independently attested**.

Observed historical \`veto.backtest_runs\` report versions at
2026-10-10 12:25:00 UTC cutoff:
- **v0.3**: 3,085 historical report rows; all 3,085 report zero
  \`ENTER\` sample and WAIT-majority outcome. Model walk-forward verdict
  \`WATCH\` across all inspected v0.3 report rows.
- **v0.2**: 6,009 historical report rows; zero \`ENTER\` samples across
  report rows, but only 3,782 / 6,009 are WAIT-majority. 6,007 verdicts
  were \`DISQUALIFIED\`. This is a descriptive version comparison, **not a
  randomized negative control**.
- A 12,000-row bounded replay sample of v0.3 had 11,964 WAIT, 36 VETO,
  zero ENTER, all scores below the **current default** admission score
  threshold 64. 6,407 rows carried
  \`EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE\`, 5,593
  \`FORECAST_EDGE_UNOBSERVED\`, 5,593
  \`INCOMPLETE_INDEPENDENT_EVIDENCE\`, and 1,308
  \`DEGRADED_MARKET_DATA\`. Reasons can overlap.
- One earlier example had been inspected before formal preregistration;
  do not claim a blinded test, statistical p-value or trading outage.
- The original default \`AdmissionPolicy.min_admission_score=64\` is code
  context; it is **not proof** each historical run used the same
  effective policy.

### A002 (fixed post-cutoff but ALREADY HISTORICAL window)

Before querying a different replay slice, a second research hypothesis
was registered under \`alpha-factory.empirical-a002\` at
**2026-10-10 15:42:58 UTC**. The data existed earlier, so this is
pre-analysis recorded, **NOT prospective financial prediction**.

Fixed, bounded query:
\`research/alpha-factory/AF-A002-postcutoff-replay.sql\`.
It covers replay \`created_at\` AND \`event_ts\` within
[2026-10-10 12:40, 15:30) UTC for v0.3, reading **at most 15,000 newest
rows**, with a one-row truncation sentinel.

Observed:
- \`potential_truncation=true\` — earlier records in the range
  were NOT included in the sample.
- 15,000 / 15,000 returned rows have WAIT (zero ENTER, zero VETO).
- All 15,000 report score below the code-default threshold 64;
  max score 56.9, mean 46.027.
- 7,572 marked forecast unobserved; 7,428 marked insufficient net edge
  after risk/friction. Another 2,022 marked degraded data.
- Exact sampled event range: 2026-10-10 13:18:03 to 15:29:59 UTC.
- Repeated event-time buckets are graphically displayed but are
  **not independent samples**, and no causal explanation is claimed.

Private-memory receipts for A002: hypothesis (seq 1), result (seq 2),
adversarial review (seq 3); all block trades/promotions.

### Research-only rolling coverage watchdog

New \`services/veto_intelligence/veto_intelligence/alpha_factory_admission_watch.py\`
defines an independent, bounded research scan of the last **three fully
closed UTC hours** of *both* replay event time and row creation time.
It scans at most 10,000 latest VETO v0.3 replay rows plus one sentinel
to mark truncation. No rows -> \`NO_DATA_IN_WINDOW\`; low count ->
\`INSUFFICIENT_EVIDENCE\`; capped result -> \`CAPPED_*\`; descriptive
low-actionability -> \`LOW_ACTIONABILITY_RESEARCH_REVIEW\`, never
automatic live policy changes.

**Manual smoke test against the real DB only, not an autonomous job:**
window [2026-10-10 12:00, 15:00) UTC, 10,000 sampled rows, capped,
all 10,000 WAIT and below code default score 64; 5,106 forecast-edge
unobserved, 4,894 below cost/risk hurdle. Receipt inserted as A002
\`REPLICATION_REVIEW\`, explicit
\`execution_mode=MANUAL_SQL_SMOKE_ONLY_NOT_SCHEDULED_RUN\`.

Scheduled workflow integration is **staged in draft PR #452** only.
The Python monitor runs when a controlled GitHub Actions runner is
available AND \`VETO_ALPHA_RESEARCH_DATABASE_URL\` is set as a private
least-privileged server-only secret. Both remain unverified. No currently
running 24/7 watcher, alerts, capital authority, exposure limit changes
or forced trade recommendations have been enabled.

The monitor records a scientific-research RECEIPT to
\`alpha-factory.admission-coverage-watch\`, with authority NONE and
idempotent fingerprint of a bounded aggregate. It does not retrieve
individual users, raw live secrets or exchange account credentials and
cannot mutate underlying VETO replay facts.

Test: \`PYTHONPATH=services/veto_intelligence python -m pytest -q
services/veto_intelligence/tests/test_alpha_factory_admission_watch.py\`.
Run only with a dedicated, least-privileged database URL. The weekly or
daily workflow's scheduled frequency is not evidence of hourly operation.
A dedicated always-on scheduler would require a separate cost, security
and evidence review.

Do NOT market any of the above as a profitable alpha discovery, validated
broker paper executions, or proof that VETO's existing admission limits
should be relaxed. The constructive finding is instead **a repeatable,
measurable research coverage bottleneck** requiring source provenance
and policy lineage investigation.


## V0.9 / A003: score calculation verified against historical VETO replay

The hypothesis was registered in the private scientific event chain on
2026-10-10 17:44:44 UTC before executing the frozen historical slice query,
but previous A001/A002 results were known. **Not blind or prospective.**

Source: `veto.admission_replay_snapshots`, v0.3, event+creation times
[2026-10-10 15:30, 17:30) UTC, capped to 12,000 most recent rows;
**truncation confirmed**. Result: 11,994 WAIT, 6 VETO, zero ENTER.
All 12,000 scores below the current code-default 64 (maximum 57.05,
median 46.30, mean 45.802; mean stored confidence 0.4283).
Current code score formula reconstructed from stored evidence factors within
0.15 point for all 12,000 rows: mean absolute error 0.0027, max 0.01.
Histogram (20–30 / 30–40 / 40–50 / 50–60) =
1 / 1,199 / 9,029 / 1,771.

Second **distinct, bounded** 1,000-row drilldown covers [17:15,17:30)
UTC: 500 long + 500 short candidate evaluations, only 500 distinct
symbol/times spanning 10 symbols. Signed mean directional factors cancel,
but mean **absolute** directional pressure is 7.033; average liquidity
penalty 10.641; mean unattenuated score 39.359, maximum 60.12;
observed mean score 45.223 and maximum 54.48. The data are strongly
dependent and are NOT completed independent trades.

Reproduce: `research/alpha-factory/AF-A003-score-mechanism.sql` and
`research/alpha-factory/AF-A003-directional-pair-check.sql`.
A larger full-factor query separately timed out and is explicitly
marked unverified. Private A003 journal receipts hypothesis/result/review
were saved with SHA-256 linkage, entirely research-only.

**Boundary:** Matching a historical score calculation demonstrates that
the arithmetic in inspected code corresponds to stored values; it does
NOT prove profitable signals, a malfunctioning bot, bad admission policy,
historical effective threshold, statistically independent replication,
or a causal forecast problem. No live risk gates were lowered, no
orders executed, no production app merged, no hourly scheduler activated.


## V0.10 / AF-A004 — genuine observed forecast-availability and edge audit

AF-A004 hypothesis was registered into private VETO research memory on
2026-10-10 at 18:02:46 UTC **before** this fixed slice was queried,
but after historical labels were generated. This is a **pre-analysis
registered retrospective investigation, not a prospective experiment**.

Fixed read-only query:
`research/alpha-factory/AF-A004-forecast-edge-quality.sql`:
v0.3 `veto.admission_replay_snapshots` records whose event_ts AND
created_at fall inside [2026-10-10 17:35, 17:55) UTC; cap 12,000
latest records plus sentinel. Actual count **2,152**, **NOT
TRUNCATED**, comprising 1,076 unique symbol/time events (paired LONG
and SHORT) over 10 symbols.

Primary results: 2,148 WAIT, 4 VETO, zero ENTER;
1,232 forecasts available, 920 unavailable with
`NO_MATCHING_HISTORY`. 1,716 forward outcome labels resolved;
**966 forecasts both available and resolved**.

Crucially, **0/966 of those 966 forecasts cleared the actual
code's signed GROSS edge versus required-edge hurdle**, and 966/966
failed it. The originally registered hypothesis used a stricter
net-edge-versus-gross hurdle comparison; both comparisons report
failure in this sample, but only gross-versus-required matches
`admission.py`. This discrepancy is disclosed and is NOT a reason
to relax the gate.

Among 966 available/resolved historical candidate rows:
mean predicted directional edge **-1.5899 bps**, mean observed
directional gross result **0 bps** (paired LONG/SHORT arithmetic),
mean estimated cost **0.7284 bps**, mean hypothetical
directional outcome after assumed cost **-0.7284 bps**,
454/966 candidate rows had positive modelled after-cost outcomes.
Candidate rows are not independent events.

A deliberately **POST-HOC**, non-preregistered secondary diagnostic:
`research/alpha-factory/AF-A004-paired-forecast-check.sql`,
pairs LONG/SHORT by exact symbol/event_ts, and selects the side with
higher STORED directional forecast ONLY AS AN ILLUSTRATIVE REPLAY.
There are 616 event pairs with both forecasts available and outcomes
resolved; 275 chose LONG, 341 SHORT, 0 ties. Mean hypothetical
after-cost outcome **+0.3156 bps** (287/616 positive), but the
fixed SHORT comparator had **+1.7807 bps** in the same bearish
slice, so the chosen forecast UNDERPERFORMED this trivial
comparator. The four five-minute blocks were
+0.0359 / -0.6124 / +0.4056 / +1.4595 bps:
the simulated advantage is not stable. This is not a real paper
trade, nor proof of tradable alpha or statistical significance.

A signed event-time manifest of EXACTLY WHICH training facts and
cache version was available at each forecast event is NOT present in
these research records. The current repository's empirical
forecast cache draws on `veto.admission_edge_training_facts`
with prior matured outcomes as intended, but observing the code
and persisted output is not point-in-time independent attestation
for each row. Possible training-window overlap must be investigated
before prospective scientific claims.

A004 private SHA chain receipts:
- hypothesis: `31631ec23e38f2d550acc4d331faa80a59381b317f76911e75e9b935e3f8ae8e`
- actual historical result: `d5005fae5ffadabe1cf8345bd6a34b993be9f07a4e11ee6cb03bfaebffbf924b`
- posthoc adversarial review: `abca2146f7852f831afdfe073606fcd60edfe5ee8fe47646e34da35cc25272ac`

**Next scientific milestone:** lock a prospective forecast snapshot while
the outcome label is STILL UNRESOLVED, with a point-in-time training
manifest, then wait for genuinely later resolution and compare against
trivial fixed directions and costs on unique symbol/timestamp events.
No historical replay selection is permitted to be published as a
validated prospective trading track record.

**Production trading, model promotion, portfolio and admission rules
remain unchanged.** The preview UI remains in draft PR #452.


## V0.11 / AF-P001: the first **genuinely pre-outcome** locked VETO research reference

On **October 10, 2026 at 18:15:42 UTC**, the fixed research hypothesis
and exact future reconciliation rule were appended to the **existing PRIVATE**
VETO research ledger (`alpha-factory.prospective-p001`), before any source
reference was chosen. On **October 10, 2026 at 18:15:59.961 UTC**,
a single PostgreSQL statement atomically selected and froze **eight**
fresh replay candidate rows (four distinct asset/time events, LONG and SHORT
for each), while both `forward_return_bps` and `resolved_at` were NULL.
The reference contains no bank, user, account, trade or portfolio identifiers.

Private audit:
- preregistration chain hash:
  `ffebb2189687f6d469ff5a64be8fea7d12c9d2d68b152e10264dbc513b899f7c`;
- frozen source receipt hash:
  `c4768bda93bfa85c54f3c46ed7d7ff837e74d8540f169134a1a7b8d4917d79f3`;
- exact bounded eight-row source manifest hash:
  `c691aaddee4ab9e1b4da67efa1e49f6938e12b8bc19334f5c27738cfeecf98ba`.

Frozen source references are PRIVATE in the append-only RLS-protected
research memory; only safe aggregate counts and receipt hashes are exposed
in `src/lib/alpha-factory-prospective-p001.ts` and the responsive
**11 / Scientific Method · P001** frontend area. Public users cannot see
private identifiers. This is the first record in this series whose
future labels were **truly not available when the record was frozen**.

Strict scientific limitations:
- This is an **eight-candidate / four-event technical pilot**, NOT an
  adequately powered statistically independent market edge experiment.
- Model forecast training-cache provenance has NOT been independently
  attested as of each candidate prediction. The source record is
  time-frozen, but its original forecasting model is not externally audited.
- Frozen LONG and SHORT proposals refer to the same underlying market
  outcomes, so they count as FOUR events, not eight independent samples.
- Existing production bot, order authority, model promotion, risk gates,
  capital and client data have NOT been modified.
- Simulated future labels and assumed costs, when later available, are
  **counterfactuals only**, NOT independently verified live paper fills.

Reproduce the fixed 90-second source-lock selection protocol with
`research/alpha-factory/AF-P001-lock-unresolved.sql` (idempotency guard;
already executed once) and the **read-only** maturity/source verification
in `research/alpha-factory/AF-P001-evaluate-matured.sql`.

### Controlled follow-up worker (staged, not scheduled)

`services/veto_intelligence/veto_intelligence/alpha_factory_prospective_p001.py`
reads the exact locked replay IDs, verifies the existing private
append-only SHA chain, verifies original input fields against the frozen
reference, checks source forward-label resolution **after capture**,
requires at least 300 seconds elapsed, checks paired labels agree on the
same market event, and preserves abstentions when a forecast was unavailable.
Only after every source row passes does it append a **FORWARD_OUTCOME**
research receipt with explicit `alpha_validated=false`,
`actual_trading_fills=0`, no execution authority, fixed-long/fixed-short
comparators and no statistically significant conclusion.

Missing labels, premature time, drifted source fields, manipulated
predictions, disagreeing paired returns and duplicate source IDs all
fail closed or remain **PENDING**. A manual, opt-in GitHub Actions workflow,
`.github/workflows/alpha-factory-p001-manual.yml`, is STAGED within
this unmerged draft PR. It will not run until the workflow is present in
main AND the owner provisions the private least-privilege
`VETO_ALPHA_RESEARCH_DATABASE_URL` server secret and GitHub Actions starts.

The initial read-only status check as of
**2026-10-10 18:19:54 UTC** showed the exact original eight source
rows, all with labels still pending. This is the truthful outcome:
**no future-return comparison had been reported at that time**.
Later read-only checks are not a guarantee that the source worker has
resolved any labels. Do NOT substitute fake outcomes or infer profit.

For tests:
`PYTHONPATH=services/veto_intelligence python -m pytest -q
services/veto_intelligence/tests/test_alpha_factory_prospective_p001.py`
and `npm run test:alpha-factory`. The existing preview build validates
the frontend; GitHub scheduled workflow and private Python DB-access
remain separate integration checks, not automatically validated by Vercel.

This remains a DRAFT branch; main merge conflicts and staging restrictions
must be resolved before public production release or running ongoing
research. The database's additive private research receipts are real.


### First fully resolved P001 outcome — observed AFTER source capture

At **2026-10-10 18:26:20.727 UTC**, source labels for all **eight**
frozen candidate rows were found in the original private VETO replay
table. All eight `resolved_at` timestamps were **after** the
pre-label source capture at 18:15:59.961 UTC, the source candidate
fields matched their frozen source identifiers, and >300 seconds had
elapsed. The read-only,
`research/alpha-factory/AF-P001-evaluate-matured.sql` query returned
`ready_for_scientific_readout=true` with 8/8 later labels and
4/4 exact original asset/time pairs. No replacements or reselection.

All FOUR frozen pairwise forecasts had selected SHORT; there were
0 LONG selections and 0 ties. On these exact four future source
outcomes, modelled (not executed) mean after-assumed-cost results:
- Frozen higher-forecast direction: **-10.69563 bps**
- Fixed LONG comparator on the same four events: **+9.14267 bps**
- Fixed SHORT comparator: **-10.69563 bps**
- Positive modeled chosen-direction outcomes: **0 / 4**

This is a **negative tiny-sample observation**, NOT proof the model
fails long-term, NOT independently audited trade fills or profit, and
NOT a test of statistical significance. The sample is exceptionally
small and LONG/SHORT candidates are paired on the same market events.
The forecasting cache training lineage for each snapshot remains
unattested. There is no automatic trading or policy authority.

A separate private `FORWARD_OUTCOME` receipt was appended as event
#21 / stream sequence 3 with source-integrity and >=300-second
maturity checks derived from the original frozen reference. Receipt
SHA-256:
`409f41cdb2e593feb7b99930cbd5f1cc77f4ad65950d1bfcefc51618a32ce189`.
The 3-event hash chain was rechecked: row hashes and previous links
**both verified true**.

The operator's SQL receipt used the idempotency key
`AF-P001-FORWARD-OUTCOME-20261010`. The manual Python reconciler now
recognizes this already-committed real receipt and reports it without
appending an inconsistent duplicate event. This avoids falsely counting
a single source cohort as multiple independent replications.

V0.11 public preview has a clearly labeled negative historical
source-label comparison: signed divergent modelled-bps bars,
0/4 positive chosen directions, 8/8 later source labels and receipt
hash. It does not disclose private replay row IDs or claim a
profitability statistic.

**Next:** preregister and continuously accumulate a much larger number
of genuinely point-in-time, source-frozen events across independent
dates and regimes; implement forecast-training snapshot attestation and
future-label censoring; compare in advance against simple baselines.
It would be scientific misconduct to tune an ENTER threshold or switch
forecasts to LONG on this observed outcome and then call it validation.


**Additional independence check:** the original frozen 8 rows represented
four distinct symbols / asset-time events, but their event timestamps span
only **1.810 seconds**. The four source events share essentially the
same market moment; even counting them as four economically independent
episodes is unjustified. The observed model-negative versus LONG-positive
comparison is therefore **a one-moment multi-asset pilot**, not evidence
about model quality across dates or regimes.


## V0.12 / AF-P002 — PREDECLARED time-separated episode collection

The P001 forward pilot locked genuine prediction references before
outcome labels existed, then found an **adverse** observed subsequent
result. Crucially, its four asset/time events all occurred within
**1.810 seconds**, so they were NOT independent market experiments.

**P002 fixes the sampling design instead of loosening any risk gate.**
A new protocol was deposited in VETO's private append-only research
memory at **2026-10-10 18:49:07.947 UTC**, BEFORE P002's first replay
references were chosen. Its exact protocol hash is:
`469cb32c31737aee7de2cb639e781ad646c8dd29239af3c0c12aeab09415bc6d`.

### Predeclared sampling protocol

- At most **ONE asset/time event per SIX-HOUR UTC slot**; slot starts
  00:00, 06:00, 12:00, 18:00 UTC.
- Fixed asset rotation, starting 2026-10-10 18:00 UTC:
  BTC, ETH, SOL, BNB, XRP, DOGE, AVAX, LINK, AAVE, SUI, repeat.
  This predetermined choice is NOT based on known edge, eventual return
  or post-hoc fit.
- Atomic read-and-insert: find the most recent two-sided LONG/SHORT
  replay event for the predetermined symbol with event and creation
  timestamps in the preceding 90 seconds, both source forward
  returns and `resolved_at` still NULL. Reject incomplete pairs.
  The ONE selected pair and its score, costs, forecasts, method/version,
  event timestamps and source IDs are frozen into the private journal in
  the SAME SQL statement as receipt creation. Unique slot idempotency
  prohibits adding a second opportunistic snapshot.
- Capture only during the registered slot's FIRST UTC HOUR. Late
  scheduled workflow runs result in NO capture rather than backfilled
  historical selections. Missing source events remain missing.
- Later comparisons must use the SAME exact replay IDs, verify
  unmodified source scores, costs and forecasts, and require
  source `resolved_at > captured_at`, matching paired price returns,
  and at least **600 seconds** after capture. Missing labels remain pending.
- The only permitted choice is the frozen direction with higher
  available `directional_edge_bps`, else **ABSTAIN**. Compare after
  assumed costs to predeclared fixed LONG and fixed SHORT. No
  retrospective side switching, model promotion, orders or capital.
- A minimum of **28 calendar days** and **20 time-separated resolved
  slots** is a minimum *collection milestone*, not proof of a valid
  model or an invitation to deploy capital. Point-in-time *training
  cache* lineage remains UNATTESTED; no α / statistical significance
  claims are allowed on that basis alone.

### Actual first point-in-time source lock — real DB

At **2026-10-10 18:49:36.313 UTC**,
`research/alpha-factory/AF-P002-lock-six-hour-slot.sql` successfully
created private memory event #23 (P002 stream sequence 2), freezing
a single **BTC** asset/time event (2 rows: LONG and SHORT). At capture
both future labels were NULL. The source receipt hash is
`e3141610d428334d550aa314b42d94ba0309b029fe26b831b4a5b59338f33810`,
and the manifest fingerprint is
`92a5c9a5ce49ec5a064790dd91bec181889c4dc43dc2a1658ad81af1f53f5018`.
This is a REAL source observation, not synthetic test data.
Future outcome labels were still absent at a read-only source check
on **2026-10-10 18:54:10 UTC**. Do not claim that a future result or
statistical signal is known unless the source follow-up verifies it.

### Implementation staged on draft PR #452

- `services/veto_intelligence/veto_intelligence/alpha_factory_prospective_p002.py`:
  fixed-query controlled capture, read-only exact-source reconciliation
  of older slots, maturity checks and private append-only outcome receipts;
  fail-closed on future-dated or altered labels or contradictory paired
  price movements. No public data or trading permissions.
- `services/veto_intelligence/tests/test_alpha_factory_prospective_p002.py`:
  no-lookahead, six-hour rotation, abstain, drift, source missing,
  paired data and future-label tests.
- `.github/workflows/alpha-factory-p002-episodic.yml`:
  opt-in scheduled **4x/day** GitHub Actions research worker at UTC
  00:11/06:11/12:11/18:11; limited-privilege
  `VETO_ALPHA_RESEARCH_DATABASE_URL` secret required. The runner can
  miss a slot if GitHub is late. Workflow does NOT run from draft PR,
  and it is not yet active.
- `src/lib/alpha-factory-prospective-p002.ts` and the
  `12 / Chronological Research Protocol` premium UI show the real
  first source receipt, the future planned slots (labelled dormant),
  scientific quality gates and appropriate negative/null states.
  Private replay IDs are not published.
- `tests/alpha-factory-prospective-p002.test.mjs` added to frontend
  build guard. Vercel preview build does not execute private Python
  follow-up tests or demonstrate scheduled GitHub Actions activity.

The previous V0.11 P001 negative result remains unchanged and must not
be generalized. All previous A001-A004 audits remain exploratory and
source frozen; all existing VETO trade/portfolio policies remain intact.

**Release blocker:** PR #452 is an unmerged DRAFT and is NOT mergeable
with concurrent main until conflicts are resolved. Do not merge it
blindly with other VETO UI, bot, or paper-trading work. A controlled
reviewed merge and a verified private research-only secret are
prerequisites for genuine recurring collection.


### First P002 future-labeled BTC episode — October 10, 2026

After BTC source capture on **2026-10-10 18:49:36 UTC**, both previously
unresolved source future labels matured. At **18:59:45 UTC**, after the
precommitted 600-second minimum, fixed SQL verified both original
replay identifiers and unchanged frozen source scores, directions,
forecast details and assumed costs.

The original forecast chose LONG. Subsequent hypothetical outcomes
after frozen assumed costs: **selected LONG -1.00690 bps**,
**fixed LONG -1.00690 bps**, **fixed SHORT +0.29430 bps**.
One BTC market event; the chosen forecast was worse than a basic
fixed-direction comparator. These are NOT executed trades or profit.

A strictly gated private research `FORWARD_OUTCOME` receipt was
inserted as event **#24** / P002 sequence 3, SHA-256:
`310409fbd9915e58a98e4351c91aa75a45625b3db8d538d1bccb554317935853`.

Reproduction: `research/alpha-factory/AF-P002-first-slot-evaluate.sql`
and `research/alpha-factory/AF-P002-first-slot-record-matured.sql`.
No P002 further slots have been automatically captured; the scheduled
workflow is still dormant on draft PR #452. One negative event cannot
establish predictive validity, statistical significance, incorrect risk
policy or live trading performance.


## V0.13 / A005: training-fact temporal provenance and observational dependence

A005 hypothesis preregistered into real **private** VETO research memory
on **2026-10-10 19:50:04 UTC** before its fixed source SQL was executed.
The frozen `research/alpha-factory/AF-A005-training-fact-temporal-integrity.sql`
reads **the latest 4,000** rows plus a sentinel from
`veto.admission_edge_training_facts`, model
`admission-v0.3-empirical-edge`. `truncated=true`: the result DOES NOT
describe the complete training history.

### Real observed training-source facts

- **4,000** fact rows = **2,000 LONG + 2,000 SHORT** signed market
  references, spanning **2,000 unique symbol + event timestamp pairs**
  across **10 assets**.
- All **2,000** pairs had exactly one LONG and one SHORT, with signed
  historical gross bps values cancelling precisely (this is expected
  directional symmetry, NOT by itself a forecast double-count bug).
- Those 2,000 symbol/time observations occupy **80 distinct
  asset + five-minute time groups**, and only **8 distinct five-minute
  UTC market periods**. These counts are DIFFERENT GROUPING GRAINS,
  not a statistical effective-sample-size calculation and NOT eight
  independent experiments. The source window spans roughly 19:07–19:42
  UTC October 10, 2026.
- Invalid temporal source facts observed:
  **0** resolutions preceding source event; **0** materializations
  preceding resolution; **0** materializations preceding source event;
  **0** missing resolution timestamps; **0** missing materializations.
- Label delay after source event: mean **462.7 sec**, median
  **464.6 sec**, 95th percentile **605.3 sec**. The median delay
  between label resolution and training fact materialization is
  **0.0 sec**, because the facts were materialized alongside or just
  after the resolved label.
- Primary *source-timing* hypothesis passed in THIS bounded sample;
  **it does NOT prove that exact historical forecast input cache
  was point-in-time genuine.** Source facts can have correct dates while
  downstream backtesting or caching leaks future information.
- The model forecaster groups facts by direction and market regime,
  so opposite-direction observations need NOT inflate the sample count
  within a direction-specific bucket. A005 does not identify or allege
  a confirmed admission-forecaster implementation bug.

### Next required engineering control

Store a source training-cache fingerprint at the moment a forecast is
generated, including the training query version, model/cache version,
max `source_resolved_at`, max `materialized_at`, bounded fact count,
source event horizon, and a reproducible SHA-256 digest. Freeze it with
the forecast before future outcome labels resolve. Later audit exact
training materialization and whether the result was available before
forecast time. Without this **forecast-specific, time-attested source
manifest**, neither A005 nor P002 may claim validated forecasting alpha.

Private A005 hash-chain receipts (registered hypothesis, observed
source-fact test, and independent adversarial caveat):
- `31d1f450c45aba0cb7ea856fbe2ea20a5a200d8bd1eed5a0ed55620f0ad74ae3`
- `88fbe16a6da912edeaef757ab2a0a7878d50213160770b4202ce403df4992b3a`
- `a866c1be9803113c69f1eef4546d114ba609f7fa3b59ebb4cacc5a2d29728788`

The public guest `13 / Source-Training Provenance` section displays
the observed grouping hierarchy and green *source-timestamp* checks,
but displays the UNATTESTED cache warning. Private replay identifiers
and training rows remain private. No orders, live risk edits, automatic
model promotion or financial performance claim resulted.

### Deployment remains gated

PR #452 is still draft and not mergeable because other concurrent
VETO developments changed main. The research P002 GitHub Actions
schedule is staged, not activated, and needs both a reviewed
default-branch release and an explicitly provided limited-privilege
research DB secret. Vercel frontend READY preview does not mean Python
workflow or live research is running.


### Separate low-conflict release lane created

To avoid merging the large conflicting Alpha Factory/Academy/frontend
changes solely to start private pre-label data collection, an
**independent, clean-base draft PR #520** was created:
`feature/alpha-factory-p002-operator-isolated` → `main`.
It contains the narrow research-only P002 worker, source-lock SQL,
unit tests, and the ONLY scheduled six-hour workflow to be released
after approval. The overlapping P002 workflow in THIS main feature
branch (PR #452) was intentionally changed to **manual dispatch only**
so merging both branches will not launch two duplicate cron observers.

**Important GitHub Actions blocker:** on the isolated PR, actual run
**38081731112** completed with `startup_failure`, empty workflow
name and **zero jobs** (no runner/test execution); isolated PR remains
DRAFT. Root cause UNCONFIRMED; the owner must inspect GitHub Actions
settings, billing/payment authorization and repository/account workflow
registration, then escalate to GitHub Support if needed. See
`docs/AF-P002-GITHUB-ACTIONS-STARTUP-BLOCKER.md` in PR #520.

The secret-free Python PR test workflow has been committed, but
`startup_failure` means tests are **NOT yet independently executed in
GitHub Actions**. Vercel's frontend build cannot substitute for that.

The V0.13 source audit and PR #520 are both substantive progress,
but **ongoing six-hour collection is NOT running yet**. No automatic
Alpha discovery or profitable trading was activated.


## V0.14 / Real DB-native research scheduling — ACTIVE, first P002 scheduled run pending confirmation

GitHub Actions in this VETO repo returned two `startup_failure`
runs with zero jobs, so relying on Actions to capture source
snapshots would silently miss important six-hour market windows.

The EXISTING Supabase production database **already has pg_cron 1.6.4
installed**, with timezone GMT. On **2026-10-10 at 20:18 UTC**,
two **REAL ENABLED scheduled jobs** were independently checked:

| ID | Job | Schedule UTC | Command SHA256 |
| --- | --- | --- | --- |
| 3 | `veto-alpha-p002-capture` | `11 0,6,12,18 * * *` | `52315983e727c153efb8720acddc10eb2487d65f5b1a4b6146de2f07f046213e` |
| 4 | `veto-alpha-p002-mature` | `31 * * * *` | `965ca0d4972494233f294744e1593b28a80c4e1ce9d2e7b4f41cdd14bdca614c` |

**These jobs are already installed and active; they are NOT code-only
draft workflows.** The first query executes the exact previously
preregistered deterministic P002 atomic source capture:
`research/alpha-factory/AF-P002-lock-six-hour-slot.sql`.

The second executes a bounded source-preserving *exact frozen source ID*
outcome verifier and appends at most one future-outcome receipt per
hour after both source labels resolve strictly after original capture
and >=600 seconds have elapsed. Executable source:
`research/alpha-factory/AF-P002-db-native-matured-outcomes.sql`
in clean, isolated PR #520. Neither script has trading commands,
portfolio, order routing, exchange keys, model promotion or risk
threshold modifications.

To verify that pg_cron actually executes background jobs, a TEMPORARY
`* * * * *` **harmless** `select 1` job ran successfully as
`runid=86`, `status=succeeded`, at **2026-10-10 20:21 UTC**.
The temporary job #5 was then **UNSCHEDULED**, confirmed true.

This proves the **database scheduler worker executes**, but it
does **not** yet prove the two science jobs have completed an actual
scheduled capture or future-label result. Their status is
**ACTIVE CONFIGURED, FIRST SCIENCE-RUN UNCONFIRMED** until run details
and additional research memory receipts are observed.

Importantly the SQL jobs currently run as `postgres` (fixed,
non-user-controlled statements in a private schema); the narrow
research-only database role intended for GitHub Actions is NOT
the identity of these database-owned cron jobs. This is a privilege
limitation to review before long-term hardening. No frontend client
receives any secret or source replay identifier.

To avoid duplicate collection, the overlapping GitHub Actions P002
schedules in both PR #452 and PR #520 have been changed to
**MANUAL-ONLY**; only DB-native pg_cron is the scheduled P002 collector.
The independent source-provenance worker remains draft-only in
PR #521. It adds a SHA-256 digest of exactly loaded model AGGREGATE
buckets, but is NOT merged or running and does NOT prove full
point-in-time raw training inputs.

The user-facing responsive V0.14 timeline indicates the two
installed database schedules, the real successful database scheduler
smoke, and the separately unconfirmed status of the first actual
new scheduled scientific observation. Database research receipts are
append-only; no production trading configuration changed.


### V0.14 extended pg_cron proof — actual scheduled execution of exact science SQL

Two temporary one-minute pg_cron jobs ran the SAME byte-for-byte
database command text as intended research jobs #3 and #4:

- #6 / run **90** / **2026-10-10 20:25 UTC**: P002 pre-outcome
  capture SQL, `status=succeeded`, `0 rows`;
- #7 / run **92** / **2026-10-10 20:25 UTC**: matured-outcome
  reconciliation SQL, `status=succeeded`, `0 rows`.

Both temporary duplicates were IMMEDIATELY UNSCHEDULED, confirmed
`true`; a subsequent `cron.job` listing showed ONLY fixed permanent
research jobs #3 and #4 remain ACTIVE. Zero rows were the correct
outcome because the temporary test did not fall inside a registered
six-hour source capture hour and the original BTC P002 forward label
was already recorded.

This proves the exact SQL can run under **real pg_cron worker
permissions**, not only as an operator SQL editor query. It is still
distinct from witnessing job #3 or #4's own FIRST regular tick at its
registered schedule, and it has not produced a new independent source
episode. No trading or portfolio state changed; private P002 still has
the same three original receipts.
