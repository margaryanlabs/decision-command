# FINANCIAL FRONTIER — RESEARCH CHECKPOINT v0.8

**Margaryan Labs / Project Zero → VETO Intelligence.**
This is a small, conservative step toward continuity of scientific memory across
GitHub-hosted runners. It is **not** a production database or a continuously
running research institute. All research/trading authority remains `BLOCKED`.

## What changed

A worker running on an ephemeral GitHub-hosted runner previously forgot its
entire local `registry.sqlite3`, `missions/`, `scientific-memory/` and source
receipts when the runner was destroyed. Each daily run would start fresh,
preventing the overlap-aware v0.7 memory from working across days.

The new `checkpoint.py` creates a ZIP **private evidence checkpoint** with a
complete file inventory and SHA256 checksums. It captures the SQLite registry
through its native `backup()` API so committed WAL writes are not silently
lost. It limits names, file types/counts and total decompressed bytes, rejects
symlinks and unsafe ZIP entries, tests every hash, and restores into a **new,
nonexistent directory** only. A wrong or corrupted archive fails closed with no
partial home directory. It intentionally excludes `agent-reviews/` because that
folder can contain private, unreviewed AI prompts/responses. The archive still
contains research datasets (raw 15-minute candles), and is **not public**.

## Manual demonstration — no third-party services

```bash
# After an actual scientific cycle/mission has created .local/registry.sqlite3:
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  checkpoint-create --archive /tmp/research-checkpoint.zip

# Restore ONLY into a NEW, NONEXISTENT destination:
python -m research.financial_frontier_lab.cli \
  --home /tmp/frontier-restored-research \
  checkpoint-restore --archive /tmp/research-checkpoint.zip

python -m research.financial_frontier_lab.cli \
  --home /tmp/frontier-restored-research memory
```

On an initialized GitHub Actions default-branch worker, the restore script
`scripts/financial-frontier-restore-checkpoint.sh` uses **read-only**
`actions:read` permissions to discover the most recent unexpired artifact
named `financial-frontier-checkpoint` from this same repository's `main`
branch and exact approved worker workflow path. It downloads the candidate to
the temporary directory, reads only the exact expected ZIP entry, bounds its
size, runs independent checkpoint verification, and restores research history
**before** acquiring new market bars. After the bounded scientific worker
executes, a new private checkpoint is generated and uploaded. The runner never
pushes code, updates VETO production, makes orders or publishes to `/research`.

The activity remains research-only even if previous workers returned positive
descriptive Brier differences; repeated overlapping windows are still
non-independent samples. The archive fingerprint is a **local tamper
indicator**, not an external provider signature or proof of scientific
integrity.

## What this does NOT solve

1. **GitHub Actions is still broken.** The repository has repeated
   `startup_failure` with zero jobs. The new workflow script cannot execute
   until Actions policies/runners/account usage are fixed and the stacked
   research branches are reviewed into `main`.
2. **Not durable storage.** GitHub Actions artifacts currently retain only
   **14 days** in this workflow. Repeated successful daily jobs may carry the
   latest archive forward, but a pause beyond the retention window or
   cancellation can lose the only checkpoint. If the helper sees no prior
   artifact, it prints an explicit history/continuity warning; it cannot
   distinguish first boot from expired historical records. Human verification
   and an independent long-term backup are required before relying on it.
3. **No external data authentication.** A checksum alone cannot show
   whether Binance data was complete, licensed or valid.
4. **No history of private AI conversations.** Those are deliberately excluded.
   Retain separately only under a privacy reviewed policy.
5. **No permanent scientific discoveries.** E1 historical L2 remains
   unvalidated; E1a proxy effects remain exploratory and cannot govern VETO.
6. **No automatic scientific publication.** The website still displays the
   last explicitly reviewed `public/research/frontier-ledger-v1.json`
   snapshot, not this private file.

## Verification gates

```bash
python -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v
npm run typecheck
npm run test:design-system
npm run build
```

The added synthetic tests cover ZIP member path traversal, edited scientific
payload checksums, symlink refusal, SQLite committed-WAL recovery, no
overwrite, private model exclusion and preservation of real registry rows.
**Do not claim these tests passed until the Python suite actually executes.**

Before institutionalizing the lab, set up a dedicated access-controlled
long-lived research archive with versioned retention, independent
restore drills and documented operating cost. That can be a dedicated managed
object store, but choosing a provider and its billing is a separate decision;
this PR does not provision paid services.
