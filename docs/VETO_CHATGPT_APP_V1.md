# VETO ChatGPT App — V1

## Objective

Expose the existing VETO Decision Intelligence Network to ChatGPT without
turning the model into a price oracle and without duplicating VETO's backend.

The ChatGPT product question remains the same as the core VETO system question:

> Should this proposed trade be taken under the current market regime, data
> quality, liquidity, portfolio and event constraints?

ChatGPT is the conversational interface. VETO remains the source of decision
truth.

## Product boundary

VETO for ChatGPT is **not**:

- a generic market chatbot;
- a price prediction assistant;
- an LLM-generated signal service;
- an automated execution bot;
- a surface that invents unavailable market data.

It is a ChatGPT-native interface over VETO's canonical market state, decision
objects, portfolio risk, venue intelligence, outcome memory and evidence.

When required evidence is unavailable or stale, the app must return
`DECISION_UNAVAILABLE` rather than asking the model to infer a trade decision.

## Existing capabilities to reuse

The repository already has the substantive product layer needed for a strong
ChatGPT integration:

- canonical multi-provider market normalization;
- versioned features and probabilistic regimes;
- derivatives, options, on-chain, macro, Gold and DeFi intelligence;
- deterministic pre-trade admission and structured decisions;
- execution and portfolio-risk analysis;
- data-quality fail-closed semantics;
- immutable decision records and multi-horizon outcomes;
- Decision Memory and decision attribution;
- venue routing and venue health;
- model governance, shadow evaluation and validation;
- an existing evidence-grounded AI UI (`/_shell/ai`);
- `grounded-ai.ts`, which already establishes the principle that unsupported
  claims must be refused rather than fabricated.

The ChatGPT app should expose these systems, not reimplement them.

## Recommended app archetype

**Primary archetype: interactive-decoupled.**

The MCP tools should return small reusable `structuredContent` payloads. A
separate VETO decision widget can render a compact decision card without forcing
all private or high-volume market evidence into model context.

Public submission can later promote the implementation to a submission-ready
shape after auth, CSP/domain configuration, privacy disclosures and deployment
checks are complete.

## V1 tool surface

### `veto_market_state`

Use this when the user asks what market regime/evidence VETO currently observes
for an instrument.

Read-only. Returns:

- canonical instrument;
- regime probabilities;
- evidence freshness/data quality;
- major liquidity/derivatives/macro context that is actually available;
- explicit missing evidence.

It must not return a trade recommendation by itself.

### `veto_evaluate_trade`

Use this when the user supplies, or explicitly asks VETO to evaluate, a concrete
trade proposal.

Input contract:

- instrument;
- direction;
- entry;
- stop;
- target;
- position size;
- account size when available;
- horizon;
- optional strategy tag;
- whether an existing position is already open.

Returns the canonical structured VETO decision:

- `ENTER`, `WAIT`, `REDUCE`, `EXIT`, `VETO`, or `DECISION_UNAVAILABLE`;
- confidence decomposition;
- evidence and counter-evidence;
- largest factor contributions;
- risks;
- event/execution/portfolio effects;
- machine-evaluable reconsideration conditions;
- expiration and versions;
- expected value only when VETO has calibrated support.

This tool must call the existing deterministic pre-trade/decision engine. The
LLM must never manufacture the decision state.

### `veto_explain_decision`

Use this after a VETO decision exists and the user asks "why?", "what would
change it?", or "what is the strongest counter-argument?".

Read-only. Returns a compact projection of the immutable decision record. V1
starts with `chatgpt_bridge.py` so the model sees evidence, uncertainty,
reconsideration triggers and versions without receiving unnecessary internal
state.

### `veto_portfolio_preflight`

Use this when the user asks how a proposed trade changes portfolio risk.

Read-only/evaluation-only. Returns:

- incremental gross/net exposure;
- concentration;
- leverage/margin implications;
- factor/correlation overlap where supported;
- venue concentration/outage risk;
- hard portfolio limits and warnings.

No order is submitted.

### `veto_compare_venues`

Use this when the user asks where an already-defined trade could be executed
most safely/efficiently.

