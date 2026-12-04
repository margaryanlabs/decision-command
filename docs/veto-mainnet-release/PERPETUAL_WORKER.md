# Futures execution candidate

## Verified scope

| Venue | Signed IOC and order lookup | Account risk before dispatch |
| --- | --- | --- |
| Binance USDⓈ-M | Native client order ID, one-way isolated IOC, reduce-only close, cumulative fills | Signed available USDT, account and position modes, position, open orders, fee, leverage and notional brackets |
| Bybit Linear | Native order link ID, one-way IOC, reduce-only close, fallback from realtime to history | Pending venue-specific admission |
| OKX USDT SWAP | Native client order ID, isolated IOC, net-mode reduce-only close, order lookup | Pending venue-specific admission |
| Hyperliquid | Pending agent signing and order acceptance | Existing read-only preview |

The ledger accepts one unsettled futures job per account. It assigns an immutable venue client ID, commits dispatch before the venue request, and fences workers with leased writes. A timeout or restart routes the order to lookup by the original ID. Missing or inconsistent evidence leaves the job unsettled. During reconciliation a pause remains available, while credentials needed to resolve the original order are retained.

Binance admission uses a conservative maintenance-margin buffer, exact decimal quantities and limits, real signed available margin and open positions, and account-appropriate position and margin mode. An exit can only reduce the observed position. Opening uses one funding settlement and 50 bps of stop slippage for this candidate. Protective exchange-native stops, portfolio exposure and fee/funding settlement reconciliation remain release requirements.

## Worker and deployment boundary

The runtime polls a private HTTPS endpoint with a distinct worker identity. Blocked and checked decisions remain durable. Web and worker environments use `VETO_CHARTS_PERPETUAL_WORKER_TOKEN`. The web endpoint requires `VETO_CHARTS_PERPETUAL_WORKER_ENABLED`. The worker uses `VETO_CHARTS_PERPETUAL_WORKER_ORIGIN` and starts with `npm run worker:charts-perpetual`. Deploy to an agreed Linux Node 24 worker instance after applying the queue migration to the intended QA database.

The endpoint invokes shadow preflight for new jobs. Mainnet writes are disabled by the source certification gate. The private queue currently takes operator or test inputs. A production strategy still needs promotion, a producer for eligible jobs, independently defined entry and protective exits, dedicated authorization, and Mainnet acceptance. Bybit and OKX adapters are contract-tested but cannot pass admission with the current worker. The runtime was exercised locally with synthetic venue responses and isolated PostgreSQL.

Official contracts used for [Binance USDⓈ-M](https://developers.binance.com/docs/derivatives/usds-margined-futures/trade/rest-api/New-Order), [Bybit V5](https://bybit-exchange.github.io/docs/v5/order/create-order), [OKX V5](https://www.okx.com/docs-v5/en/) and [Render workers](https://render.com/docs/background-workers).
