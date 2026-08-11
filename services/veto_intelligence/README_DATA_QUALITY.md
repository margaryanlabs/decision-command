# VETO Data Quality Gate

V23 adds a fail-closed trust layer before Market Safety and Tactical Shadow are allowed to carry normal confidence.

## Inputs

- primary order-book freshness
- crossed/locked/invalid book detection
- visible top-10 depth sufficiency
- cross-venue coverage
- cross-venue price consensus
- trade event ordering

## Status

- `GOOD` — normal Market Safety/Tactical evaluation
- `DEGRADED` — Market Safety cannot remain CLEAN; tactical action becomes `WAIT_OR_REDUCE`; confidence capped at 0.49
- `INVALID` — Market Safety is forced to `VETO`; tactical action becomes `SKIP`; confidence capped at 0.20

The raw market verdict is never strengthened by poor data. Data-quality state and reasons are persisted into signal evidence and feature snapshots for later calibration and audit.
