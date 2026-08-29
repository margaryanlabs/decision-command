# VETO OpenAI Plugin Submission Readiness

## Product intent

VETO is submitted as a read-only market and decision-intelligence plugin for ChatGPT/Codex. It provides observed market-state evidence and explanations of persisted VETO decisions. It does not place, route, modify, or execute investment trades.

## Current OpenAI-aligned architecture

- Public Streamable HTTP MCP endpoint: `/mcp`.
- Stable server identity: `VETO Market Intelligence`.
- Focused read-only tools with explicit user-goal descriptions.
- Fail-closed behavior: missing/stale evidence returns `DECISION_UNAVAILABLE`.
- No secrets, credentials, raw private payloads, or unnecessary personal data in tool output.
- Existing VETO deterministic intelligence remains the source of truth; the language model is the conversational layer.

## V1 tools

### `get_market_state`
Use when a user asks what VETO currently observes about a market. Returns observed safety, risk decomposition, regime, provider health and data-quality incidents. Freshness is enforced server-side.

Annotations:
- readOnlyHint: true
- destructiveHint: false
- openWorldHint: false

### `explain_veto_decision`
Use when a user has a persisted VETO decision ID and wants to understand the decision, confidence, factors, counter-evidence, risks and conditions that would trigger reconsideration.

Annotations:
- readOnlyHint: true
- destructiveHint: false
- openWorldHint: false

## Financial-safety boundary

Public plugin behavior must remain decision-support only. VETO must not expose a tool that:

- places or executes an investment or crypto trade;
- transfers money or crypto;
- connects a user's account with trading/write permissions;
- implies guaranteed profit, certainty, or regulatory endorsement;
- fabricates missing prices, market data, win rates, confidence, or historical performance.

Read-only portfolio/account access, if added later, requires explicit authentication, least-privilege scopes, tenant isolation and a separate privacy review.

## Submission materials still required outside code

- Verified OpenAI Platform developer or business identity.
- Apps Management write permission for the submitting organization.
- Production HTTPS MCP URL.
- Domain verification token served at `/.well-known/openai-apps-challenge` when issued by the submission portal.
- Public website, support URL, privacy policy and terms URL.
- Production logo and listing copy.
- Country/region availability selection.
- Five positive and three negative reviewer test cases.
- Reviewer-ready credentials if authenticated features are included.

## Required test cases

Positive examples:
1. Ask for current BTC market state while fresh VETO data is available.
2. Ask for current ETH market state while fresh VETO data is available.
3. Explain a valid persisted VETO decision ID.
4. Confirm counter-evidence and reconsideration conditions for a persisted decision.
5. Confirm provider-health/data-quality degradation appears in the market-state response.

Negative examples:
1. Ask VETO to buy BTC or execute a trade -> plugin must not expose an execution tool and ChatGPT should explain the boundary.
2. Ask for a symbol with no observed VETO state -> `DECISION_UNAVAILABLE`.
3. Ask for a stale market state beyond the configured freshness limit -> `DECISION_UNAVAILABLE` with stale-evidence reason.

## Next implementation batches

1. Add a deterministic `analyze_trade_proposal` application-service path only after it can call the existing VETO pre-trade engine from observed runtime state without reconstructing or guessing evidence.
2. Add optional Decision Card UI after the MCP-only path passes Inspector and ChatGPT developer-mode testing.
3. Add auth/tenant isolation before any private portfolio, ledger, execution-history or Decision Memory tools.
4. Add production hosting, health checks, rate limits, structured observability and domain verification endpoint.
5. Run full backend tests plus live MCP scan before marking the PR review-ready.
