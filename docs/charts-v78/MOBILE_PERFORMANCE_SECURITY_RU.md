# VETO Charts V78 — SVG/mobile performance and dependency audit
_Date: 2026-11-08 • Owner: VETO Charts / Labssss Render • Source: V73+V78 working branch_

## Changes that actually ship
- Reuse one receipt timestamp -> candle index per immutable verified OHLCV slice. A pan or pinch no longer rebuilds the entire close-time Map.
- Use the same O(1) close-time index for pinned candles and comparison anchors.
- Memoize fixed, point-in-time V61 candle context and V62 effort analysis across crosshair motion.
- Replace allocating/filtering/sorting all evidence zones on selection with a single O(n) scan. Preserve the previous distance/oldest-confirmation/stable-order ranking.
- Reject invalid historical confirmation timestamps (including NaN) instead of treating them as eligible.
- Do not change candle prices, analytics, confirmedAt boundaries, source receipts, drawing anchors, watchlist, trading decisions, zoom geometry, appearance, animation, or order execution.

## Regression controls
- `tests/veto-charts-v78-render-index.test.mjs` checks receipt indexing, impossible future evidence, equal-distance stable ties, malformed inputs, and 80 deterministic source-registry comparisons against the prior stable-sort implementation.
- Existing V73/V74/V75/V76/V77 tests remain in the Render build chain.
- `npm run typecheck:charts` and `npm run build:charts-review` are mandatory for deployment.

## Dependency security — production vs build tooling
Observed in the real Render build after `npm ci`:
- `npm audit --omit=dev --json`: **0 vulnerabilities** in the production dependency tree.
- Full `npm audit --json`: **7 moderate**, **0 high** and **0 critical**.
- Affected build/lint toolchain: `typescript-eslint`, `@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser`, `@typescript-eslint/type-utils`, `@typescript-eslint/typescript-estree`, `@typescript-eslint/utils`, `minimatch`.
- Reported underlying minimatch advisory: https://github.com/advisories/GHSA-g3hv-75wg-m249 (globparts amplification / potential DoS).
- npm proposed a semver-major fix/different `typescript-eslint` version; no blind `npm audit fix --force` was applied. Keep the lockfile pinned while isolating and verifying a safe toolchain-only upgrade in a future controlled branch.

## Verification and caveats
- Successful CI/typecheck and Render `live` confirm code was accepted by build and hosting; this is NOT an on-device frame-rate benchmark.
- Dynamic page loading, pan/pinch responsiveness, WebGL/Android-specific rendering and authenticated email OTP flows still need a real browser/device smoke test.
- Telegram, legacy V10, and institutional VETO Intelligence are not changed.
