# VETO Financial Decision Intelligence — staged integration plan
**2026-11-10 · DRAFT IMPLEMENTATION · NOT A PRODUCTION RELEASE**

## Architecture decision
VETO Charts remains the low-friction market terminal and research workbench. VETO
Intelligence remains the institutionally governed source of decision, risk,
counterfactual, market-state, model, outcome and data-quality evidence. The same
repository already contains both systems. Do not duplicate the Python decision
authority in TypeScript or expose the institutional DB to the public browser.

`Charts → typed, read-only projection API → versioned Intelligence models`

No direct frontend access to ClickHouse raw tables, Supabase service credentials,
exchange private keys or execution RPCs. Different Supabase projects are already
used for the consumer Paper Bot and institutional VETO. Preserve that boundary.

## In this review branch — actual code, no release assertion

### Charts
- `src/domain/veto-proof-desk.ts`: independently computes descriptive
  matched-window strategy-minus-BUY_HOLD differences from the existing V113
  historical model. Exact interval, fold dates and candle counts must match or
  all relative results are withheld. No model is approved for real trading.
- `src/components/charts/veto-charts-v113-validation-panel.tsx`: adds
  PROOF DESK comparison to historical Strategy Validation; never compares
  historical P&L to actual forward Paper Bot.
- `src/components/charts/veto-charts-context-panel.tsx`: exposes the
  existing historical module behind a user-opened Research accordion.
  No market requests occur before the user presses the existing Run button.
- UI follows existing burgundy/graphite visual tokens and stacks on mobile.
- `tests/veto-proof-desk-v118.test.mjs`: paired-control, source rejection,
  misaligned folds, no authority, and future-only decision-twin checks.

### Decision research bridge
- `src/domain/veto-decision-twin.ts` and the existing
  `veto-charts-v72-decision-passport.tsx`: compare a *frozen observed market
  direction* with subsequent four-bar market movement, opposite direction and
  a flat/no-exposure 0% reference. This is **not** a hypothetical trade P&L:
  no entry fills, stops, costs, funding or sizing are modeled here. Without a
  clean, future-only outcome there is NO twin result.
- V72 passport state is ephemeral and explicitly NOT a signed persistent
  institutional decision; do not market this as customer performance history.

### Intelligence, offline-only
- `services/veto_intelligence/veto_intelligence/research_trial_protocol.py`:
  deterministic manifest and exact-cadence paired forward-window reviewer.
  No DB calls or public publishing. Digest is reproducibility metadata, NOT
  independent trusted-time attestation. Complete output stays descriptive.
- `services/veto_intelligence/tests/test_research_trial_protocol.py`: reject
  future leakage, gaps, duplicates, expired/pre-window declarations, altered
  hashes and accidental promotion.
- Reuse existing production-grade `decision_evidence_passport.py`,
  `counterfactual_simulation.py`, `research_experiment.py`,
  `locked_comparison.py`, `model_passport.py` and `strategy_sample_status.py`.
  Those modules are not reimplemented or wired into consumer order admission.

## V119 extension — cross-system Paper Proof Gate (implemented in this PR)
- No new database schema, credentials, migrations, or third-party data feed.
- Existing V115 owner/public Paper evidence (full sample and coverage) is paired
  **only for the same run ID and visibility scope** with existing V117
  same-database SHA-256 integrity status.
- `src/domain/veto-paper-proof-gate.ts` has 10 explicit status gates:
  identity, source freshness, 30-day observation window, 100 closed
  virtual trades, 95% minute coverage, server research sample policy,
  in-DB chain health, evaluator versioning, external attestation and
  real-execution representativeness.
- Any audit payload mismatch or chain break overrides favorable performance.
  Missing and unversioned events are reported, never replaced with fake proof.
- This gate appears inside the existing V117 Paper Audit component, reached
  from the V115 Paper Evidence screen for public and owner-scoped bots.
