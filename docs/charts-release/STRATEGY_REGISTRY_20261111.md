# VETO Charts: architecture audit and first research slice

Inspection date: **2026-11-11 UTC**. Base: `33d25f52fcad813111238ba4037f51b54c0e31cd`.
Branch: `feat/charts-strategy-registry-20261111`.

This is a bounded first stage of the master mission. CODED and local TESTED do not mean STAGING or PRODUCTION. No new trading service, bot restart, database write, migration, auth change, secret change, domain change or merge of #760 is part of this work.

## Architecture and ownership

```mermaid
flowchart LR
  User[Charts user] --> Static[Render Static Charts /account and /veto-charts]
  Static --> PublicData[Hyperliquid public Info and WebSocket]
  Static --> ChartsAuth[Charts Auth: zomtqhwbkzvgbaxfzxvs]
  Static --> Lab[Local historical validator V113 + Proof Desk V118]
  Lab --> Passport[Versioned research catalogue + dataset passport]
  Passport --> Block[Promotion BLOCKED: no execution adapter]
  Static --> RPC[Charts owner/public Paper RPC projections]
  Cron[Existing one-minute cron] --> Worker[Existing Charts Edge Paper worker]
  Worker --> Ledger[Charts virtual agents / ticks / fills / audit chain]
  RPC --> Ledger
  QA[V124 SSR QA: separate unmerged branch] --> ChartsAuth
  QA -. Not configured .-> Memory[Charts prospective receipts / outcomes]
  Intelligence[Python Intelligence: research / shadow / governance] -. Offline runtime .-> InstDB[Institutional Supabase iabqsmenoiksrnyoxabz: PAUSING]
  Intelligence -. Offline .-> CH[Railway ClickHouse and workers]
  Intelligence -. Future allowlisted server read projection .-> QA
```

The institutional database is not merged into Charts. The browser catalogue is a public, static research contract, not an institutional registry mirror or a new data store. Historical results never enter Paper cash or its ledger. Existing institutional paper research is not activated as a second Charts bot.

## Verified source and PR inventory

| Item | Observed state | Consequence |
| --- | --- | --- |
| Release / #756 | Open draft; head `33d25f52`; local checkout matched remote at start | Feature branch created from this exact base |
| #753 | Open draft, `b481be37`; original Edge worker and Charts Paper sources already included in release | Do not merge the historical branch again |
| #754 | Open draft, `4504646b`; 7 changed files, 9 implementations in `src/lib/paper/strategies.ts` | Inspect original signal and tests; adapt one strategy, not client LIVE session/engine |
| #759 | Merged, merge/head `33d25f52` | Proof Desk, Twin, Memory review, evidence bridge/passport/readiness already present |
| #760 | Open draft, `e01d199d` at inspection; 16 changed files | Reserved: SSR, identity, API routes, Memory and shared package scripts are untouched |
| Other recent open work | #758 SEO, #757 email, #755 brand/account, #751 accounts and older chart/paper drafts | Open PR status is not proof that code is absent from release |

The first five existing research modules read were V113 validation, V118 Proof Desk, Python `strategy_lab.py`, `meta_controller.py` and `research_trial_protocol.py`. Additional inspected sources include `research_factory.py`, `research_experiment.py`, `champion_switch.py`, `model_eligibility.py`, `hypothesis_memory.py` and `hierarchical_kill_switch.py`.

Remote branch inventory: **838 heads** at the later verification. `main` was `5b235131`; release and merged proof-desk branch were both `33d25f52`; #754 remained `4504646b` and #760 remained `e01d199d`. No branch deletion, forced push or history rewrite occurred.

## Live readiness matrix

