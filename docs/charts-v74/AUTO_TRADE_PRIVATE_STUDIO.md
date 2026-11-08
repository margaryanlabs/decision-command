# VETO Charts V74 / Auto Trade (NATIVE UI REVISION)

## Architectural correction after review

The earlier off-brand V74 standalone terminal was removed. Auto Trade is now a
**lazy in-page native overlay within the real VETO Chart**. It is not a second
site, has no separate navigation or brand header, and does not override the
existing chart, Inspector, market picker, VETO Lens, theme, replay, trade guide,
or mobile dock. Closing it returns to the same chart state.

- Base: `feature/veto-charts-v73-production-auth-telegram-20261108`
- Single entry point: `AUTO TRADE` button in the original VETO header
- Implementation: `src/components/charts/veto-charts-experience.tsx` lazy-mounts
  `src/components/charts/veto-autotrade-experience.tsx`
- V74 CSS: `src/components/charts/veto-autotrade.css`, entirely scoped
  and matched to the existing V18/V25 tokens and restrained coral accent
- **No** standalone `/veto-auto-trade` route, in main or review app
- All experimentation remains within the existing VETO Charts URL.

## Native surface

- Same VETO black/charcoal panels, muted steel separators, VETO coral
  selection/CTA, institutional monospaced price/receipt text.
- Custom virtual capital; BTC/ETH/SOL; Conservative/Balanced/Aggressive; four
  exploratory labels; play, pause, reset and playback rate.
- Candle replay with selection markers, equity line, P&L, win ratio,
  drawdown, per-trade explanation and activity journal.
- Real Trading visibly locked / Coming Soon.
- Narrow Android layout stacks existing-style cards and preserves
  VETO Charts mobile nav when overlay closes.

## Evidence integrity and outstanding work

All trades are **illustrative ex-post trades**: direction is chosen after the
candle is known. The simulated P&L is not empirical strategy performance.
The chart uses public closed Hyperliquid 5-minute bars when available,
otherwise an explicit SYNTHETIC SAMPLE fallback; it never silently presents
generated bars as market observations. Historical candle time is distinct from
the model's actual generation time.

This is **in-browser playback only**. The separate experimental server
backend drafted in PR #752 is not connected or deployed. Browser-close
persistence would require a cleanly owner-scoped server trial, independent from
existing real Paper Trading ledgers. Do not claim it is active yet.

## Release discipline

Development-only, no merge, public deployment or marketing.
To verify locally:
- `npm ci`
- `npm run typecheck:charts`
- `node --experimental-strip-types --test tests/veto-autotrade-v74.test.mjs`
- `npm run build:charts-review`
- Navigate to the original `/veto-charts` page and click the Auto Trade button.
- Test open/close returning to identical chart, selected asset carry-over,
  desktop/mobile touch, ESC, scroll lock, invalid capital, and unavailable data.

Full CI/browser verification is pending as the GitHub/Vercel check currently
fails at startup due to account infrastructure/build limits.
