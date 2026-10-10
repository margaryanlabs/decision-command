# MARGARYAN LABS / FINANCIAL FRONTIER

## H017 — Prospective BTC volatility adaptation (pre-registered research protocol)

**Research class:** EXPERIMENTAL / NOT VALIDATED / NOT LIVE TRADING.
**Distinct from E0/E1/E2, VETO trading strategies, or any previously published discovery.**

### Falsifiable question

Do **eight** most recent, equally sampled absolute BTC log returns predict the next recorded absolute BTC log return with a lower mean squared error than the same simple constant-parameter forecast using the **32** most recent returns?

- Market: one internal VETO `BTC` canonical `feature_snapshots.mid_price`. It is NOT independently exchange-attested; NOT executable.
- Observations: the live Forward Paper 014's ACCEPTED, not backfilled canonical source marks. Both H017 registration and the server worker opt-in are required.
- One outcome is one strictly *next* new source observation; previous forecast committed at event t, outcome at event t+1. Gap > 150 seconds or gap < 60 seconds is censored, not scored. The adaptive signal is NEVER recomputed after the outcome arrives.
- Absolute return in **basis points**: `y[t] = 10_000 × |ln(P[t] / P[t-1])|`.
- Baseline at time t: `b[t] = mean(y[t-31]...y[t])` (last 32 absolute returns).
- Candidate at time t: `c[t] = mean(y[t-7]...y[t])` (last 8).
- Both formulas require at least 33 **consecutive post-registration** observations. After a broken interval, the warmup restarts. No imported history or hand-adjusted features.
- Primary loss: one-step absolute-return squared forecast error in **bps²**. For a newly evaluated result t+1, `Delta[t+1] = (y[t+1]-b[t])² - (y[t+1]-c[t])²`. Positive means the *candidate* had a lower observed squared error on that one pair.
- Paired sample mean of `Delta` is only descriptive and is not a significance test. Both models are fixed (not trained or tuned on the outcome), but the source is internally generated and repeated samples depend on one another.
- Fixed initial descriptive-admission sample floor: **1000 scored next-event pairs AND 7 calendar days**. These are NOT sufficient conditions for statistical validity, novel law, market prediction success, tradability, or execution authorization.
- Null benchmark: long-window baseline is as good as or better than the short-window candidate on strictly prospective expected loss. Alternative: candidate has lower expected loss on a future independent replication. H017 itself cannot confirm the alternative without autocorrelation-aware inference and external replication.
- `MIN_GAP=60s, MAX_GAP=150s`, `baseline=32`, `challenger=8`, `min_scores=1000`, `min_days=7`. Protocol `financial-frontier-h017-v1` and hypothesis ID `H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32` are frozen in database CHECKs plus immutable triggers. Modifying a model requires a **new protocol, new run and separately preregistered time**.
- No derived directional BUY/SELL/WAIT, no position sizing, no automated trade permission, no economic inference. H017 forecasts volatility, not market direction or expected P&L.

### Source authority and archived evidence

`veto.research_h017_protocols` holds the immutable, operator pre-registered source run, timestamp and exact model parameters. `veto.research_h017_forecasts` stores the candidate and baseline numerical forecasts at t. `veto.research_h017_outcomes` stores the next-event result, or a gap-censor record, separately. All three disallow UPDATE and DELETE even by the worker; privileged administrators can still change the environment and must be audited independently.

Public projection `public.veto_research_h017_public_snapshot()` is an `SECURITY INVOKER` wrapper of a restricted definer aggregation in **unexposed** `veto_forward_projection` schema. Source operator chooses visibility only at registration (`public_release` immutable), and source 014 run must also be explicitly published. Raw tables are not readable by web browser roles.

The existing Railway `veto-intelligence` worker processes H017 **only** if the distinct `VETO_RESEARCH_H017_ENABLED=1` flag is set. It shares each freshly accepted source tick but uses a nested savepoint, so a failed H017 read/insert must NOT corrupt or roll back the five working Forward Paper 014 accounts.

### Launch checklist

1. Verify the latest Python H017 unit suite, Vercel TypeScript/Academy tests, schema and actual `veto_worker` grants; do not enable the feature unless they pass.
2. Apply `db/migrations/20261010_research_h017_prereg_forecasts.sql` to the **verified** VETO Supabase project `iabqsmenoiksrnyoxabz`, preserving existing research tables and read RPCs.
3. After code deploy and protocol review, operator performs **one** insert in the right DB using `now()` as `preregistered_at` (never manually backdate the timestamp). Explicitly decide if the pre-registered experimental metadata should be publicly visible from the beginning.
4. Enable `VETO_RESEARCH_H017_ENABLED=1` on the **existing** Railway VETO worker only. Keep `VETO_RESEARCH_FORWARD_ENABLED=1` (source 014 dependency), do not create a new paid worker. H017 never reads broker secrets.
5. Verify new `forecast_ts` is strictly later than `preregistered_at`, comes from an accepted 014 source observation, and at least **33 continuous future observations** followed registration.
6. Wait for the **next new** qualifying mark to create an immutable outcome. Verify score arithmetic and distinguish `GAP_CENSORED` missing data from failures/predictive correctness.
7. Public page `/frontier/h017` must show `NOT_VALIDATED` throughout. Never place scores in VETO's real-trading signals or AI profitability marketing.

### Publish-vs-performance separation

No H017 results are available until the server really records qualifying new prices. Screens always fail closed on missing publication and never provide invented or backfilled forecast performance. The mere presence of a published protocol is NOT evidence that the server ran, captured a new observation, made a forecast or produced an outcome.

