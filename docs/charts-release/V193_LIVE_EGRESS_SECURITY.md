# VETO Exchange live deployment — outbound IP / signer placement

## Finding (2026-11-15)
Render's $7/month Starter web service provides a compute container but **does not provide a dedicated, exclusive fixed outbound IPv4** for exchange API allowlists.

Render uses shared regional outbound CIDR ranges by default. Dedicated outbound IP sets require a Pro workspace and an extra monthly fee. Official:
- https://render.com/docs/outbound-ip-addresses
- https://render.com/docs/dedicated-ips
- https://render.com/pricing

## Security decision
- **UI + owner-auth SSR** may run on Render Starter with correct Charts-only environment secrets.
- **Real-money exchange signer/execution** should run on a dedicated egress with stable allowlistable IPv4, e.g. a separately controlled VPS or a Render dedicated-IP environment. Never falsely advertise Render Starter as a dedicated-IP trading gateway.
- Key storage must be in isolated Charts LABS2 / trusted signer with envelope encryption. Exchange credentials should not enter frontend bundles, logs, CDN, or third-party integrations.
- If a secure dedicated egress is unavailable, restrict exchange connections to TESTNET and keep LIVE disabled.
- Binance mainnet permission inspector requires IP restriction true and no withdrawal/transfer/margin/futures permissions. Bybit mainnet requires spot-trade only, no wallet transfer/withdraw and IP binding. OKX mainnet requires Trade not Withdraw and IP binding; regional API domain must be selected and tested.
- Do not broaden the Binance key IP allowlist to shared provider-wide CIDR merely to make live work.
- For production, monitor static-egress health, venue API error budgets, clock skew, signed request drift, and keep a secure break-glass cancellation procedure.

This deployment decision does not force an additional paid VPS immediately for publicly previewing the UI or Paper Bot; it is a readiness requirement before independently audited real-money execution.
