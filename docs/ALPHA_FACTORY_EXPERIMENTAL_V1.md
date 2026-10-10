# VETO Alpha Factory — experimental division, V0.3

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
