# MARGARYAN LABS — FINANCIAL FRONTIER / H022
## A separately preregistered *future external-data holdout*, not an independent proof

**Fixed on 10 October 2026, before any included outcome can occur.**
Research class: `PRECOMMITTED_EXTERNAL_DATA_PORTABILITY` / no real trading /
no external human reviewer / no validated return or market law.

### Research motivation

The H017 research program proposes an absolute BTC next-source-movement
forecast: mean of the last 8 absolute log returns versus mean of 32. H017's
primary internal VETO market-source experiment is **not yet registered** and
runs at approximately one-minute sampling. H022 asks whether this *simple
mathematical question* transfers to a **different one-hour horizon** and two
outside trading venues. It cannot be called a direct independent replication of
H017 results because H017 has no results, and the time scale differs.

The previous E2C research transferred a distinct, historically fitted market
risk model to another venue but used an overlapping calendar period and
unregistered analysis. H022 is a NEW hypothesis and DOES NOT silently inherit
E2C's fit, score or scientific status.

### Frozen test, held out in the future

Manifest: `public/research/replication-022-protocol.json`.

- **Question:** On BTC, does the mean absolute log-return over the previous
  8 **closed 1-hour candles** produce a lower expected squared error in the
  **next** absolute one-hour close-to-close return than the fixed mean of
  32 recent closes?
- **Holdout:** `2026-10-11T00:00:00Z` inclusive to
  `2026-12-10T00:00:00Z` exclusive: exactly 1,440 expected UTC hourly
  starting timestamps per venue. No bar before start counts as warmup.
- **Source A:** OKX public spot `BTC-USDT`, `1H` confirmed candles from
  `GET /api/v5/market/history-candles`. `confirm=1` is mandatory.
- **Source B:** Coinbase public spot `BTC-USD`, `ONE_HOUR` closed candles
  from `GET /api/v3/brokerage/market/products/BTC-USD/candles`.
- **Frozen reference:** absolute log return in bps
  `y[t]=10,000*abs(ln(close[t]/close[t-1]))`. At the end of hour t,
  calculate `b[t]=mean(last 32 y)` and `c[t]=mean(last 8 y)`.
  The next closed hourly bar t+1 is the target. Its realized absolute
  log-return is compared with frozen t-only estimates.
- **Per-event paired loss:** `(y[t+1]-b[t])² -(y[t+1]-c[t])²` bps².
  Positive is only descriptively better 8-window prediction, **not** alpha,
  economic profit, an order recommendation or a significance test.
- **Missingness:** any time discontinuity resets the entire warmup.
  Require 33 contiguous closes to establish the first forecast; score only
  on the immediately NEXT contiguous candle. Missing hours, repeat stamps,
  immature candles and out-of-window records cannot be silently filled,
  picked from the other provider, or made into wins/losses.
- **Precommitted admission:** at the end of the entire window, need at least
  1,000 valid paired scores on EACH venue and no more than **5% missing
  expected hourly source candles** per venue. Failing either produces
  `INSUFFICIENT_EVIDENCE`. Passing still only yields
  `DESCRIPTIVE_ONLY`, never statistically validated or actionable.
- **No winner-shopping:** report both provider results separately, not
  "best provider wins". No changes to venues, date bounds, bar spacing,
  windows, metric, cutoff or missing-data treatment after outcomes.

### External provenance: what is and is not independent

These are separate **exchange provider data feeds**. Both respond to global BTC
liquidity and macro shocks, so samples are heavily cross-venue correlated;
they are not independent macro or market regimes. Coinbase is quoted in USD,
OKX in USDT. Closing OHLCV candles are NOT independently signed execution
receipts; provider response and downloaded raw page SHA-256 prove only that
the locally captured bytes are reproducible, **not** their cryptographic origin.

Actual **collect-on-each-hour commitments are not yet implemented**. The
offline engine evaluates a frozen algorithm on data that WILL be downloaded
AFTER their hours close. This is a precommitted future-heldout **replay**,
NOT a statement that the model issued timestamped live forecasts each hour.
Independent peer review or cross-period robustness requires additional steps
beyond H022's descriptive comparison.

### What exists now (10 October 2026)

- Frozen public JSON versioned alongside this code and visible without login.
- Pure Python `research_replication_022.py` independent of live trading
  infrastructure and free of external side effects. Explicit acceptance
  statuses: `AWAITING_HOLDOUT`, `COLLECTING_NOT_COMPLETE`,
  `INSUFFICIENT_EVIDENCE`, `DESCRIPTIVE_ONLY`.
- Separate **MANUAL** provider downloader
  `research_replication_022_cli.py`, using public APIs only, with
  time-bounded historical requests, raw JSON page manifests plus provider
  response-body SHA-256 digests, normalized strictly UTC hourly records and
  scorer receipt. No API key, paid worker, Supabase migration or brokerage
  privileges. Network failures fail closed; no synthetic fallback.
- VETO page `/research-replication` RU/EN/HY showing a graphical **calendar
  window** (explicitly labelled NOT study progress), two source plans,
  prespecified formula, admit/exclude requirements and honest ZERO public
  results. The page deliberately does **NOT** draw fictitious prediction
  accuracy, revenue or win-rate curves.
- Python anti-lookahead, immutability and missingness tests, and browser
  frozen-protocol tests in mandatory Vercel prebuild.

### Operator usage

Check frozen policy now, no network:
```bash
cd services/veto_intelligence
PYTHONPATH=. python -m veto_intelligence.research_replication_022_cli --check-only
```

Once the holdout begins and external network is available, manually capture
only actually CLOSED provider records:
```bash
cd services/veto_intelligence
PYTHONPATH=. python -m veto_intelligence.research_replication_022_cli --out /tmp/h022-capture-20261210
```

**Important:** do not run twice into the same output directory. A nonempty
destination is refused; each capture has immutable-by-policy local file
names. Store raw snapshots in a private operator-controlled research store
with a retention policy. The CLI produces source manifests and a local
`h022-descriptive-evaluation.json` report but **does not publish it**.
Publication requires source review, consent to publish raw market-derived
data, checking timestamp coverage and explicit audit. Unverified local
files do not become public research.

Coinbase/OKX may rate-limit or refuse endpoints depending on geographic
availability; that must produce an explicit failure, not invented evidence.
The current chat/container environment could **not** reach those APIs due to
DNS resolution; live network collection has not been executed here.

Official documentation:
- OKX history candles: https://app.okx.com/docs-v5/en/
- Coinbase public market candle API:
  https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles

### Scientific limitations, non-negotiable

Even two descriptive positive differences do not demonstrate a new market law:
hourly losses exhibit volatility clustering and dependent observations; both
exchange time series share calendar market shocks, and experimentation may
suffer selection bias. H022 does not calculate p-values, Sharpe, trade P&L,
real slippage or any probability of success. The next separate scientific
stage should preregister autocorrelation-aware bootstrap/inference and new,
external, disjoint calendar holdouts, with independent human review before
marketing any discovery.

**Never automatically promote H022 to `BUY/SELL/WAIT`, a trading model, a
capital-allocation permission, or a claim of validated predictive edge.**
