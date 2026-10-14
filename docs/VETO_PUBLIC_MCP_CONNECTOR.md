# VETO Public MCP: ChatGPT risk desk (read-only)

This is a **public, stateless, anonymous** Model Context Protocol (MCP) JSON-RPC endpoint at:

`https://veto-decision-command.vercel.app/mcp`

No OpenAI/OpenRouter model API key, brokerage credentials, exchange keys, authentication token, wallet reads or trade execution required or supported by this endpoint.

## Transport and protocol

- POST JSON-RPC 2.0: `initialize`, `ping`, `tools/list`, `tools/call`.
- `notifications/initialized` accepted without ID; GET intentionally returns 405.
- `Content-Type: application/json`, `Accept: application/json, text/event-stream`.
- Requests capped at 12KB, all public tool inputs schema-bounded. Unknown methods, tool names, extraneous keys, malformed risk data, invalid stop direction and nonfinite values are rejected.
- `tools/list` and calls are read-only. No user account connection, position/portfolio access or actual trade authority.

## Public tools

| Tool | Data source | What it proves |
| --- | --- | --- |
| `veto_public_briefings` | Published editorial JSON | Dated historical/editorial observations; not live. |
| `veto_historical_data_archive` | Dated static JSON | Last historical infrastructure snapshot; not live. |
| `veto_supported_crypto_assets` | Configured catalog | Coverage configuration, not live health or price. |
| `veto_public_asset_evidence` | Existing public readout GET projection, fixed asset allowlist | Dated worker/market/safety/admission MODEL observations, not a quote or executable BUY/SELL. Entire response fails closed for unavailable sources. |
| `veto_public_market_state_health` | Public Supabase read models with independent freshness checks | Freshness/quality of **published market states** only, not exchange tick quotes or BUY/SELL. Fail closed on missing/stale/upstream error. |
| `veto_trade_risk_preview` | Caller-provided hypothetical trade | Linear stop loss, optional budget and assumed costs. |
| `veto_risk_budget_preview` | Caller-provided hypothetical inputs | Illustrative notional ceiling at explicitly supplied account budget. |
| `veto_portfolio_risk_preview` | Caller-provided 1–15 hypothetical positions | Gross/signed exposure by symbol; naïve simultaneous-stop arithmetic. NOT real portfolio VaR/maximum loss. |
| `veto_scenario_stress_preview` | Caller-provided single trade and 1–12 percentage shocks | Deterministic linear price-shock PnL. NOT a forecast, backtest or liquidation model. |
| `veto_trade_journal_preview` | Caller-provided 1–100 closed trades with NET realized PnL; optional original risk and initial equity | Win rate, expectancy, profit factor, R and ordered close-to-close drawdown. NOT validated historical returns or proven alpha. |
| `veto_perpetual_risk_preview` | Caller-provided simple linear perpetual, leverage, optional assumed funding and transaction costs | Indicative margin and illustrative stop/funding PnL, never exchange liquidation estimate. |

The newly proposed journal and perpetual tools become available **only after the branch is reviewed, merged and deployed**. User-provided closed-trade PnL can be personal financial information: do not submit names, wallet addresses, account identifiers or exchange keys. Any data submitted to a remote MCP service is sent to that endpoint; use anonymized example PnLs where possible. The skills-only VETO personal plugin remains independent of the remote MCP; it cannot silently call the endpoint. A ChatGPT client must separately connect and authorize a compatible remote MCP app.

## Manual production smoke, mandatory before claiming remote connectivity

After an accepted release and READY deployment, verify the actual production POST endpoint, not only a preview:
1. POST `initialize`, then `tools/list`; confirm all 11 read-only tools and the correct protocol version.
2. POST `tools/call` for `veto_public_asset_evidence` on BTC and ETH. Check heartbeat/state/safety timestamp, sourceVerified and observed admission; stale/unavailable must not be promoted to advice. POST `tools/call` for `veto_trade_risk_preview` with a known LONG scenario. Confirm hypothetical, no execution and input-only provenance.
3. POST `tools/call` for `veto_portfolio_risk_preview` using two test positions, and for `veto_scenario_stress_preview` using a SHORT with ±10% shocks. Confirm arithmetic and null (unknown) net results when cost assumptions are missing.
4. POST `veto_trade_journal_preview` for net PnLs [100,-50] and verify expectancy $25; test null profit factor for zero losses. POST `veto_perpetual_risk_preview` for a LONG and verify initial margin and null liquidation price.
5. Verify invalid inputs/credentials are rejected and no private fields are echoed.
6. For market state freshness, exercise `veto_public_market_state_health`; check timestamp, source heartbeat, explicit missing/stale states and data-quality gates. Never convert public status to a trade decision.
7. Test ChatGPT-side installation/authorization separately on an eligible client. A successful server smoke does **not** prove the plugin is installed or public.

Run `npm run typecheck`, `node --experimental-strip-types --test tests/veto-public-risk-desk.test.mjs tests/veto-public-journal-perp.test.mjs tests/veto-public-mcp-evidence.test.mjs tests/veto-public-mcp.test.mjs tests/veto-public-source-health.test.mjs`, `npm run test:design-system` and production build.

## Installation boundary

Users on eligible ChatGPT configurations can connect an MCP server through the Plugins interface; exact availability/UI changes over time. Creating a custom MCP app, scanning tools, or installing it requires the user's explicit account action. The personal VETO skills-only plugin has no live tools attached and remains PRIVATE unless separately reviewed and published.

Real account portfolios, user OAuth, exchange connectivity, personalized advice, orders, liquidation engines and live directional trading decisions are **out of scope** for the anonymous MCP endpoint. Never place service-role keys or client secrets in public tool definitions.

## Regression examples

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}
```

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"veto_portfolio_risk_preview","arguments":{"accountEquityUsd":5000,"maxAccountRiskPct":2.2,"positions":[{"symbol":"BTC","side":"LONG","entry":100,"stop":95,"positionUsd":1000,"estimatedRoundTripCostPct":1},{"symbol":"ETH","side":"SHORT","entry":200,"stop":220,"positionUsd":500,"estimatedRoundTripCostPct":1}]}}}
```

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"veto_scenario_stress_preview","arguments":{"side":"SHORT","entry":100,"positionUsd":2000,"shocksPct":[-10,0,10],"estimatedRoundTripCostPct":0.5}}}
```