| Layer | Evidence observed in this session | Readiness / limitation |
| --- | --- | --- |
| Public Charts | `https://vetointelligence.com/veto-charts/` HTTP 200; `/qa-status.json` source `33d25f52`, built 06:23:28Z, V109 Chromium PASS, `productionQa=NOT_CERTIFIED` | **PRODUCTION**, prior static artifact; no new publication |
| Render control plane | User confirmed Labssss / `tea-dbo5kojm8hqs73fkdqv0`; static service `srv-dbp27pbbc2fs73dsf9d0` deploy `dep-dbq0i856e07s73boqq30` LIVE on `33d25f52`; auto deploy off | **PRODUCTION** SHA matches public artifact receipt; no settings/deployment changed |
| V124 QA | `srv-dbq0vd15efls739b9c4g`, deploy `dep-dbq12nrl550s73984eu0` LIVE on `f418c507` (behind PR head `e01d199d`); health: `CHARTS_ONLY`, `memoryStore=NOT_CONFIGURED`, writes false, institutional link not connected; unauthenticated Memory HTTP 401 | **STAGING**, reserved for parallel work; current PR head is not the deployed SHA, no authenticated owner test certified |
| Charts Supabase | `ACTIVE_HEALTHY`, Postgres 17.11; profiles/watchlists/entitlements owner policies read live | **PRODUCTION**; no grant/policy changes |
| Charts Paper | Edge worker v5 ACTIVE, checkpoint v1 ACTIVE; public agents have fresh observations | **PRODUCTION virtual ledger**, not real orders or proof of profitability |
| Paper scheduler | One active `veto-charts-forward-paper-minute`, `* * * * *`; 120 successful scheduler invocations in prior 2h at 08:19Z | Scheduler success alone does not prove downstream HTTP/fill success; fresh agent timestamps independently observed |
| Prospective Memory | Two new Charts tables exist, RLS on, zero rows at inspection | Schema presence confirmed; V124's dedicated server store remains unconfigured; no migration applied by this task |
| Intelligence Supabase | `PAUSING` from fresh management API read | **BLOCKED**, cannot claim working private API/data |
| Railway project `bf1a9ae8…` | 11 services reported; returned workers, models, web services and ClickHouse Offline; 3 services with issues, a pre-existing staged patch | **BLOCKED**; no restart or staged patch acceptance |
| Railway project `1e52f625…` | One worker Offline; existing staged patch | **BLOCKED** |
| Historical market data | Two public Hyperliquid BTC/ETH 1h captures, 480 closed hours each; raw identity, cadence and OHLCV validated | Available for bounded descriptive research; not a point-in-time archive |
| GitHub Actions at base | Four retrieved runs conclude `startup_failure` | **BLOCKED CI**, never counted as passing |
| Pro subscriptions | Account UI has Free/Pro entitlement handling and says checkout not open | Payments and final pricing **not launched / not approved** |

## Existing product and scientific components

| Capability | Existing source | What remains |
| --- | --- | --- |
| Explainable chart/replay | `auto-chart-analysis`, V69 level benchmark, V70 Lens Passport, V71 liquidity | Physical Android/touch assessment, long-window empirical quality |
| Strategy research | V113 fixed chronological folds; V114 funding ingestion; V118 matched Buy & Hold | Independent OOS, parameter stability, uncertainty, regime robustness and multiple-testing correction |
| Server Paper evidence | V115 history, V116 surveillance, V117 audit, V119 proof gate, V118 checkpoint export | Sufficient forward sample and independent attestation; no retroactive edits |
| Journal | V112 personal Paper journal, `journal.ts`, Hyperliquid public-address observation | Complete owner-verified plan/outcome linkage and coach validation |
| Decision observations | V72 Passport, V118 Twin, V120/V122 owner review | V124 handoff and authenticated API readiness before Memory integration |
| Institutional strategy governance | Python `StrategySpec`, prospective sample states, MetaController, Champion/Challenger, model eligibility and kill switches | Runtime restoration plus schema/data/auth review; not imported into browser |
| Discovery | `research_factory`, `autonomous_research`, `research_experiment`, `research_forward_core` | Empirical inference and dataset provenance review; module presence is CODED only |
| Error learning | `hypothesis_memory`, learning/prior-governance runners, proof degradation | Map the requested failure taxonomy to actual observed events, preserve UNKNOWN_CAUSE |
| Market threats | `safety`, `event_risk`, `capital_regime`, `cross_asset_context`, liquidity/execution safety modules | Live source freshness and independent mechanism validation |

Important scientific findings:

