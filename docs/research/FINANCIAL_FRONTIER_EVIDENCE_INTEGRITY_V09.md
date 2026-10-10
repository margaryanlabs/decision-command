# FINANCIAL FRONTIER v0.9 — SCIENTIFIC EVIDENCE INTEGRITY

**Margaryan Labs / Project Zero / VETO Intelligence**  
**Status:** Research-only staged implementation, no automated scientific discovery, no trading.

## Why this is necessary

An archive restoring successfully is **not** the same as a scientifically
reproducible experiment. The current 15-minute research worker overwrites the
single local `binance_futures_<symbol>_15m.csv` file every day. Prior missions
retain only their **source SHA256 fingerprint**. Unless every earlier raw CSV
is separately retained, their full original calculation cannot be replayed.

Earlier website pages displayed exploratory P04 findings without canonical
raw source hashes. The public interface must neither inflate that report into
a proven discovery nor imply all archived missions remain reproducible.

## v0.9 implementation

Added `research/financial_frontier_lab/evidence_audit.py`: a bounded,
**offline, read-only** verifier, designed to stop immediately on an impossible
scientific evidence chain.

It independently checks:
- SQLite `PRAGMA quick_check`; required research tables.
- SHA256 of immutable SQLite experimental payloads, their embedded
  `result_sha256`, experiment identity and strictly `RESEARCH_ONLY` status.
- Scientific cycle hash, experiment foreign reference, zero discoveries and
  blocked production authority.
- Mission identity hash and saved payload hash, verified referenced cycles,
  1–3 allowlisted research markets and blocked trading authority.
- Scientific Memory content hash and inclusion references to real missions;
  no unsupported independent-replication claim.
- Worker receipts, linked completed mission/memory, zero authority to spend,
  publish or trade.
- Current source receipt–CSV SHA256 equality, UTC acquisition time after
  the *closed* last bar and allowlisted venue/symbol.
- Private immutable historical source files `datasets/<sha256>.csv`,
  ensuring their raw bytes match their filenames and remain replayable
  after the live acquisition CSV is overwritten.

## Scientific distinction: checksums vs replay vs independent confirmation

The resulting report provides:
`missionSourceFingerprints`,
`availableRawSourceFingerprints`,
`missingRawSourceFingerprints`,
`fullHistoricalReplayAvailable`.

If 8 missions reference 8 distinct raw CSV checksums but only the most recent
CSV is retained, **7 previous source datasets are missing**; the source count
does not magically become 8. Their saved model summaries remain inspectable,
but their original result cannot be recomputed in full from the archive alone.

This means `fullHistoricalReplayAvailable` may be false even though the
SQLite rows and mission hashes pass local consistency verification.

**Important:** a locally available raw CSV is still NOT proof of authentic
Binance-origin data, a licensed historical L2 archive, true independence,
predictive edge or discovery of a scientific law.

## Commands

```bash
# No network, no paid AI, no writes or trading credentials.
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local evidence-audit

# Private archive creation is now gated on an evidence audit:
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  checkpoint-create --archive /tmp/research-checkpoint.zip

# Only after authorized scientific/privacy review:
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  publish-ledger --approve-publication
```

The scheduled GitHub Actions worker now checks the complete research evidence
chain **before** creating a successor checkpoint; corrupted provenance is not
quietly carried into the next daily run. This mechanism itself remains
**NOT RUNNING** while repo-wide GitHub Actions ends in `startup_failure`
before starting any jobs.

The VETO public Research Command Center now contains an **Evidence Integrity**
card inside the experimental history. It displays real audited local source
coverage and explicit missing-history warnings **only** if human reviewers
published a verified research ledger. Until then, the initial editorial
`frontier-ledger-v1.json` deliberately contains
`"integrityAssessment": null`.

## Remaining independent blocker

**Raw-source freezing is now implemented for FUTURE runs.** Each validated
instrument's CSV is saved privately under `datasets/<sha256>.csv` before a
subsequent acquisition can overwrite `binance_futures_<symbol>_15m.csv`.
The private v0.8 checkpoint file allowlist now includes these frozen files;
an evidence audit checks their SHA256 and alignment before marking a source
available for replay. Existing source files that were never archived are not
magically recovered, and missing fingerprints remain reported transparently.
The archive has a strict 180-dataset cap and checkpoint byte limits, requiring
a controlled retention/rollover policy. **Durable** storage remains a separate
blocker because GitHub artifacts in this workflow expire after 14 days.

No part of v0.9 changes the VETO trading engine, account permissions,
production risk governance, Supabase tables or paid API plans. It does not
self-publish scientific articles or produce guarantees of financial returns.

## Validation
```bash
python -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v
npm run typecheck
npm run test:design-system
npm run build
```
