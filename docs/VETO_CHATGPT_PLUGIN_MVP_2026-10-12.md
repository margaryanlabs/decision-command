# VETO ChatGPT Plugin — private MVP (2026-10-12)

Status: **private plugin package created; runtime code is in PR until released and verified**.

## What exists now

- Portable plugin `veto-decision-intelligence` v0.1.0 with onboarding, market review, trade-risk-check and thesis-review skills.
- Remote read-only Streamable HTTP MCP URL: `https://veto-decision-command.vercel.app/mcp`.
- Existing public tools: `veto_public_briefings` and `veto_historical_data_archive` — explicitly dated historical/editorial snapshots only.
- New tools in this PR:
  - `veto_supported_crypto_assets`: canonical catalog coverage, never a claim about current exchange freshness.
  - `veto_trade_risk_preview`: bounded caller-supplied linear hypothetical trade arithmetic for entry/stop/target/notional/equity/leverage/risk limit.
- No OpenAI developer model API credential is needed for these deterministic features.

## Do not overclaim

This MVP **does not** access live exchange quotes, current VETO admission, portfolio credentials or paper/live execution. The trade preview is not an investment recommendation, risk-gate pass or liquidation price. It omits fees, slippage, gap risk, funding, maintenance margin and venue-specific contract design.

The main data pipeline was degraded on 2026-10-12. Never replace unavailable canonical evidence with editorial capsules, historical infrastructure counters, LLM guesses or a cached price. Production tool availability also needs independent POST smoke after deployment. MCP success alone is not proof of fresh data.

## Test/release gates

1. `node --experimental-strip-types --test tests/veto-public-mcp.test.mjs`
2. `npm run typecheck` and `npm run prebuild` / `npm run build`.
3. After deployment, send `initialize`, `tools/list`, and `tools/call` JSON-RPC POST requests to `/mcp` with `Content-Type: application/json` and `Accept: application/json, text/event-stream`; verify all four tools.
4. Test LONG/SHORT, invalid stop direction, missing and invalid numbers, unexpected keys, account limit flags, and 5xx fallback.
5. Review all generated text and surfaces for a clear distinction between **configured**, **historical**, **user-supplied math**, and **verified current**.
6. Only afterwards consider exposing real current read-only decision results with independent fresh data checks, canonical instrument identity, market safety/admission evidence and provider data-rights review.

## Distribution

The private ChatGPT plugin is a development package; it is not submitted for public discovery. User installation/permission approval is separate. Discovery or algorithmic recommendations across unrelated ChatGPT conversations cannot be forced through plugin metadata. Never use misleading universal-discovery claims.

Future read-only live tool design should return timestamp, source, validity gate, observation type, decision/evidence ID and `isLive`. Portfolio tools require separate owner-scoped OAuth; no public API for personal data.

## Product scope

Initial tools: market coverage + research snapshots + hypothetical trade check.
Next: evidence-backed live decision after primary-market recovery; richer trade scenario review; optional user-authorized read-only portfolio risk.