- **Access limitation:** existing V117 audit RPC checks `auth.uid()` even on
  public observer runs. Without an authenticated session the Proof Gate must
  remain `EVIDENCE_MISSING`; it cannot pretend an anonymous audit passed.
  A separate guest-safe, public-only projection requires its own security review
  and hostile owner/private-run isolation tests before public activation.
- `tests/veto-paper-proof-gate-v119.test.mjs` covers missing/mismatched
  identities, corrupted links, quantitative thresholds, stale feed, old
  evaluator records and the invariant `eligible_for_real_trading=false`.
- This is a RESEARCH diagnostic. It is not a pre-registered trial, not an
  independently anchored record, not actual exchange PnL and not an
  authorization to change the live-trading lock.
- V119 has not been certified by a successful full build or Chromium QA.

### Existing persisted facilities discovered after the initial roadmap
- The repository ALREADY has an isolated `db/migrations/20261105_v210_chart_prospective_memory.sql`
  for prospective chart receipts, a server-owned `/api/charts-memory` endpoint
  with an explicit write flag, and future outcome evaluation. Reuse and audit
  these instead of creating a second personal Memory ledger.
- The paper subsystem already has
  `supabase/migrations/20261110192000_veto_chart_paper_v117_audit_chain.sql`
  and a read-only `veto_chart_paper_audit_status` RPC. V119 simply combines
  available V115 and V117 data; it does not claim a durable new registry.
- Future independent third-party checkpointing, signed publication and an
  externally trusted pre-commit timestamp are still NOT implemented.

## V120 extension — owner-scoped Decision Memory review (implemented in this PR)

**Existing service reused; not a new database or institutional Intelligence API.**
- The current `/api/charts-memory` GET already authenticates users and reads
  verified, immutable prospective receipts from the same Supabase project as
  the session. It caps the response to the newest **20 owner receipts**.
- The GET response now includes an additional `review` projection derived
  server-side by `src/domain/veto-decision-memory-review.ts`.
- `VetoChartsProspectiveMemory` independently recomputes the result from
  the same owner-scoped records before display; if data is corrupt,
  duplicated, partially assessed, or the projection differs, it hides all
  statistics and reports unavailability. It never silently treats a missing
  outcome as a success, return or model win.
- V120 summary distinguishes `EMPTY`, `PENDING` and `DESCRIPTIVE`,
  with explicit counts for conditional triggers, invalidation before or after
  trigger, untriggered hypotheses, ranges held/broken, and censored records.
- No annualized returns, win rate, confidence score, P&L, trading advice,
  public visibility or full-history claim. An observed market condition
  is NOT an executed trade. SHA strings in JSON are metadata, not an
  independently verified third-party timestamp.
- `tests/veto-decision-memory-review-v120.test.mjs` covers capped history,
  missing/duplicate/alien outcomes, partial reviews, pending-only receipts,
  neutral-vs-directional rule consistency and unchanged owner auth.
- UI is placed inside **Charts → Memory → Prospective Memory**, with compact
  muted-burgundy mobile cards and a deeper drill-down.

### Planned, NOT implemented: the Intelligence read-model bridge
- Define a versioned, individually authorized owner-scoped `decision-evidence`
  projection from the institutional engine, with strict tenant filtering,
  time provenance, source quality, and corrected/withheld outcome lifecycle.
- Add explicit mapping between a consumer chart receipt and an institutional
  decision ID only after both sides prove a compatible identity, time clock,
  method version and market identifier. Do NOT equate client observations
  with institutional decisions by symbol and timestamp alone.
- A read-only bridge must never expose privileged ClickHouse queries,
  service-role secrets or raw client journals. Separate consent/revocation
  and cross-account adversarial access tests are required.

## V121 extension — PUBLIC Intelligence Evidence Bridge (implemented in this PR)

This is the **first public-read-only bridge**, NOT access to institutional private
decisions, portfolio holdings, account identity, analyst traces or an execution
API. It reuses the already established `/api/veto-public-readout?symbol=`
with its allowlisted public model views and existing read backpressure.

