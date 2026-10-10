# Financial Frontier — Public scientific journal (2026-10-10)

**Scope:** Existing VETO / Decision Command repository, public route `/frontier`, and a link from the **existing** authenticated Research workspace. No separate trading product, no trade execution, no new dashboard authority.

## Publishing contract
Single canonical, reviewable source: `public/research/frontier-ledger.json`. The public VETO page fetches this JSON as an editorial record with `cache: no-store` initially and every five minutes while open. That is **checking for a new published edition**, not executing research or streaming real-time experiments. New versions become available only after the ledger commit is reviewed, merged and deployed to the active site; the host's deployment behavior must be checked separately.

**Publisher action:** When there is a *real* experiment outcome, add a new study record and exact source URL, change `published_at` to the actual public publication time, run `node scripts/validate-frontier-ledger.mjs`, check frontend tests, then merge after scientific+editorial review. Never reclassify failed/inconclusive work as discovered laws. The ledger intentionally does not support `PROVEN` until a separately reviewed schema with objective evidence requirements is designed.

**Source of truth:** The website is a **read-only presentation** of research records. It neither trains models nor creates studies. Data from AI Research Laboratory must enter via a reviewed research artifact—experiment ID, hypothesis, point-in-time dataset provenance, checksum, sample/window, methodology version, OOS scores, uncertainty, falsification results and citation—then a human-approved update to the ledger. Related code has now been verified in draft PR #449 (`research/financial-frontier-autonomous-lab-v01`), built on E1 PR #447. The ledger records its GitHub source as `DRAFT_RESEARCH_BRANCH`; this is not an always-on deployed lab, and no live data feed or direct publication integration has been established.

## Credibility invariants
- E0: negative result relative to extended feature design.
- E1a: nominally favorable flow-proxy result with confidence interval crossing zero; **not** a direct L2 order-book recovery experiment.
- E1: an untested L2 protocol. Do not show metrics, sample size or a green `LIVE` status.
- No hero count based on unverified work; no fake progress, no AI agents "working" animations. Ambient geometry is an explicitly decorative diagram, not real data.
- Public research entries cannot authorize VETO scoring, order routing, allocation or execution.
- English fallback on locales other than RU; no claim of full translation.
- Avoid `!important`, respect reduced motion, keyboard and mobile.

## Checks
```sh
node scripts/validate-frontier-ledger.mjs
node --test tests/financial-frontier-contract.test.mjs
npm run typecheck
npm run build
```
The repository's Actions workflows have previously failed before tests start. Review actual preview deployment/build logs and viewport screenshots before publication. No visual QA claimed here.

## E1 feasibility and novel contribution boundary
Existing microstructure science already studies order-book resilience; a simple time-to-recovery metric is **not novel on its own**. Example: *Resiliency of the limit order book* (2015), https://www.sciencedirect.com/science/article/pii/S0165188915001797. A 2026 study analyzes recovery following volatility shocks, https://doi.org/10.3390/ijfs14050111. Innovation may instead lie in explicitly **conditional**, cross-venue, sequence-verified, out-of-sample **incremental risk information** beyond good strong baselines.

Bybit's authoritative websocket order book specification describes `snapshot`/`delta`, update IDs and cross-sequence, and restart/reset behavior: https://bybit-exchange.github.io/docs/v5/websocket/public/orderbook. A one-off REST snapshot does not support depletion/recovery trajectories. Historical archives are candidate sources **not yet obtained or validated**. Distinguish cancellations, trades, quote migration and exchange gaps before making any causal replenishment claims.

### Planned next empirical step
1. Identify in ClickHouse an *actual*, intact historical Bybit/Binance L2 sample or retrieve a real licensed exchange archive.
2. Run independent orderbook reconstruction tests with gap quarantine and exact input hashes.
3. Compute depth shocks, right-censored recovery times, trade-adjusted replenishment and competing-risk event tags.
4. Compare nested baseline / OFI / recovery hazards and challenge model across pre-registered horizons with purged walk-forward and untouched OOS.
5. Publish negative or positive result *with uncertainty*, explicitly marking commercial/regulatory data rights.