- Python `conservative_p_value` explicitly calls itself a **heuristic significance proxy**. Applying BH to it does not establish valid empirical p-values or controlled false discovery. Do not expose its q-values as certified statistical proof in Charts.
- V113 uses the first half for indicator warm-up and three later fixed windows. It does not fit a train/validation/OOS pipeline and is not independently preregistered walk-forward proof.
- Its matched Buy & Hold control uses 45% exposure and the existing risk-halt policy, not a full-capital unrestricted passive benchmark.
- V113 drawdown is sampled at bar-close marks, before final fold liquidation costs. It is not complete intrabar or liquidation-inclusive maximum drawdown. This limitation remains explicit; the existing historical engine was not silently rewritten.
- `hypothesis_memory` contains a `PREVENTED_LOSS` outcome label. Any future Charts projection needs independent counterfactual evidence before making that claim.
- Release Memory handlers still reference the old server verifier; #760 supplies the Charts-only correction. Static hosting does not execute those handlers. Do not activate the old release API as a shortcut.

## Security findings

Live Charts policies use `auth.uid() = user_id`: profile SELECT/INSERT/UPDATE (both USING and CHECK on UPDATE), watchlist SELECT/INSERT/DELETE, entitlements SELECT only. Five owner Paper SECURITY DEFINER RPCs contain explicit `auth.uid()` checks. That presence is not a completed adversarial two-account authorization audit.

Supabase advisors reported:

