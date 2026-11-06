# VETO Charts V49 — Auth on Demand / Lightweight Live Chart

Date: 2026-11-06. Stacked on V48 PR #724. Draft, no production/main changes.

## Discovery and goal

V48 measured initial index JS of 279,101 B, deferred chart route of
262,595 B and a large separate Supabase SDK chunk of 207,535 B.
The SDK was still imported at module scope by the always-mounted
`veto-charts-context-panel.tsx`, despite ordinary chart inspection and
most rule-based Ask VETO requests not requiring authenticated storage.

## Code change

- Context panel no longer imports `supabase` at file load.
- Only a user-initiated **recorded-history** question that passes the
  existing `isRecordedChartHistoryQuestion` and Replay guard triggers
  `import('@/lib/supabase')`. Ordinary rule-based questions never need Auth.
- The dynamic import, auth session and server response all race against
  the existing cancellation signal and 15-second hard deadline. A market
  or timeframe change still invalidates late server receipts.
- Prospective Market Memory remains lazy and can independently request
  the authenticated SDK when that module is opened.
- Local Scenario Watch remains eagerly mounted and keeps evaluating new
  closed bars while the page is open. No claim of background push alerts.
- The existing Hyperliquid OHLCV fetch, validated source receipts, stale
  data invalidation, conditionality and Replay causal guarantees remain
  unchanged.

## Verification plan

- Native source contracts: `test:charts-auth-v49`, ensuring the SDK
  import occurs after recorded-history intent and is guarded by abort.
- Extended real Chromium `test:charts-browser-v48` to verify no Supabase
  SDK is downloaded on legal pages, initial BTC chart, ordinary Ask VETO,
  Radar or Research; SDK downloads only after explicit Memory navigation.
- Compare actual per-chunk Vite output with V48 baseline; distinguish
  JavaScript transferred on first chart visit from total output bytes.
- `npm run audit:charts-deps-v49` reports the npm advisory tree read-only.
  Do not force-upgrade transitive dependencies or claim a security fix
  solely from this report.
- Rerun prior mobile, market source and full release gates before merge.

## Not ready until verified

Actual Render logs/Chromium will determine whether Supabase is truly
deferred and that no desktop/mobile UI regressions occurred. Native
full `qa:charts:production`, physical Android, operator identity,
Supabase/Neon staging, RLS and security review are separate prerequisites.
