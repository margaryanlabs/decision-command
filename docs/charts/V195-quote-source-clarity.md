# VETO Charts V195 — Quote-source clarity (staging only)

Baseline: integration/veto-charts-v177-work-research-paper-20261114 at 8a2b6cb5b689013b6e6fafe3c1849a30768e28b6.

## Why

Mobile walkthrough showed an indicative Hyperliquid MID quoted alongside a different candle-close price with little explanation. The numbers are independently observed and do not have to match. A user must not mistake MID for an executable trade or an old closed candle for a live quote.

## Implemented

- Give MID a visible "Indicative" / "Ориентир" label and retain its observed age.
- If a current MID exists, show the last closed candle price and UTC timestamp separately in the same quote area.
- On MID outage or non-MID providers, the original closed candle remains the headline (no invented price, unchanged source).
- Change the caption based on the actual candle receipt state: ready, replay, stale, error, loading, insufficient. Historical, stale and errored data always says "not live".
- Preserve source-price animation behavior, 8-second MID polling, 6-second timeout, 14-second staleness bound, closed-only analysis and all existing chart render mechanics.
- Apply scoped dark/light CSS, controlled mobile wrapping and a narrow override for the 8px glass-mode caption.

## Regression gates

- Run node --experimental-strip-types --test tests/veto-charts-v195-quote-readout.test.mjs.
- Run npm run typecheck:charts and matching Charts test suite.
- Browser inspect 320px, 360px, 390px, 430px and Fold desktop-layout width; both themes.
- Check ready Hyperliquid + valid MID; MID timeout; disconnected; stale candle; replay; loading; insufficient bars; switching instrument and exchange.
- Confirm the closed price remains tied to a verified candle, and that no source state is converted into an actionable order price.

## Integration boundaries

V194 mobile chart/Paper fixes remain in PR #831. V195 is independent and should be merged via conflict review after CI. This branch intentionally does not touch the Paper Bot, HELIX, V193 exchange adapters, Supabase, payments or production Render.

NO MERGE / NO DEPLOY until release manager clears staging and typecheck, tests and browser QA pass.