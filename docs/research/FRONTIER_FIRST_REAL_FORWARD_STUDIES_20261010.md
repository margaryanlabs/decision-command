# MARGARYAN LABS · FINANCIAL FRONTIER — FIRST REAL PROSPECTIVE E1a COMMITMENTS
**Project Zero / VETO Intelligence · UTC · 10 October 2026 · RESEARCH ONLY**

## Actual observations and committed protocols

This is the FIRST known set of real connector-acquired, previously **closed**
public Binance USD-M 15m BTC/ETH/SOL candles fixed in the existing VETO
research repository **before the prospective windows begin**.

- Input capture: **2026-10-10 18:19:20.671 UTC**, using public READ-ONLY Binance
  futures candlesticks (no keys, trading, leverage, execution or OpenRouter).
- Every market: **999** strictly time-contiguous, fully closed **15-minute**
  bars. Last historical candle closed **2026-10-10 18:15:00 UTC**.
- Primary test: frozen Project Zero **E1a taker-imbalance vs volatility
  baseline**, descriptive paired Brier delta; fixed **96 future** 15-minute
  observations per asset.
- GitHub source commit: `14107b2af8637d25f1eeaa172c304e843dd69a2c`.
  GitHub reports commit time **2026-10-10 18:19:26 UTC**, more than 24 hours
  BEFORE prospective test start. Commit is **UNSIGNED**. This is an externally
  observable hosted record, NOT independently cryptographically notarized
  preregistration.
- Planned prospective first test bar opens **2026-10-11 18:30:00 UTC**.
- Final held-out next-bar outcome cannot be observed before **2026-10-12
  18:45:00 UTC**.
- **No result exists yet**. The source commit does not mean a worker is running,
  a predictor is profitable, three trials are independent, or a science
  discovery occurred.
- Website shows these THREE as **STAGED / UNREVIEWED commitments** separately
  from the approved scientific evidence ledger, which remains empty.

### Frozen per-symbol identities

| Symbol | Private GitHub plan ID (SHA256) | Source CSV SHA256 | Bars |
| --- | --- | --- | ---: |
| BTCUSDT | `0a503fdd8e2e0570d001e0d195823e1861472066300cb7227ff7a3a4154a376f` | `dc6d5ae758d8ee668e6978b0f005e080467c60b4844fe141f57d1394b6a63cc8` | 999 |
| ETHUSDT | `c237502db53f68364b0c6bd70f269d1e21d101df76f402b4fdcabd40bc2be096` | `98584f76dcfc0bc4f5c718f7b8ce3d293903ca0ee33626088b8daba9a5421699` | 999 |
| SOLUSDT | `cc3227d439839cebec83d9f8ffd7e91309dfea551c1672cef444bc1d7136385c` | `ae92ccde05a72cb1a330670dede95658b7647fa3d4f0dbeafad1a4fc0dc563ed` | 999 |

Engine file SHA256 at the time of locking:
`f2d6895b349fa347a42a80e66b2c8042dfc2c237c537f7afca62f81476bded9c`.

E1a scientific PROTOCOL SHA256:
`0551e8bf4303b0da417b99a2a142c4b115dbe2b822c06e7eaf823a5da8fed0d3`.

Both are checked from actual GitHub Python source by the research code's
`audit-real-preregistrations` path; changing the model source or protocol
makes the frozen plan invalid under the strict validator.

## How to audit without fetching or spending

From VETO repository root on the v1.2 stacked draft branch:

```bash
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local audit-real-preregistrations

python -m unittest discover \
  -s research/financial_frontier_lab/tests -p 'test_*.py' -v

# Exactly six private files: three immutable plans + three raw train inputs.
# This is an import; it DOES NOT produce any prospective outcome.
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local import-real-preregistrations
```

The public website preview can show the Git-committed plan statuses and dates,
but **does not expose raw source CSVs**. Its static canonical public ledger
`frontier-ledger-v1.json` remains `forwardStudies: []`.

## What to do once the final next-bar label is actually closed

**Do not run before 2026-10-12 18:45 UTC.** The gate will refuse and the API
source may take a short time to settle after that clock boundary.

```bash
# BTC example. Same pair of commands for ETH/SOL using frozen plan hashes.
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  collect-e1a-future \
  --plan-id 0a503fdd8e2e0570d001e0d195823e1861472066300cb7227ff7a3a4154a376f \
  --allow-public-data-fetch

python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  evaluate-e1a-future \
  --plan-id 0a503fdd8e2e0570d001e0d195823e1861472066300cb7227ff7a3a4154a376f \
  --future-csv research/financial_frontier_lab/.local/prospective_future_0a503fdd8e2e0570d001e0d195823e1861472066300cb7227ff7a3a4154a376f.csv
```

The collector performs **one bounded, read-only public HTTP request** for
the EXACT frozen gap-plus-96-observation segment (plus final label bar). It
refuses missing, duplicate, reordered, invalid, still forming, or otherwise
mismatching records. It cannot change the already-Git-committed prospective
period or add new parameters after the fact.

Then the evaluator fits only on the original frozen 999 input bars, computes
paired Brier scores for precisely the predefined future rows and preserves the
original future CSV with SHA256 before writing an immutable one-result-only
record. These are exploratory results and must be scientifically reviewed;
there is no automatic public release and ZERO VETO execution authority.

## Remaining blockers and scientific limits

1. The GitHub Actions scheduler in the main VETO repository continues to fail
   with **startup_failure**, so nobody should claim an unattended 24/7
   forward research worker is running.
2. Three assets sharing the same exchange and period have strongly dependent
   macro/regime exposures, so 3 symbols do not mean 3 independent replications.
3. Local SHA hashes, an unsigned GitHub commit and a Binance API connector
   receipt are **not independent cryptographic market-origin signatures**.
4. The single E1a pilot and a 24-hour sample are not multiple-hypothesis
   adjusted, externally replicated scientific proof; original E1 full historical
   order-book L2 recovery has not been independently established.
5. Stored scientific archives in current GitHub Actions workflow expire at
   **14 days**. Durable institution-grade backup needs a separately authorized
   storage architecture.
6. The staged branch is part of a stack of **DRAFT PRs**. Nothing is merged
   into VETO main or the public production website by this work.

**Research-only. No real-money trading, paid LLM calls or investment guarantees.**
