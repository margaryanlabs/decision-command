> Updated after the Zod 4.6.7 and Vite 8.3.5 migrations. The original audit had 21 advisories (5 HIGH, 1 CRITICAL); the latest installed dependency audit has **14 moderate, 0 high and 0 critical**. This is an npm dependency-gate PASS, **not** the completion of all production security and operational checks.

# VETO Charts V13 — Production release gates

**State: NOT CLEARED FOR PRODUCTION.** This document applies to the
isolated Chart First Render static preview, not to the separately operated
VETO Intelligence backend or its production authorization stack.

## Audited evidence

On the isolated Render preview build, npm audit (against the installed
package-lock) reported:

| Scope | All severities | High | Critical | Verdict |
|---|---:|---:|---:|---|
| All installed packages | 14 | 0 | 0 | PASS (high/critical gate only) |
| npm runtime dependency graph (--omit=dev) | 0 | 0 | 0 | PASS |

The last HIGH issue was the direct `zod@3.25.76` dependency.
It is now pinned to patched **`zod@4.6.7`**, and npm's lockfile
deduplicated three nested Zod copies. `npm ci`, all-app `tsc --noEmit`
(after TanStack route generation), **141** chart tests, and **3** audit
tests passed on isolated Render preview. Vite is pinned to `8.3.5`;
transitive versions of `brace-expansion`, `launch-editor`, `shell-quote`
and `source-map-js` were previously patched using npm-generated
package-lock metadata. The audit CLI reports *package names, installed
lockfile versions, vulnerable ranges and npm's fix recommendations*.
It is run in preview-report mode during the Render build, but **that mode
must not be accepted as security clearance**. A Vite development-server
advisory may not be directly exploitable in the static artifact; that must
be separately assessed rather than ignored. `--omit=dev` classifies npm
dependencies and is not a browser bundle analyzer.

Commands from the repository root, with Node/npm and an npm registry:

```bash
npm ci
npm run audit:charts:report       # advisory inventory; preview only, does not block
npm run audit:charts:gate         # FAIL CLOSED on HIGH, CRITICAL or unavailable npm audit
npm run typecheck:charts
npm run test:auto-charts
npm run test:charts-security
npm run build:charts-render
npx playwright install chromium
npm run test:charts-v11-browser   # must actually execute before release
```

Before modifying dependencies, review exact dependency origins and resolve
the vulnerability with a reproducible package-lock change. No automated
`npm audit fix --force`, no empty allowlist and no pretend green status.
Current dependency remediation status:
- Resolved: `shell-quote@1.12.0`, `source-map-js@1.2.2`,
  `launch-editor@2.14.2`, corrected brace-expansion copies,
  nested `zod@4.6.7`, and Vite `8.3.5`. Changes came from isolated
  npm registry probes followed by successful checked-in `npm ci`,
  typecheck, **138** chart tests and Vite preview build on Render.
- Resolved: direct Zod migrated from `3.25.76` to `4.6.7` using
  an isolated npm-generated lock proposal, not a forced override.
  A source scan found no direct Zod imports in 808 project script files.
  The full project TypeScript compile passed after TanStack route-tree
  generation. Full cross-project runtime/integration tests remain open.
- 14 moderate dependency advisories remain; assess them independently.
- The `--omit=dev` graph is a package-tree classification, NOT a proof
  that the vulnerable code is shipped in the browser.

References (verify again before action):
- https://docs.npmjs.com/auditing-package-dependencies-for-security-vulnerabilities/
- https://github.com/vitejs/vite/security/advisories
- https://github.com/advisories/GHSA-68fv-2mgg-jv7q
- https://github.com/advisories/GHSA-pqg4-j6r4-53mv

## Verified browser evidence

- On 2026-11-04 Render executed Playwright using Chromium **151.0.7922.34**
  against the built React static preview, with captured Hyperliquid BTC/4H
  fixture and pinned capture time. **PASS** at CSS viewport widths
  **360 / 390 / 768 / 1440 / 1920** on final clean test commit
  `b95ea638`. Render deployed that exact head as **LIVE**.
- The 390px Chromium touch simulation confirmed a real multi-move swipe on
  the observed candle plot increases right-side empty-time slots without
  inventing candles. An earlier single large move from the scenario-label
  region failed because the test started on an interactive badge; the
  corrected test starts on candle space and passes.
- Covered: responsive composition, future-space button, scenario selection,
  conditional rail, source-backed evidence, timeline Replay, Inspector,
  locale changes, modal dismissal, reduced motion, mobile focus mode and
  avoidance of page overflow. This **does not** certify actual Samsung GPU
  performance, physical touch feel, Telegram WebView or live exchange errors.

## Independent release blockers

1. **Browser breadth:** Continue automated coverage for exchange source
   outages/recovery, slow networks, real cross-market switching and
   high-frequency multi-touch sequences. Existing five-viewport Chromium
   QA now runs in the Render preview build and reports a separate PASS/FAIL
   verdict; preview publishing remains allowed if this diagnostic QA fails,
   whereas the production gate command must fail closed.
2. **Android and Telegram WebView:** manually exercise touch capture,
   moving from candles into future-only space, pinch zoom, focus, keyboard
   insets and dismissing Inspector. Check actual FPS/jank on target devices.
3. **Market source health:** stale/incomplete/invalid exchange candles
   must never display a trade-like conclusion, and future scenario
   confirmations must only count two consecutive actually observed closes.
   Verify source outage and recovery behavior under realistic latency.
4. **Security and privacy:** validate static artifacts (no secrets, auth
   tokens or server routes), security headers on eventual production domain,
   API source/legal policy, and persisted user data recovery.
5. **Release and operations:** monitoring, incident owner, rollback,
   deployment reproducibility, availability alerting, and a rollback
   rehearsal before accepting live users.

Only after **all gates** have evidence should a production PR be opened.
The Render service `veto-charts-v10-review` has manual deploy and
autoDeploy OFF; do not promote this static preview to production simply
because its provider reports LIVE.