- `src/domain/veto-charts-v121-intelligence-evidence.ts`: strict decoder
  refuses unsupported/mismatched symbols, fabricated authorization, invalid
  source schema, stale or future-dated timestamps, implausible quality/safety
  scores, untrusted reason strings or internal mismatches. Outputs only
  model state, data quality, public risk status and observation timestamps.
- Crucially, **never** projects `publishedModelAdmissions` or any
  `ENTER_LONG`, `ENTER_SHORT`, forecast confidence, estimated edge,
  user identifier or strategy execution capability into Charts. A published
  worker `READY` is not a trade instruction or proof of live suitability.
- `src/components/charts/veto-charts-v121-evidence-bridge.tsx`: explicit
  user-click read; no background polling, no exchange key, no third-party
  fetch URL, no private Supabase query, request-abort and identity reset
  on symbol/replay changes, 20-second client-side snapshot expiry.
- Integrated behind existing Charts **Research** space as a lazily loaded
  isolated component. Replay cannot request today's readout or attach
  observations to historical candles.
- `tests/veto-charts-v121-intelligence-evidence.test.mjs` covers
  unsupported symbols, stale clock, safety veto, model output leakage,
  malicious snippets, response capability escalation and user-click
  wiring. Script `test:charts-intelligence-bridge-v121` also runs existing
  `veto-public-readout.test.mjs`. The V91 Charts release QA includes V121.
- Entire implementation is **read only** and reuses guest-safe public models.
  Does not change guest grants, RLS, database schema, process credentials,
  billing, order placement or live-capital admission. Data-source
  commercial rights and end-to-end live browser availability still require QA.

### Still needed for institutional-private integration (NOT implemented)
- Canonical principal/tenant ID mapping and consent across Charts and
  Intelligence, signed/provenance-bound decision IDs, time-scoped scopes and
  per-owner independently enforced access checks in server handlers.
- Third-party trusted-time anchoring for registered trials; stable
  cross-project read projection with full revocation and deletion handling.
- Threat model and adversarial tests: IDOR/cross-tenant, guessed IDs,
  replay/corrected decisions, fake freshness, source/clock divergence.
- No new read grant for private `decision_memory` or raw ClickHouse.

## V122 extension — authenticated single-receipt evidence passport (implemented in PR)

This slice adds an **actual owner-scoped, READ-ONLY API** backed by the already
existing VETO Charts prospective memory. It is NOT a private institutional
Intelligence engine endpoint; that cross-tenant identity boundary remains
intentionally disconnected.

- `GET /api/charts-decision-evidence?receiptId=<UUID>` requires a verified
  Supabase session on the existing Charts authentication project. Unknown or
  foreign receipt IDs both return HTTP 404. Multiple, extra or malformed
  query parameters are rejected. No POST, admin key or arbitrary RPC path.
- All responses include `Cache-Control: private, no-store`,
  `Vary: Authorization`, `Referrer-Policy: no-referrer` and no raw owner ID.
- `readOwnedChartDecisionEvidence` in the existing server-only memory module
  applies **both** exact `owner_id` and `receipt_id` database predicates.
  It reconstructs and recomputes the original receipt/source hashes rather
  than trusting an incoming browser hash or client-provided market value.
- Where stored future outcomes exist, the server requires a complete
  hypothesis set and checks its exact 12 future closed-bar timestamps,
  modeled OHLC bounds, same future-bar SHA across hypotheses and recomputes
  the conditional outcome from the *original frozen hypothesis*. Any
  inconsistency returns an unavailable response, not a success score.
- `src/domain/veto-charts-v122-evidence-passport.ts` validates the
  **private owner-only API response** again and strips unknown properties.
- `src/components/charts/veto-charts-v122-evidence-passport.tsx` is a lazy,
  explicitly opened receipt-level inspector within Charts → Market Memory,
  with source labels, timestamps, SHA-256 checksums, conditions and later
  observations. Requests are aborted on unmount/session transition.
