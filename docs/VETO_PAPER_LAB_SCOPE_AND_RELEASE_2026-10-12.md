# VETO Paper Lab · Phase 1: manual evidence-gated paper practice

## Location / limits
- **Existing app only:** authenticated `/bots`, expandable "PAPER LAB / MANUAL SIMULATION" workbench.
- One globally selected production asset (BTC/ETH/SOL/BNB/XRP/DOGE/AVAX/LINK/SUI/AAVE); no cross-asset silently picked admission.
- Virtual cash starting balance $100, $1k, $10k, $100k or $1m. BUY / CLOSE (long only).
- Only **verified recently observed public Hyperliquid** price/context provenance through existing `marketEvidenceFresh`: 15s price and 45s context. Missing, stale, demo, future or wrong-symbol marks block any virtual fill.
- **Indicative cash-funded synthetic exposure**, *not* real spot delivery, exchange fill or futures settlement. No funding, spread-depth queue, borrow, liquidation, mark-index basis, taxes or independently executable price model. Fees=10bps and adverse slippage=5bps, both FIXED assumptions.
- At most 25% paper-equity exposure; no leverage, shorts, real orders, provider credentials or adaptive automatic model execution.
- Client event journal: action time, source observation time, executed modeled price, quantity, fees, exposure, cash and realized net P&L. Graph uses only action events—no invented interim mark curve.
- Browser **sessionStorage scoped to the tab and asset**, not an account-linked server ledger: a different signed-in user in the same tab may still see this sandbox until it is reset or the tab closes. Not validated against tampering or synchronized to devices.
- The local mode slider/kill switch is NOT an authenticated server control; the Agent only displays PAPER AUTHORITY if an independently fresh server record reports matching mode and READY. The practice sandbox has **no such authority** and remains separate.

## Existing systems kept distinct
| Surface | Source/authority |
| --- | --- |
| This Paper Lab | Tab-only virtual BUY/CLOSE derived from fresh Hyperliquid marks; no empirical proof. |
| `/forward-paper` | Existing server prospective *research* and its own opt-in/authorization/publication requirements. |
| `/behavior-memory` | Persisted VETO decisions; **never** polluted by browser paper fills. |
| `/analytics` | Account ledger/observed outcomes only, never populated from local sandbox simulation. |
| `/bots` Agent | Server-authoritative Bot Control + Trade Admission and Risk, never changed by local practice. |

## Release checks
- TypeScript strict typecheck / production Vercel build.
- `npm run test:paper-session` (no API calls): trade math with two adverse execution costs, realized P&L consistency, event ordering, 25%-of-equity exposure, invalid size, no short, untrusted/stale/future/DEMO/wrong-asset denial, tab-session schema bounds.
- Existing `npm run test:institutional`, `npm run test:decision-experience`, `npm run test:design-system`.
- Visual QA: `/bots` desktop/mobile, RU/EN, blocked quote, fresh quote, null server controls, reset confirmation, browser refresh, multi-asset switching and graph one-point state.
- No user order or production DB write should result from any Paper Lab action.

## Phase 2: server-managed Paper Lab (not delivered by Phase 1)
- Owner-scoped Supabase paper accounts/ledger with RLS, monotonic event IDs, accounting consistency, idempotent request IDs and server-derived fills.
- Explicitly capture instrument type/venue/clock/quote provenance; maintain source-vs-receipt distinction. Independent fill quality and cost models must be tested before model promotion.
- One manual and automated paper strategy executor sharing immutable fills, controlled by **server** policy/kill switch, never localStorage.
- Risk aggregation, closed/open positions, leverage rules only where modeled and documented, equity drawdown and prospective replay.
- Compare multiple frozen protocols with common observation windows and benchmark. Distinguish backtest, registered forward and real execution.
