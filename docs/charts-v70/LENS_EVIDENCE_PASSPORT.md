# VETO Charts V70 — Lens Evidence Passport (no Supabase)

Base: V69 #745. Isolated source-bound, bilingual visual clarification of the existing VETO LENS. **No trading authorization, no change to OHLCV, Decision Engine, Scenario Watch, replay, server data, subscriptions, auth, production aliases or user records.**

## Implemented
- One concise "ПАСПОРТ ДОКАЗАТЕЛЬСТВА / EVIDENCE PASSPORT" inside the selected Lens object's **existing** overlay. No new dialog, no obstruction of candle gesture paths, no duplicate chart.
- The pure validator \`buildVetoLensPassport(context, selected)\` checks market/interval/selected ID, exact snapshot as-of, READY closed-bar source, expected provider and algorithm version, valid object and anchor prices, every anchor index and bar close time, every confirmation time and candle reference, and no future data.
- States: **CONFIRMED** for sourced observed levels/structure; **CANDIDATE** for SHIFT? only; **WITHHELD** when current source evidence is incomplete, corrected, stale, foreign or broken.
- The card states *what is actually known*, anchor count, UTC confirmation time, last verified close, source Hyperliquid/candleSnapshot, historical reconstruction label (for Time Machine) and one explicit limitation for each object class.
- A candidate SHIFT? never receives a confirmed-reversal claim or probability.
- The footer's green verification indicator is no longer unconditional: WITHHELD is visibly a warning.
- Compact safe styling on Android, no new CSS touching \`.v10-chart\`, reduced-motion support.
- Node source-bound and fault-injection tests plus Playwright 390/1440 checks integrated into both review and strict production gates.

## Test plan (not claimed to pass until run)
\`\`\`sh
npm run test:charts-lens-passport-v70
npm run typecheck:charts
npm run typecheck
npm run build:charts-render
# On Linux/Ubuntu with installed Chromium dependencies:
npm run qa:charts:review-browser
npm run qa:charts:production
\`\`\`

Physical Android: tap verified BTC 4h S/R level, open Lens, read compact card, expand full explanation, ensure candle viewport remains unchanged, dismiss, pan/pinch. Repeat with current unavailable source, SHIFT? candidate, Replay, symbol/timeframe switch and an updated/corrected OHLCV response. No old proof may persist as a valid new-slice receipt.

## Beyond V70
- V71: coherent release QA for V67–V70 (test execution, physical Android, preview with exact SHA). Existing Vercel account is at daily deployment free-limit and prior Chromium on Vercel lacked OS library. \`READY\` static preview ≠ production QA.
- V72: deeper order-book evidence with actual scope/timestamps, not inferred stop locations.
- V73: nonoverlapping independent walk-forward groups for V69 benchmark; never infer predictive skill from overlapping origin windows.
- V74: commercial security release gating, host/account/entitlements only after Supabase is restored.

## Trust boundary
An active candle-derived level is evidence of past observed structure, not proof that any trade will succeed. A source fingerprint is an integrity marker, not cryptographic authenticity, and a local function is not permission to redistribute third-party market data.