## H017 / EVIDENCE INTEGRITY 018 — Independent source-bound reproducibility

After implementing H017 we identified a critical scientific difference between **a database row that merely looks plausible** and a verifiable new-source scientific observation. The following guarantees are now enforced by an additive migration `db/migrations/20261010_h017_observation_integrity_018.sql`:

- **Registration at actual database time:** `research_h017_register_at_db_clock` sets the `preregistered_at` timestamp from `clock_timestamp()` at insertion, ignoring any client-supplied date. This prevents backdating through ordinary insert operations. Privileged admins or a compromised DB are outside this threat model.
- **Forecast bound to source:** at append time, `forecast_ts` must match a real accepted `veto.research_forward_observations` source mark **after the H017 registration**. The frozen `reference_price` must agree with that source mark within database floating-point precision; recorded forecast timestamps cannot move backward.
- **Outcome bound to *immediately next* event:** `outcome_ts` must equal the first accepted Forward Paper 014 source mark AFTER the forecast, **not any cherry-picked later mark**. Outside the precommitted 60–150-second window, status MUST be `GAP_CENSORED` and every numeric score must be NULL. Inside the window, status MUST be `SCORED`; a second, independent PostgreSQL computation checks actual absolute log return, both squared losses, and the signed loss difference.
- **Append-only:** the earlier precommit, forecast and outcome UPDATE/DELETE blockers remain active. Neither anonymous web users nor authenticated browser sessions receive direct table SELECT.
- **Independent audit:** `research_h017_audit_core.py` recalculates *all* 33-source-bar warmup predictions and subsequent next-event outcomes from the immutable source ledger. Flags missing, altered, retroactively inserted or chronologically inconsistent forecasts, outcomes, costs and missing intervals. Produces a deterministic SHA-256 evidence fingerprint (a reproducibility checksum, **not** an externally signed or immutable timestamp).
- **Read-only operator CLI:** `python -m veto_intelligence.research_h017_audit --experiment <EXPERIMENT_KEY>`. It runs only SELECT statements and refuses a silently truncated >20,000-event sample. Its result status `INTERNALLY_RECONCILED` means only internal mathematical consistency, never a validated new market principle. Discrepancies make the command exit nonzero.
- **Release tests:** separate audit Python suite is included in the mandatory web prebuild, alongside Forward Paper 014 and H017 mathematical tests. A changed source mark or altered forecast/error must make the independent audit fail.

### Rollout distinction

The hardening migration is **installed** on the existing VETO Supabase project. The original blocked operator registration was **not** worked around: during the verification query on 10 October 2026, H017 had zero registered protocols, zero frozen forecasts and zero outcomes; BTC Forward Paper 014 continued collecting genuine post-bootstrap observations. The H017 flag remains OFF, and the H017 public page must show standby until explicit reviewed registration. Do not claim that the H017 prospective research experiment is running merely because the code or table exists.

Independent scientific replication still requires independent market provenance and a future statistical design that accounts for overlapping one-minute volatility observations. Even complete internal reconciliation does not grant trade authority.

## H017 / RESUMABLE PROSPECTIVE COLLECTION 019

**Failure scenario fixed:** H017 is an independently OFF-by-default worker subtask while Forward Paper 014 can continue recording market marks. If H017 skips one or more accepted 014 events (feature flag disabled, code rollout, DB savepoint failure), a frozen forecast may be left without a measured next-event outcome. On restart, the pre-existing source-bound outcome guard correctly refused to score a later mark instead of the immediate next mark — but this also prevented the research worker from progressing forever.

**Protocol-preserving change:** introduce `MISSED_WORKER_CENSORED` as a THIRD, explicit status alongside `SCORED` and `GAP_CENSORED`. It is NEVER a score.

- If the pending forecast's actual immediately-next accepted source observation is **the current incoming mark**, calculate normal `SCORED` or `GAP_CENSORED` from the frozen earlier values (unchanged H017 mathematics).
- If its actual immediately-next accepted mark was recorded while H017 was not running, record `MISSED_WORKER_CENSORED` at the **current new mark** and leave actual return, both errors and difference **NULL**. Do not retrospectively assess the missed mark, and do not label the currently observed mark as the forecast's intended target.
- Database BEFORE INSERT guard enforces all four constraints: there *must* be an intervening accepted source event, the censored event timestamp must equal the **latest accepted** source mark, the row must refer to a frozen earlier forecast, and every error/result field must be NULL.
- A restarted engine may independently freeze a NEW forecast at the current newly received mark based only on post-registration accepted source history. Its next eligible mark must still arrive after that new forecast.
- `censoredCount` in the public RPC counts both gap censoring and missed-worker censoring; `missedWorkerCount` separately discloses the incident count. Graphs continue displaying ONLY `SCORED` outcomes. The public scientific stage is `DATA_QUALITY_HOLD` if any missed-worker event was recorded — 1,000 observations / seven days never override that limitation.
- Independent read-only audit checks that missed-worker censorship has NO model performance fields, occurred on a *later accepted* source mark (not the intended next mark), and never appears as a success. Missing forecasts from the interrupted interval continue to be reported as incomplete experimental collection.

**Scientific interpretation:** H017-019 records missingness rather than manufacturing measurements. Interruption can still bias the retained paired sample. The collected experiment therefore cannot claim statistically validated predictive skill even if its observed loss difference is positive, and a separate preregistered new run would be necessary for a clean replication.

**Launch boundary:** this change does not create a H017 preregistration or enable its OFF-by-default worker flag. The earlier externally blocked registration remains untouched. The source BTC Forward Paper 014 continues independently with no real order authority. No historical observations were copied into H017.
