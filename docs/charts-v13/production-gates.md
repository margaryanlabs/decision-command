# VETO Charts V13 — Production release gates

**State: NOT CLEARED FOR PRODUCTION.** This document applies to the
isolated Chart First Render static preview, not to the separately operated
VETO Intelligence backend or its production authorization stack.

## Audited evidence

On the isolated Render preview build, npm audit (against the installed
package-lock) reported:

| Scope | All severities | High | Critical | Verdict |
|---|---:|---:|---:|---|
| All installed packages | 21 | 5 | 1 | BLOCK |
| npm runtime dependency graph (--omit=dev) | 4 | 3 | 0 | BLOCK |

Concrete flagged packages: `brace-expansion`, `launch-editor`, `shell-quote`,
`source-map-js`, `vite`, `zod`. The audit CLI reports *package names,
installed lockfile versions, vulnerable ranges and npm's fix recommendations*.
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
Examples of packages requiring extra care:
- `source-map-js` before 1.2.2: indexed source-map offset validation; assess
  patch >=1.2.2 through the exact transitive dependency tree.
- `vite` pinned to 8.1.5: multiple development-server advisories. Evaluate
  an updated supported Vite 8.x release and plugin compatibility.
- `zod` at 3.25.76 in the direct tree: available major 4.x security
  remediation may require an API compatibility migration.
- `shell-quote` at 1.10.0: critical command-injection advisory fixed in
  newer package releases. Investigate its `launch-editor` dependency path.
- `brace-expansion` and `launch-editor`: inspect audit details, patched
  versions and transitive import paths before pinning fixes.

References (verify again before action):
- https://docs.npmjs.com/auditing-package-dependencies-for-security-vulnerabilities/
- https://github.com/vitejs/vite/security/advisories
- https://github.com/advisories/GHSA-68fv-2mgg-jv7q
- https://github.com/advisories/GHSA-pqg4-j6r4-53mv

## Independent release blockers

1. **Real browser execution:** Playwright on Chromium at 360, 390, 768,
   1440 and 1920 CSS px, with fixture-captured Hyperliquid API responses.
   Capture screenshots and page errors; test Scenario selection, A/B
   evidence, replay, source failure, focus, future-only pan and fast pan/pinch.
   A committed Playwright test is *not* evidence it passed.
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