- The parent Market Memory now invalidates in-flight responses and clears
  sensitive displays on account changes. A same-account re-read is required
  for each new session.
- `tests/veto-charts-v122-decision-evidence.test.mjs` verifies schema,
  negative authorization, partial-outcome rejection, absence of trading
  commands, same-owner DB filters and the UI identity lifecycle.
- No new Supabase grants, tables, RLS policy, paid entitlements, real capital
  orders or changes to the chart writer rollout flag.

### Proof boundary
A server-verified SHA-256 and re-executed historical conditional rule are
**internal consistency checks**, NOT independently trusted timestamping,
external price/feed attestation, profits, calibration or execution permission.
The passport intentionally reports
`institutionalLink.state="NOT_CONNECTED"`,
`independentlyAttested=false`, `tradingReturnsMeasured=false`,
`authorizesTrade=false` at every stage.

### Production acceptance gate
```sh
npm ci
npm run test:charts-decision-evidence-v122
npm run test:charts-memory
npm run typecheck:charts
npm run build:charts-render
```
Then perform hostile cross-account access tests (two logged-in accounts),
forged JWT, expired JWT, guessed receipt UUID, logout during a fetch,
historical source tampering, partial outcomes and a real mobile-browser run.
GitHub Actions and Vercel QA currently fail before these can be certified.

## V123 — production preflight and two-account security gates (implemented in PR)

The connected **Charts** Supabase project is ACTIVE_HEALTHY but the two
prospective Market Memory tables are absent as of the 2026-11-10 UTC
inspection. The separate institutional Intelligence production project
reported `PAUSING`. This is a **release blocker**, not a code-only task.

- No SQL migration was applied. New fail-closed `MEMORY_NOT_READY` status
  prevents a missing table/service environment from looking like a
  successfully empty decision archive.
- Browser Market Memory and V122 Passport now display a clear setup-needed
  state after an authenticated server response. No fabricated records.
- V122 auth listener now binds BEFORE the asynchronous token request;
  a subsequent account switch aborts and clears the private passport.
- Pure classifier test: 19 local Node assertion cases passed. Full repo
  testing, React mounting and browser QA are still **NOT** verified.
- Added `qa:charts-owner-isolation-v123`, a strictly READ-ONLY two-account
  security acceptance script. It requires supplied staging QA tokens and
  one genuine owner receipt. It fails rather than skips when fixtures
  are absent or the endpoint is unavailable.
- Live read-only SQL inspected security-definer SQL, grants and table
  presence; do not automatically weaken current table RLS to fix warnings.
- See `docs/VETO_CHARTS_V123_PRODUCTION_PREFLIGHT_20261111.md` for
  observed data, exact blockers, owner checklist, advisor URLs and
  explicit acceptance requirements.

**No production mutation, real trades, cross-account permission grant,
new RLS policy or payment activation has been made by V123.**

## Capability placement / gates

| Stage | User-facing Charts | Internal Intelligence | Owner gate |
| --- | --- | --- | --- |
| P0 source clarity | Source receipts, L2/CVD, evidence veto | Provider health, gaps, lineage | Real-time source, rate limit & licensing |
| P0 decision proof | Research Passport; observed Twin | Decision Passport, immutable evidence | Confirm exact predecision source SHA + trusted UTC |
| P0 strategies | Costed V113 historical validation vs passive control | Walk-forward, adjusted benchmarks, lookahead protections | Full CI + real browser checks |
| P1 forward trial | Public Paper readout *only if backed by durable data* | Prepared protocol, trusted-time commit, paired evidence | Auth/RLS, append-only records, independent clock |
| P1 paper risk | Risk state, pause, journal, observer | Paper independent engine, fill/model reconciliation | Two-account hostile RPC test + supervisor heartbeat |
| P1 memory | Opt-in personal journal + outcome follow-up | Owner-scoped evidence ledger and corrections | Consent, retention, export, deletion |
| P2 market regimes | Simple observable regime and 'WAIT' rationale | Cross-venue multi-timeframe regime engine | Versioning, calibration and drift monitor |
| P2 macro / on-chain | Selected verified highlights | Licensed vendor adapters, alternative data plane | Cost and commercial data rights |
| P3 real capital | Locked until external compliance & reliability | Separate execution authorization, exchange vault | Legal, KYC if required, revocation, reconciliation |
| P3 HFT | Do NOT market HFT performance | Offline microstructure/queue research | Dedicated latency & exchange terms |

