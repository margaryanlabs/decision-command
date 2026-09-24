# VETO UX Architecture

## Product rule

VETO is a decision product, not a collection of technical modules. The default experience must answer four questions in this order:

1. What is the current decision?
2. Why is VETO making that decision?
3. What would change it?
4. What should the user review next before capital is committed?

Technical evidence remains inspectable, but it must not compete with the decision itself.

## Primary navigation

Desktop and mobile teach the same five destinations:

1. **Decision** — the current decision, reasons, reconsideration conditions, personal context and next trade-review action.
2. **Markets** — the live decision universe and market-specific entry points.
3. **Portfolio** — observed exposure, concentration and portfolio risk.
4. **Journal** — reconstructed trades, outcomes and review history.
5. **Research** — investigations, model disagreement, offline validation and Decision Memory.

These destinations are stable product concepts. Specialist modules are contextual tools, not additional primary destinations.

## Contextual tools

The following remain available under **Tools & system** or from contextual calls to action:

- God’s Eye
- Risk
- Trade Review
- FIO
- Alerts
- Performance
- Decision Memory
- Data Sources
- System Health
- Models
- Exchange Account
- My VETO
- Bot Control
- Order Flow
- Decision Network
- Strategy Playbooks
- Opportunity
- Behavior
- Growth Funnel
- Edge Lab
- Rules
- VETO AI

Deep links remain valid. Hiding a tool from global navigation must never delete or rename its route.

## Workspace modes

The shared shell exposes a mode boundary so users know which kind of surface they are in.

### Decision mode

Default for Decision, Markets, Portfolio, Journal, Risk and Trade Review.

The visual hierarchy is:

**Decision → reason → reconsideration → personal impact → next action → evidence**

### Research mode

Used for Research, FIO, God’s Eye, Models, Edge Lab, Decision Network and related investigation surfaces.

Research output is evidence. It does not automatically become a live decision.

### Account mode

Used for My VETO, exchange accounts, connections, rules and settings.

Working controls remain visible. Low-level security, policy and production diagnostics belong in disclosures.

### Operations mode

Used by operator, pilot and enterprise routes. These routes are not advertised in global client navigation. Existing server-side membership and entitlement checks remain authoritative; visibility never grants access.

## Decision screen hierarchy

The Decision screen must keep these layers distinct:

### Primary decision layer

- selected asset
- current VETO state
- fresh / last-verified state
- primary reason
- supporting reasons
- engine-published reconsideration conditions

### Personal capital layer

- portfolio impact
- personal risk context
- account-dependent constraints
- next action: review the trade before capital

### Evidence layer

Collapsed by default unless the user asks for more detail:

- Core / Kronos / narrative model telemetry
- model consensus
- independent evidence coverage
- factor decomposition
- source and timestamp integrity
- decision pulse/history
- macro / contextual evidence

The evidence layer explains a decision; it must not visually outrank the decision.

## Public mode

Public users can inspect the public Markets / Live decision experience without signing in.

Public surfaces may show:

- market decision
- public reasons
- public reconsideration conditions
- public evidence

They must not imply knowledge of a private portfolio. Personal portfolio and user-specific risk are introduced only after authentication / account context is available.

## Account and settings

**My VETO** is the account home. It owns:

- identity
- trader profile
- strategy context
- Decision Memory
- read-only account coverage
- workspace readiness
- sign-out

**Settings & Security** owns active controls and boundaries:

- connection state
- risk policy
- security boundary

Technical implementation detail belongs under an explicit advanced diagnostics disclosure.

## AI

VETO AI is contextual, not a sixth primary destination. It should be reachable from the top bar and, where practical, reuse the same grounded assistant surface rather than introducing a second AI mental model.

AI answers must stay bounded by observed VETO state and should expose evidence/confidence when relevant.

## Responsive rules

- Desktop and mobile use the same five primary destinations.
- Important headings, subtitles and metric values wrap instead of truncating.
- Mobile bottom navigation uses short primary labels only.
- Technical metadata may truncate when it is non-decision-critical (for example build identifiers).
- Primary calls to action must remain reachable without opening advanced disclosures.

## Access-control rule

Navigation is presentation, not authorization.

Operator, institutional and enterprise pages continue to rely on existing server-side membership, entitlement and read-model checks. A hidden navigation item is not an access control, and a visible deep link is not an entitlement.

## Compatibility rule

This reconstruction preserves:

- existing routes and deep links
- decision/risk business logic
- existing authentication flow
- server-authoritative risk and execution policies
- operator/enterprise membership checks
- existing public live experience

UX changes should be tested separately from changes to decision logic so regressions can be attributed correctly.
