# VETO Charts V32 — Local Watch durability and cross-tab integrity

## Why this matters

Trading research software cannot claim a newly confirmed event is stored
when the browser has actually rejected a write. Nor can a stale tab silently
overwrite another tab's saved hypotheses. The existing V29–V31 local Watch
archive could report a confirmed Watch in the UI before persistence succeeded.

This V32 patch stays within the **draft PR #719**, extends the same local
Scenario Watch and does not modify production or trading infrastructure.

## Implemented

1. A pure archive guard (`src/domain/veto-watch-archive.ts`) validates the
   full browser-stored archive, preserves unknown/corrupt raw bytes, and treats
   missing (`null`) distinctly from empty string (`""`).
2. Writes use optimistic conflict protection: the stored raw bytes must
   still match the snapshot observed by this tab. An inter-tab change becomes
   `CONFLICT`, not a destructive overwrite. This is best-effort client-only
   conflict protection, **not a multi-writer transaction guarantee**.
3. No write occurs on hydration alone. Existing archive formatting/raw bytes
   remain untouched until an actual state change.
4. When a write is denied, unacknowledged or conflicted, monitoring stops and
   the in-memory UI rolls back to its last successfully stored watches.
5. A confirmation notification is emitted **only after** the exact new Watch
   state has successfully persisted and been read back, and only for a
   `WATCHING → CONFIRMED` transition. Hydrated CONFIRMED records never cause
   notifications.
6. Browser `storage` events from other tabs suspend this tab's write/watch
   operations. A distinct conflict warning explains what happened and offers
   raw archive export. No implicit merge or schema migration.
7. LocalStorage `SecurityError`, quota exhaustion, malformed JSON, unknown
   future schemas, duplicate watch IDs, and >10-watch archives fail closed.
8. In Replay mode or after storage failure, the cross-market Watch monitor
   visibly reports that checks are stopped instead of retaining READY.

## Regression checks

`tests/veto-watch-archive.test.mjs` has 10 cases covering absence vs
corruption, raw preservation, positive writes, stale-tab conflict, quota/
unacknowledged writes, incompatible records and component safety contracts.

**10/10 test bodies passed in an isolated JS V8 harness** running the
actual GitHub pure source with TypeScript syntax stripped and mocked UI
source-file reading. The standard `test:auto-charts` npm script includes
the new file, but actual Node execution, TypeScript typecheck, browser
interaction and Android tests are **not** certified by this result.

## Manual acceptance before release

- Normal live watch: create one, reload, confirm it is still present.
- Future consecutive closed candles: observe CONFIRMED only after storage
  succeeded, no duplicate toast on rehydrate.
- Block localStorage mid-session: status becomes unavailable, pending write
  rolls back, archive raw bytes are preserved when possible.
- Two open tabs: change watch archive in tab A; tab B detects conflict and
  must not overwrite A. Export and reload before further work.
- Corrupt raw JSON or empty string before opening: app disables writes and
  offers raw backup rather than resetting saved history.
- Replay: both polling and monitoring claims stop. Switching back to LIVE
  must not backfill unverifiable confirmations.
- Browsers where access to `window.localStorage` itself throws.
- Verify responsive mobile keyboard focus, exact thresholds and notification
  queue with actual source updates.

## Release status

**DRAFT / NOT RELEASE READY.** Client-local archive is never an immutable
market research audit. Authenticated server-side versioning, verified source
receipts, push delivery and distributed locking are separate engineering
milestones. Current GitHub Actions runner startup failures and the Vercel
rate limit still block exact-commit native build and browser QA.
