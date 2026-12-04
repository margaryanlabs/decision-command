# HELIX Private — V244 Execution Evidence & Release Gate
Date: 2026-11-23
Branch: `feat/helix-execution-evidence-v244-20261123`
Depends on: PR #943 (`feat/helix-live-risk-exchange-v243-20261123`) at `7e92be188970b29b43777a23b298c1cb22dba7ef`
Status: Draft implementation. **Not deployed. Not complete production QA.**

## Product intent
HELIX Private is a premium $149/month trading intelligence/real-execution product, where authorized live orders are primary and Paper is secondary. In Stage 3/4 we added a source-identified public-market candle terminal and a server-recorded account/run passport. Stage 5 must distinguish the three evidence grains and never silently merge them:

1. **Observed market candles:** public venue/instrument/timeframe; not selected account, trade fill, bot decision or executable authorization
2. **Selected live account position snapshot:** Binance Futures owner + accountId + base symbol; verified against the provider for this account; price, size, unrealized PnL, optional conditional orders and symbol-wide funding
3. **Owner-wide managed futures order ledger:** strategy HELIX entries with order IDs, reported fills, fees and realized PnL. Existing endpoint exposes owner-wide rows and cannot safely be attributed to the currently selected account unless the ledger carries a confirmed account ID. Do not label the ledger as account-scoped or use it to compute net HELIX performance.

## Existing facts verified from repository
- `GET /api/charts-live?view=futures-position&accountId=...&base=...` calls `readChartsFuturesPositionSnapshot(owner.id, accountId, base)`.
- Server requires valid owner and account, live account mode, Binance venue and a non-revoked connection, plus BTC/ETH/SOL only. It then uses the signed Binance Futures API.
- `readBinanceFuturesPositionSnapshot` retrieves `/fapi/v3/positionRisk`, `/fapi/v1/openAlgoOrders`, and `/fapi/v1/income` (FUNDING_FEE, past 24 hours). The position response is required; optional endpoints may independently be `null`.
- Funding is **symbol-wide for that account**, NOT attributable specifically to a HELIX bot or safe to use as a managed-risk receipt.
- The owner-wide Futures ledger reads from `vc_live_read_managed_futures_ledger` through a server-side RPC and requires owner verification.
- The existing Live control uses the same owner-scoped `api` function with session bearer token. No new trade execution endpoint is required.

## Stage V244 implemented
- `src/domain/veto-helix-evidence-v244.ts`: structural validation of provider position observations. Must match selected instrument exactly; reject malformed decimals, invalid sides/types, future timestamps and malformed optional funding/conditional rows. Unknown optional data remains `null`, never `0`.
- `src/components/charts/veto-helix-execution-evidence-v244.tsx`: premium selected-account evidence panel with explicit account, market, instrument, source and UTC observation time. Binance Futures only for BTC/ETH/SOL and supported account status. On-demand verified fetch with error and loading states, 120-second stale indicator, position metrics, conditional-order details, symbol-specific 24h funding and material evidence explanations.
- `src/components/charts/veto-live-bot-controls.tsx`: evidence panel wired inside the authenticated HELIX BotForm for the **same owner, selected accountId, market and base** using the existing API, not a second login or a fake user token. Keyed on owner/account/market/base so switching contexts resets old values and aborts pending work. Existing non-HELIX FuturesPosition remains unchanged.
- The existing owner-wide managed futures ledger is explicitly labeled as all-accounts scope in HELIX, to prevent false attribution to the selected account.
- `src/components/charts/veto-helix-evidence-v244.css`: premium scoped obsidian/graphite/burgundy layout with keyboard support, mobile/Fold breakpoints and reduced-motion support.
- `tests/veto-helix-execution-evidence-v244.test.mjs` registered in the existing `npm run test:helix` suite; covers strict data parsing, unknown vs confirmed zero, freshness, owner/account/market/base scope and preservation of emergency/stop/start controls.

## Preserve existing behavior
- No changes to Supabase schema, membership, billing, account credentials, live execution policy, Risk Firewall, strategy releases or order submission endpoints.
- No live orders were placed, cancelled or altered by this PR.
- No invented PnL, balances, orders, account mapping or market data.
- No forced paywall replacing the restored Command Center; #938 recovery stays intact.
- A bot pause, stop or emergency does not prove the exchange position is flat.

## Full release acceptance gate (required, outstanding)
- [ ] `npm run test:helix` including V240–V244 on exact combined head
- [ ] `npm run typecheck` / `npm run typecheck:charts`, Vite/Nitro production build
- [ ] Backend tests against Binance test fixture: valid LONG/SHORT positions, non-position, malformed mark, optional conditional/funding failures, timeout, revoked account, owner isolation and connection removal
- [ ] Browser QA: HELIX Overview, Risk, Exchanges and Positions, sign-in/out, member/nonmember, token refresh, account swap, Spot/Futures swap, symbol swap, reconcile failure and stale state
- [ ] API identity: selected Binance account A versus account B; invalid market/venue; exact BTC/ETH/SOL scope
- [ ] Owner-wide ledger must not be presented as per-selected-account or bot net PnL; fee/funding accounting independently reconciled before marketing claims
- [ ] End-to-end LIVE execution and settlement evidence separately required for any claims of working automated fills
- [ ] Mobile viewport 320/360/375/390/430/600/700/820/1024/1440 and Galaxy Z Fold 5 closed/open + orientation, RU/EN, screen reader, keyboard/focus/reduced-motion, no overflow
- [ ] Reconcile latest concurrent HELIX/Global/Exchange PRs, test final integration SHA
- [ ] Deploy to isolated Render LABS QA (NOT Vercel) with owner acceptance before production; do not switch domain or production during Draft testing

## Known product gaps after this slice
- Per-account positions/funding are only Binance Futures BTC/ETH/SOL in the existing provider API. Bybit, OKX, Hyperliquid and other instruments must not display Binance values as substitutes.
- The V242 chart shows public observations. It is not yet synchronized by a shared exchange-account instrument selection across execution and order ledger; this cannot be silently inferred from matching labels.
- The owner-wide order ledger currently has no guaranteed displayed account mapping; instrument, side and fee fields alone do not establish the account. A stronger server contract with explicitly verified accountId/event timing is needed for true unified trade provenance.
- Performance metrics cannot be certified until realized PnL, fees, funding, opening/closing entries and data completeness are reconciled with live exchange receipts.

## Traceability
| User requirement | Stage | Code | Status |
| --- | --- | --- | --- |
| Premium HELIX discovery and Live first | V240 #940 | route + premium styling | Draft source |
| Verified membership and post-payment path | V241 #941 | membership server read | Draft source |
| Verified market OHLCV with no invented signals | V242 #942 | market terminal + provider IDs | Draft source |
| Live account passport, risk, exchange flow | V243 #943 | owner-scoped live components | Draft source |
| Account-bound position/funding evidence | V244 | evidence parser + HELIX control integration | Draft source |
| Proven end-to-end executions & mobile QA | Next release gate | combined exact integration | Pending |

None of the above Draft entries should be represented as production readiness or audited trading profitability.