- Two anonymous SECURITY DEFINER public-observer functions and seven authenticated SECURITY DEFINER functions: [anonymous remediation](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated remediation](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). Public observer projection is intentional in source; retain owner/visibility review and adversarial tests.
- Thirteen RLS-enabled tables without policies: [linter explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy). Server-only tables may intentionally deny browser access; do not add permissive policies merely to silence the advisor.
- [Leaked-password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Charts currently uses OTP; no auth setting changed here.

`npm audit --omit=dev` returned **0 production advisories** in this session. Supabase changelog was fetched; current Flutter/CLI breaking changes do not require modifications to this read-only audit. Dependency versions/lockfile are unchanged. A publishable Charts key was used locally for browser configuration; no service-role key, institutional credential or real session entered source or tests.

## Why this implementation is needed

The release had four historical model identifiers and a separate hardcoded list of nine names, but no versioned Charts adapter for any #754 model. Importing the complete #754 client engine would introduce a competing session/balance/execution lifecycle. Python `StrategySpec` describes institutional eligibility and cannot serve as an unrestricted browser execution contract.

This patch centralizes historical IDs/versions/labels and nine research entries in `veto-charts-strategy-registry.ts`. Only Donchian has an adapted implementation. The other eight explicitly remain SOURCE_ONLY. The catalogue is the Charts research contract; cross-runtime governance and server strategy admission remain separate existing mechanisms, not newly implemented lifecycle services.

The Donchian adapter preserves #754's 120-bar diagnostics, EMA21/55, Wilder ADX14>=23, two closed confirmations outside the previous 20 bars, ATR/volatility filters. Scope is BTC/ETH **1h Long/Flat**. V113 execution/risk/exits replace #754's ATR/partials/short implementation under an explicit new version. This is not a full performance replication of #754.

No server strategy ID is mapped. An inert forward plan targets the existing Charts worker, requires a separate new experiment balance and always reports BLOCKED. Neither a positive historical result nor an AI score can advance OOS_VALIDATED, SHADOW, FORWARD_PAPER or QUALIFIED through this browser contract. The full durable scientific state machine is a later integration with existing trial/governance modules; it is not claimed complete here.

One shared historical UI correctness fix freezes as-of **before** requesting candles. A bar that closes during transport remains excluded because its returned data may have been sampled while partial. Chromium explicitly advances the clock during an in-flight response and verifies that only the original 480 closed observations enter research.

The adapted Long signal was compared with the pinned original #754 implementation on every closed prefix of both captures: **960 prefixes, 0 Long-signal divergences** (3 BTC and 4 ETH signal observations). This does not imply identical exits, sizing, short trades or performance.

## Recorded experiment, including losses

Fixed protocol: BTC and ETH, 480 closed hourly observations each, all three existing cost presets, same windows/costs for four candidates plus Buy & Hold, no winner filter. Each fold starts with its own $1,000; **sum of net dollars across folds is not a continuous account return**. No data is credited to Paper balances.

| Asset | Base net | Stress net | Extreme net | Base closes | Base worst fold |
| --- | ---: | ---: | ---: | ---: | ---: |
| BTC | -$10.98 | -$12.23 | -$14.21 | 1 | -1.10% |
| ETH | +$7.86 | +$5.57 | +$2.09 | 2 | -1.10% |

ETH contains both a positive and a negative fold. Both assets remain INSUFFICIENT_TRADE_SAMPLE. Funding here is an assumption, not actual settlement. Statistical uncertainty, multiple comparisons and parameter stability are unmeasured; no profitable strategy is certified.

Inputs: `tests/fixtures/strategy-registry/`. Source URLs, requests, receive times and normalized raw-row hashes are saved. Every row must match its asset and 1h identity. The passport additionally hashes the exact normalized closed data, symbol, interval and as-of time. These local hashes do not attest publication time or prevent upstream historical revision.

Full outputs, all models and cost scenarios: [recorded evidence](evidence/strategy-registry-20261111.json).

Reproduce without network or replacing inputs:

```sh
node --experimental-strip-types scripts/veto-strategy-research.mjs
node --experimental-strip-types tests/veto-charts-strategy-registry.test.mjs
```

`--capture` is for an initially absent dataset only and refuses overwriting recorded evidence. A different window needs its own dataset identity/version; do not replace these captures.

## Real public Paper snapshot, not historical experiment results

Read-only snapshot at **08:05:07Z**; observations last seen around **08:05:01Z**, all started November 8. Equity = cash + quantity × last observed price; not realized-only P&L and not real money.

| Public BTC strategy | Initial | Marked equity | Change | Fills / closes |
| --- | ---: | ---: | ---: | ---: |
| BASELINE_DCA | $1,000 | $988.34 | -1.17% | 35 / 17 |
| MOMENTUM | $1,000 | $954.52 | -4.55% | 187 / 93 |
| VETO_GUARDED | $1,000 | $969.22 | -3.08% | 170 / 85 |

These are observations of the unchanged running system. They are not improvements caused by this patch, are too short for qualification, and were not reset or selected to hide losses.

## Next user scenario: Decision Card + Risk Budget

**PLANNED**, reuse-first design; no new execution endpoint or calculator is needed yet.

1. Compose existing `veto-charts-now`, AutoCharts provenance, V70/V71/V72 evidence and stale/offline state into one narrow Decision Card projection. Keep source IDs, as-of, support, contradictions, invalidation and explicit WAIT/VETO/INSUFFICIENT_EVIDENCE. Do not turn a chart direction into an executed order.
2. Reuse `tradeRiskBudgetPreview` for caller-supplied Long/Short sizing and cost assumptions; reuse `publicPortfolioRiskPreview` for concentration and stress. Existing `planPaperEntry` is a separate Long/1x fixed-policy preview; do not present it as a generic leveraged portfolio gate.
3. Require direction-consistent stop, finite amounts, explicit fees/slippage/funding scope, exposure cap and missing-data reasons. A stop estimate is not a guarantee against gaps or liquidation.
4. Link a future saved hypothesis to a new isolated experiment only after a server adapter, frozen trial manifest, permission/risk review and V124 handoff. Reuse `research_trial_protocol.py`; do not create a second Memory store or Paper service.
5. Acceptance: absent/stale/contradictory evidence visibly withholds action; invalid stop blocks sizing; all cost changes affect risk; no raw LLM text grants authority; mobile reader can trace every displayed claim.

Next engineering priority: complete source-SHA browser/release gates for this patch; then preregister an independent longer dataset/trial and inspect full drawdown/cost accounting before adapting the second strategy.

## Completed stage and release decision

[Draft PR #761](https://github.com/margaryanlabs/decision-command/pull/761), base `33d25f52`, application-code revision **`eeebee58639f8677a8b4561c3d0d841f6476d5f1`**. Implementation commits: `e197ac0d` (catalogue, adapter, passport, research and QA) and `eeebee58` (frozen cost assumptions within each passport). Subsequent audit-only documentation does not change application code.

| Check | Actual result |
| --- | --- |
| New research tests | **7/7 PASS**: incompatible scope, closed/corrupt/gapped source, prior-channel confirmations, prefix invariance/next-open fills, all cost scenarios including losses, receipt identity/synthetic refusal, corrupted aggregates/control refusal |
| Existing V113 / Proof Desk / V114 regression | **8/8, 5/5, 5/5 PASS** in direct targeted runs; included again in full Charts build |
| Existing Python trial protocol | **4/4 PASS** from `services/veto_intelligence` |
| Charts and full TypeScript | **PASS** after established route generation |
| Existing `build:charts-render` | **PASS on eeebee58**: native regressions, security/dependencies, full TS, static build, bundle gate and V109 Chromium smoke |
| New account → Lab Chromium | **PASS on eeebee58**, 360/390/540/768/1440px, Chromium 156.0.8078.79. Recorded real candles; explicitly synthetic intercepted UI auth. Corruption, offline, cancellation and closure-during-fetch tested |
| Formatting/lint | New TS/TSX files **PASS**. Touched old files: zero semantic errors with formatting rule disabled, two existing ref cleanup warnings. Full-repository lint is not certified |
| Strict `qa:charts:production` | **FAIL** at legacy V11 browser test line 53: waits for `.v10-chart` on `/`, now a landing. Reproduced the identical failure against untouched `33d25f52` in a detached temporary worktree. Later browser suites in that command were not run after the first failure |
| GitHub hosted CI | Run [42988637787](https://github.com/margaryanlabs/decision-command/actions/runs/42988637787): **startup_failure, zero jobs**; not a successful CI run |
| Vercel automatic QA preview | Deployment `dpl_AegQbbbvkmeQ8xDKhjQKwa7KYNjv`: **ERROR**. Source TS/static build completed, but the mandatory Chromium gate failed on missing **libnspr4.so**, `CHROMIUM_SYSTEM_LIBRARY_MISSING`. Gate preserved; no deployment/configuration workaround applied |
| V124 collision check | **0 changed-file intersections** with the reserved #760 diff |
| Physical Android / foldable hardware | **NOT RUN**. Touch/Android-user-agent viewport emulation is not device certification |
| Live two-account server API isolation | **NOT RUN**. No real QA account credentials were provided; this patch adds no owner/API/schema changes |

Machine-readable review: [QA evidence](evidence/strategy-registry-qa-20261111.json). Initial bootstrap 281,261 bytes; all JS 1,283,092 bytes in the local review build. These are artifact sizes, not measured field performance improvements.

Status: **CODED + locally TESTED; production release BLOCKED; keep DRAFT**. No new staging service was created and nothing from #761 was deployed. Existing Render Static remains LIVE on `33d25f52`; existing V124 QA remains a separate staging workload. Public Paper metrics above are observations of the unchanged service, not improvements from this patch. No new real user, revenue, retention, trading or infrastructure performance gain is claimed.

Changed implementation files: `src/domain/veto-charts-strategy-registry.ts`, `veto-charts-donchian-research.ts`, `veto-charts-strategy-passport.ts`, `veto-charts-v113-validation.ts`, `veto-proof-desk.ts`; UI `src/components/charts/veto-charts-strategy-passport.tsx`, `veto-charts-v112-trading-lab.tsx`, `veto-charts-v113-validation-panel.tsx`, `veto-charts-v113-validation.css`; reproduction script, two new test files, dedicated workflow, two public-data captures, two evidence JSONs and this runbook. Package/lockfile, all auth/SSR/Memory files, SQL migrations and running Paper sources are unchanged.

Next release priority: repair the legacy acceptance harness against the actual landing/terminal routes and current SVG renderer, restore executable hosted CI/Chromium environment, and complete hardware/owner QA without weakening gates. Then apply the prepared Decision Card + Risk Budget design and preregister a longer independent strategy trial; do not promote or expand the strategies on this sample.
