# V200 / quote UTC + mobile controlled More hotfix

Scope: integrated V199 only; staging branch is `feat/veto-charts-v200-integration-type-safety-20261115`.

## Exact bugs

- V198 used `setMoreOpen(open=>!open)` though its alias has type `onSecondaryOpenChange?: (open:boolean)=>void`; TypeScript emits TS2345 on this contract. The correct passed value is `!moreOpen`, with no state updater involved.
- V195 trusted a finite candle epoch as a valid Date. `new Date(1e20).toISOString()` throws RangeError. V200 uses the pure `v200ClosedBarUtc` guard; invalid epochs return null and the previous NO CLOSED BAR fallback remains.

## QA evidence

- Actual isolated TypeScript 5.8.3 repro produced TS7006 / TS2345 on original `onSecondaryOpenChange(open=>!open)`.
- Exact Git blob `c87e42e0ddb48cb18ba404a7fd222b670b82fa17` of V200 helper: 3/3 Node 22.16 tests passed; isolated strict tsc passed.
- New committed regression suite `tests/veto-charts-v200-integration-hardening.test.mjs` is not yet executed in a full checkout.
- Do not report full build or browser QA green. Existing GitHub CI startup failures and Vercel rate limits remain blockers.

## Gate to merge and release

Run the full chart-specific `npm run typecheck:charts`, V194–V200 Node tests and complete production build on the exact merge candidate; device QA at 320, 360, 390, 430 and Fold widths with dark/light, invalid bar UTC, MID outage, disabled evidence, Lens/Decision/More collisions, real server Paper records. Integrate with current central release branch only after all checks.

Rollback is limited to V200 commits. No database, credentials, bot or money changes.