## The next six build slices

### Slice 1 — release/technical correctness
- Build against exact new branch SHA; verify install, TS, research suite,
  browser at 360/390/768/1440 and Galaxy Fold, OTP real inbox, and all existing
  paper-control security gates.
- Do **not** move institutional VETO `main`, run SQL migrations or promote the
  standalone V109 RC until its existing prerelease gates are green.

### Slice 2 — publishable trial registry (NOT implemented here)
- Create an append-only, server-owned research trial ledger and audit records:
  immutable `trial_id`, protocol digest, precommitted UTC registration, source
  rights, status changes, complete account-independent return stream, invalidation,
  funding/fees/slippage and signed publication projection.
- Client receives published, redacted read-only snapshot with source links.
- No public INSERT or paper worker promotion rights.
- Paired benchmark must have same market, window, strategy version, costs,
  source health and exact timestamps. Declare multiple-testing correction and
  non-independence explicitly. A complete paper result is NOT a live guarantee.

### Slice 3 — Intelligence projection contract
- Versioned, tenant-safe read APIs for `decision_passport`, outcome and
  `counterfactual`; forbid privileged DB calls from Charts. Preserve status
  separation: source gap ≠ bearish forecast, observation ≠ decision.
- Provenance IDs, decision horizon, confidence calibration and data age visible.
- Avoid exporting personally identifiable journals to public pages.

### Slice 4 — strategy research improvement
- Frozen preregistered hypothesis IDs; purge/embargo walk-forward; realistic
  fees, spreads, funding, queue impact and venue-specific latency. Preserve
  failed trials, use out-of-time and cross-regime cohorts.
- Review trend-following/vol-scaled, breakout+flow, range reversion and funding
  basis as separate families. Do not invent winning strategy scores.
- Reconcile server paper receipt with model and orderbook evidence; prohibit
  paper profitability claims when incomplete.

### Slice 5 — product/UX
- Compact Passport on the chart; detailed proof in secondary inspector.
- Personal decision journal with explicit opt-in and safe account boundaries.
- Progressive detail instead of rendering Bloomberg-scale panels by default.
- English translation of the currently Russian-only V113 detailed lab.

### Slice 6 — commercial
- First 20–50 external beta users: measure activation, 7/30-day retention,
  source failure, time-to-insight, ratio of evidence vetoes, usefulness of
  follow-up observations, buyer willingness to pay and support burden.
- Verify payment merchant, webhooks, entitlements, refunds and contract/data
  rights BEFORE enabling PRO payment acceptance.
- Pricing is a test hypothesis; no revenue or alpha projections may be claimed
  to have been achieved.

## Reviewer checklist (mandatory before merging)
```sh
npm ci
npm run test:charts-validation-v113
npm run test:charts-decision-passport-v72
npm run test:charts-audit-v117
npm run test:charts-memory
npm run test:charts-intelligence-bridge-v121
npm run typecheck:charts
npm run build:charts-render
npm run qa:charts:production
cd services/veto_intelligence
python -m unittest discover -s tests -p 'test_research_trial_protocol.py' -v
```
Review: existing `V109_PAPER_RC.md`; browser QA at source SHA; external SMTP;
cross-user Supabase RLS/API; public worker service; signed source transparency;
funding/fee methodology; human trading/regulatory compliance.

**No code in this slice places orders, has authority to promote models, modifies
production data, or certifies an economically profitable strategy.**
