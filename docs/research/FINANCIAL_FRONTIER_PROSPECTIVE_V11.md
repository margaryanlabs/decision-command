# MARGARYAN LABS · FINANCIAL FRONTIER v1.1
## E1a Prospective Holdout: from repeated backtests to genuinely unseen future labels

**Code in existing VETO:** `margaryanlabs/decision-command`, Project Zero research lab.  
**Public UI:** `/research` → Research Command Center → **Forward Validation**.  
**Scientific status:** Engineering framework ready; **no real prospective trial has been registered or evaluated** in the public snapshot.  
**VETO production authority:** BLOCKED, no paid AI calls, no trade placement.

### What changed

A repeated backtest on 1000 recent 15-minute historical BTC/ETH/SOL candles is **not an independent test**, regardless of how many times an agent runs it. New work therefore implements a genuine *future-only evaluation gate* with prior frozen model/code, frozen source bytes and a preselected evaluation window.

1. `preregister-e1a --symbol BTCUSDT --holdout-bars 96` explicitly validates 900–1000 fully closed fresh 15m bars, the source fetch receipt and immutable raw CSV identity. The exact scientific protocol and actual Python engine source-file SHA256 are frozen together. The chosen test window starts **not less than 24 hours after local registration**. Model parameters and training sample must not be modified after freezing.
2. This writes a content-addressed `preregistrations/<planSha256>.json` immutable local plan, with future start time and 96 (24h) or 192 (48h) fixed 15m test observations. The plan preserves the original training input at `datasets/<sha256>.csv`. The local clock does **not** prove the plan existed before future labels. An independently timestamped Git commit / trustworthy record **before the future window** is still needed for strong prospective provenance.
3. `evaluate-e1a-future --plan-id ... --future-csv ...` evaluates the fixed model only after the **final next-bar label has become observable**. The supplied future CSV must contain every contiguous closed bar from the first candle after the original training series through the future label close. Missing bars, different boundaries, altered training raw data, future-time leakage or post-hoc model changes are rejected.
4. It fits model weights and training-only feature normalization from the **original frozen historical sample**, then scores strictly the preselected test timestamps. No future label can enter model training. Calculates paired OOS Brier scores, incremental loss and *descriptive* 8-bar block-bootstrap intervals.
5. The future CSV bytes are preserved at `prospective-datasets/<sha256>.csv`, and exactly one result is saved under `prospective-results/<planSha256>.json`. A different future dataset cannot silently overwrite the previous result. Identical re-evaluations compare deterministic metrics and return idempotently. All saved files are covered by the existing private checkpoint allowlist.
6. `public_forward.py` builds a **manual-review-only** summary of the actual saved local plans/results. No private raw prices, training features, customer data or AI text are exposed. The public JSON `frontier-ledger-v1.json` has `forwardStudies: []` until a real plan is reviewed, committed and deployed. The public website validates each identity/status, rejects fake results and explicitly says that *no independently timestamped or replicated proof exists*.

### Running a future E1a trial

Training data MUST be obtained from an actual supported read-only market source; this does not work with unclosed live candles. The following steps are **illustrative commands**, not evidence that a real plan was already registered.

```bash
# 1. Fetch only public, closed BTC USD-M 15m bars, local research home
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  fetch-binance --symbol BTCUSDT --limit 1000

# 2. Immediately freeze the full model, original input and future holdout protocol
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  preregister-e1a --symbol BTCUSDT --holdout-bars 96

# 3. Record the resulting plan JSON SHA256 in an independently timestamped
# trusted Git commit BEFORE the future evaluation window opens.

# 4. AFTER the entire preselected holdout window closes, compile a closed
# continuous CSV starting precisely at trainingLastOpenMs + 900000 and ending
# at holdoutStartOpenMs + holdoutObservationBars * 900000.
# It must include the inter-window gap and final observed label bar.
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  evaluate-e1a-future --plan-id <planSha256> \
  --future-csv <full-contiguous-future-bars.csv>

# 5. Review the outcome, raw bytes and scientific caveats before a manual public export:
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  publish-ledger --approve-publication
```

**Important current usability limitation:** a bounded read-only future-window extraction convenience command and continuous hosted scheduler remain later tasks. Users must supply the *exact* future market CSV with all required timestamps until then. Faking a CSV or using observed future prices to tune the hypothesis destroys scientific validity even if local hashes match.

### Controls and scientific honesty

- The test is *prospective relative to the local frozen protocol*, but **an untrusted local timestamp is insufficient independent proof of pre-observation registration**. Published display must say `NOT INDEPENDENTLY TIMESTAMPED`.
- This is **still a single-venue BTC/ETH/SOL E1a taker-flow proxy**, NOT the original E1 historical full-L2 depth-replenishment hypothesis.
- A lower extended Brier score does not prove alpha, scientific novelty, robustness or economic value. Even a descriptive bootstrap interval excluding zero is **not multiple-hypothesis-corrected confirmatory evidence**.
- Backtest/training source rights, independent market-record provenance, externally verified timestamps, untouched multi-regime tests and independent external venues require additional human scientific governance.
- Paid LLM review and VETO trading execution remain disabled by default. This PR makes no production rollout or market-facing performance claims.
- The GitHub Actions repo-wide `startup_failure` and expiry of short-lived archive artifacts (14 days) remain unresolved.

### Verification
```bash
npm run test:frontier-python
npm run typecheck
npm run test:design-system
npm run build
```

The prospective synthetic suite confirms the future label time gate, frozen SHA-bound model and data, prevention of future-data training leakage, single-use published result, archive recovery and honest empty-state UI. Tests on synthetic fixtures demonstrate engineering correctness, **not investment performance**.
