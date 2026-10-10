# FINANCIAL FRONTIER v0.7 — SCIENTIFIC MEMORY & FALSIFICATION CONTINUITY

**Code:** existing `margaryanlabs/decision-command` / `research/financial_frontier_lab`, stacked on bounded Worker PR #471.  
**Website:** VETO /research → Research Command Center → **Scientific Memory**.  
**Release authority:** research-only. No trading orders, automatic promotions, paid AI calls, autonomous discovery claims or production migrations.

## What this upgrade actually implements

Previous daily workers would recompute highly overlapping 1,000 × 15-minute candle windows and could mistakenly be described as independent confirmations. This upgrade records that dependence.

Every already recorded, content-addressed `missions/<sha>.json` is checked before being admitted into the memory calculation: SHA256, known three-asset/venue protocol, aligned & contiguous 15-minute windows, finite descriptive Brier outcomes, blocked production authority and explicit unapproved status.

For each asset, the memory engine computes:
- **Total bar observations across runs**, with repeated bars counted in each historical execution.
- **Union of distinct time-bar indices**, merging all prior intervals rather than simply adding window sizes.
- **New bars introduced by each mission**, excluding every earlier observed time-bar interval on the same asset.
- **Latest overlap fraction**, high-reuse windows (≥80%), fully reused periods, exact data fingerprint repeats.
- **Opposing signs in Brier deltas**, a possible instability / regime-sensitivity prompt, not an alpha signal.
- **Descriptive uncertainty intervals crossing zero**, not causal or confirmatory statistics.

These measurements are stored in a content-addressed offline JSON archive at `scientific-memory/<sha>.json`. The actual archive hash is reported in the worker's immutable attempt receipt when the research mission succeeds.

The engine also proposes a limited set of human-review tasks: acquire complete historical L2, find non-overlapping prospective periods, test null results with external baselines, inspect effect sign reversals without threshold overfitting. These are **prompts for future experiments**, not automatically executable strategies, scientific discoveries or claims that prior literature has been independently checked.

## Example of why repeated jobs do not equal replication

A first run covers 900 fifteen-minute BTC bars. A second run covers the same 900-bar length, shifted forward by 10 bars. There are 1,800 total bar observations across these two runs but only **910 distinct time bars**. The second run contributes **10 new bars**, reusing **890 / 900 = 98.9%** of its historical time window.

This is useful quality information, but distinct times are not equivalent to statistically independent outcomes, especially between BTC/ETH/SOL or repeated trials of the same hypothesis.

## Offline command / worker integration

```bash
# Review stored mission history without accessing any remote service:
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  memory

# New *explicitly invoked* worker now calculates memory after each valid mission:
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  worker --allow-public-data-fetch --symbols BTCUSDT ETHUSDT SOLUSDT
```

This is not a perpetual process. The worker schedule introduced in v0.6 remains **inactive until GitHub Actions works and PRs are reviewed into the default branch**. GitHub startup failures remain a real blocker.

The reviewed `publish-ledger --approve-publication` workflow may include a small, privacy-safe `memorySummary`, **only** if a local immutable scientific memory archive has actually been computed and matches the real mission IDs. Its initial public value is **null**, not a demonstration figure. Source hashes are for integrity only, not exchange-signed authenticity. No raw AI texts, customer details, market CSV, source paths or credentials go to the public site.

The public dashboard shows actual unique/total time bars by symbol as a coverage strip, latest overlap percentage, sign reversals, and proposals. All labels clearly state **EXPLORATORY / NOT INDEPENDENTLY REPLICATED**.

## Hard limits before genuinely continuous research

1. **Storage persistence across CI runs remains unsolved.** GitHub Actions filesystem is ephemeral and its current artifacts expire in 14 days. This code aggregates persisted files *when available*, but does not magically transfer one day's archive into the next day's runner. A permissioned durable store (e.g. separate, low-cost storage) and a trustworthy import/recovery path remain prerequisites.
2. The in-repo memory safety cap is 50 mission files, preventing unbounded local processing; a reviewed rollup/archive process is required before crossing this cap.
3. No sequence-complete licensed historical order-book L2 dataset has been connected; OHLCV taker flow is an imperfect E1a proxy.
4. No multiple-hypothesis-adjusted confirmatory external holdout, independent replication, proven new scientific market law, profitable trading performance or right to execute capital is established.
5. Automated publication and runtime execution stay separate. Every external statement needs human scientific review and a distinct reviewed Git/Vercel publication path.

## Validation

```bash
python -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v
npm run typecheck
npm run test:design-system
npm run build
```

Tests include deterministic overlap/union fixtures, exact repeated raw data fingerprints, opposite-sign outcomes, corruption fail-closed and worker→memory→public-export lineage. Local or CI pass results must be observed, not inferred from source code. Vercel frontend build confirms website integration only.
