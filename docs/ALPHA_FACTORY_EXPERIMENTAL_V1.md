# VETO Alpha Factory — experimental division, V0.1

**Owner:** Margaryan Labs · **Mode:** offline strategy research · **Date:** 2026-10-10

## Where to open it

Authenticated VETO app → **Tools & system → Learn → Alpha Factory · Experimental**.
Route: \`/alpha-factory\`. This is an additive component of the EXISTING
\`margaryanlabs/decision-command\` repository, not a replacement for
Financial Frontier, existing Model Governance, Edge Lab or any trading bot.

## Actually implemented

- Premium, responsive, RU/EN private research workbench; desktop/mobile.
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

The UI is not a running cloud agent. It does **not** claim continuous
research, production coverage, live exchange observations or predictive alpha.
No new backend service, cron, API key, Supabase tables or order route is
activated by this experiment.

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
Alpha Factory Intake [UNIMPLEMENTED]
   ↓ point-in-time data provenance + deterministic test plans
Candidate Registry [V0.1: nine static candidate specs only]
   ↓ purged walk-forward, untouched OOS, realistic cost model (future)
Strategy Arena [V0.1: client-side offline evaluation]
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