Read-only. Reuses venue health, routing, spread, latency, depth and reliability
signals. It must surface degraded/missing venue evidence explicitly.

### `veto_decision_memory`

Use this when an authenticated user asks what VETO has learned from their own
confirmed decision/outcome history.

Read-only, owner-scoped. Preserve the existing sample gates: no behavioral or
performance claim without sufficient confirmed outcomes.

## Deliberate V1 exclusions

Do not expose these through the first public ChatGPT app:

- live order placement;
- withdrawal or transfer actions;
- credential management;
- model promotion or governance mutations;
- provider/license administration;
- raw private account payloads;
- unrestricted analytical-plane queries.

Execution can remain paper-only or internal until a separate, explicitly
confirmed action design is reviewed.

## Decision result contract

The model-facing result should stay compact:

```json
{
  "decision_id": "...",
  "instrument_id": "BTC-USD",
  "direction": "LONG",
  "horizon": "1h",
  "decision": "WAIT",
  "confidence": {"label": "MODERATE", "overall": 68.4},
  "risks": [],
  "counter_evidence": [],
  "top_factors": [],
  "reconsideration_conditions": [],
  "data_quality": {},
  "expected_value": null,
  "created_at": "...",
  "expires_at": "...",
  "stale": false,
  "versions": {}
}
```

Large evidence payloads, raw feeds and private account state belong behind the
VETO service boundary or in widget-only metadata, not in general model context.

## Widget V1

The first VETO widget should be one compact **Decision Card**, not a compressed
version of the full terminal.

First screen:

- instrument + direction + horizon;
- prominent decision state;
- confidence label and evidence-quality state;
- validity/expiration;
- top 3 supporting factors;
- top counter-evidence;
- portfolio/execution warning badges;
- "What would change this?" reconsideration triggers.

Expandable detail can show evidence lineage and version information.

The visual language should reuse the current VETO product: institutional,
calm, evidence-first, minimal decorative AI styling.

## Authentication and privacy

Public market-state tools may eventually support an anonymous/free tier.
Anything involving:

- portfolio/account state;
- decision history;
- execution history;
- Decision Memory;
- private hypotheses;

must require authenticated, owner-scoped access.

Keep exchange credentials server-side and preserve the existing credential
boundary/read-only connector posture. ChatGPT should never receive raw secrets.

## Implementation phases

### Phase 1 — bridge and contracts (started)

- add a fail-closed ChatGPT projection of `StructuredDecision`;
- test that decision state, confidence, factors, triggers and versions survive
  serialization without synthetic fields;
- define V1 tool semantics and privacy boundaries.

### Phase 2 — remote MCP service

- add a dedicated `/mcp` service rather than embedding MCP into the browser app;
- wire `veto_market_state`, `veto_evaluate_trade`, and
  `veto_explain_decision` first;
- use explicit schemas and accurate read-only/open-world annotations;
- call VETO service/domain APIs rather than duplicating decision logic.

### Phase 3 — ChatGPT widget

- register a Decision Card UI resource;
- render from structured tool output;
- keep high-volume/private evidence outside ordinary model context;
- add explicit stale/unavailable states.

### Phase 4 — authenticated private intelligence

- OAuth/account linking;
- owner-scoped portfolio preflight and Decision Memory;
- tenant isolation and audit logging;
- rate limits and commercial entitlement checks.

### Phase 5 — submission hardening

- public HTTPS deployment;
- CSP and app-domain metadata;
- privacy policy / terms;
- submission test cases and negative cases;
- latency, fail-closed, auth and data-retention review.

## Acceptance criteria for the first usable ChatGPT build

A user can ask:

> Evaluate this BTC long: entry 100000, stop 98000, target 104000, size 10000,
> horizon 1h.

The ChatGPT app calls VETO rather than reasoning from generic model knowledge.
It returns VETO's actual structured decision, evidence quality, risks and
conditions that would cause reevaluation. If VETO runtime evidence is stale or
unavailable, the app returns `DECISION_UNAVAILABLE`.

No fabricated market value, expected return, confidence or provider status is
permitted.