# VETO ZERO — offline prospective evidence ledger (research only)

**Scope:** local standard-library SQLite research journal. No Supabase, Railway, ClickHouse, exchange credentials, orders, paid AI, or production writes. This is **not** a replacement for old historical VETO databases.

## Why this exists

VETO already has research protocols and DB-clock prospective records. When hosting is paused, research can still run locally without inventing a live feed. The ledger separates a probability **recorded before a future outcome** from an event label **recorded after that window**. It freezes a simple comparison baseline, event-definition text, data-as-of timestamp, model version, and optional SHA-256 of *locally preserved input bytes*. Brier loss is reported descriptively for the resolved subset only.

The current CLI records **manual inputs**, not model-generated predictions or exchange quotes. No example result should be used as market evidence. Protocol is `veto-zero-prospective-local-v1`; BTC/ETH/SOL only; binary event target only.

## Quick start

From the repository root, using Python 3.12+:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite init
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite report
PYTHONPATH=services/veto_intelligence python3 -m unittest discover -s services/veto_intelligence/tests -p test_offline_evidence_ledger.py -v
```

Before a **genuine future event**, record a forecast using timestamps and probabilities from a separately validated model. Do **not** use hindsight or historical timestamps to simulate future observation. Fill the following placeholders with actual values:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger \
  --db .veto-zero/evidence.sqlite forecast \
  --id live-btc-001 --symbol BTC \
  --asof <last-observed-UTC-ISO> --target <future-outcome-UTC-ISO> \
  --probability 0.25 --baseline 0.12 --model risk-v1 \
  --source <local-source-reference> \
  --event-definition '<frozen-binary-event-rule>'
```

After the outcome window, record its observed label (`0` or `1`) using a dated source, then generate report and verify chain:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger \
  --db .veto-zero/evidence.sqlite settle \
  --id live-btc-001 --event 1 --observed-at <outcome-observation-UTC-ISO> \
  --source <outcome-source-reference>
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite verify
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite report
```

Optional: provide `--source-sha256` when **actual preserved input data** were hashed. Never invent a fingerprint.

## Scientific and security boundaries

- Forecasts require `target > local record timestamp` and `data as-of <= local record timestamp`. Outcomes require `observed_at >= target` and cannot be entered in advance by the CLI. Event definitions and baseline probabilities are frozen with the forecast.
- The SQLite triggers reject accidental edit and deletion. The SHA-256 hash chain detects ordinary content modifications, but a privileged person can rebuild the local database and hashes, alter the system clock, or forge source references. **No independent timestamp attestation, exchange attestation, or tamper-proof guarantee exists.** Independent receipts and external source verification are future work.
- Comparisons include only resolved forecasts; outstanding outcomes and survivorship/selection bias must be reported. Do not make scientific claims without full observation coverage, preregistration, long forward evaluation, uncertainty and replication.
- The `report` command does not imply validated alpha, trading profitability, recommendations, or trade authorization. No exchange or wallet integration is included.
- Local research files under `.veto-zero/` must remain out of Git; back them up separately and protect source datasets when appropriate.

## Release/test gates

Targeted offline tests are deterministic and have no network or paid dependencies. Full project CI, browser QA and production health are still separate gates. Do not merge merely because this module's tests pass.
