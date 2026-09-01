# VETO Markets V197

VETO Markets is the multi-asset product layer behind VETO LIVE.

The product principle is deliberately simple:

> The specialized factors change by market. The VETO decision language does not.

Every supported market ultimately exposes the same user-facing sequence:

1. `DECISION` — `ENTER / WAIT / REDUCE / EXIT / VETO`
2. `CURRENT THESIS`
3. `WHAT CHANGED`
4. `WHAT CHANGES THE DECISION`
5. `MARKET REGIME`
6. `SPECIALIZED EVIDENCE`
7. `DECISION HISTORY`

## Non-negotiable authority rule

A UI asset card is not a decision engine.

A market may display a VETO decision only when all of the following are true:

- a production-grade source contract exists;
- source rights permit the intended product use;
- canonical normalization exists for the instrument;
- the asset-class factor model is versioned;
- evidence quality/freshness gates pass;
- a dedicated admission contract exists;
- the canonical `action` is published by the decision plane;
- the decision is fresh and not expired.

`candidate_action`, UI heuristics, LLM output, a price feed by itself, or a roadmap flag can never create an `ENTER`, `WAIT`, `REDUCE`, `EXIT` or `VETO` state.

## Coverage states

### LIVE_DECISION

The asset can receive a canonical VETO decision when the runtime is healthy and evidence is trusted.

Current primary universe:

- BTC
- ETH
- SOL

### MODULE_READY

A dedicated factor model exists, but one or more production activation dependencies are missing.

Current example:

- Gold — dedicated macro/positioning/flow/options/volatility/event/liquidity/curve decomposition exists; licensed source activation remains required.

### CONTEXT_ONLY

The market may contribute context to another decision, but VETO does not publish a standalone trade decision for it.

Examples include currently gated crypto assets and existing contracts for equities, indices, rates, FX, oil, silver and copper.

### RESEARCH

The asset is visible in the product universe as an explicit roadmap/research object. No live decision is implied.

RWA begins here by design.

## Asset-class evidence contracts

### Crypto

Primary evidence families:

- market structure
- spot flow
- derivatives / OI / funding / liquidations
- liquidity and order-book state
- options
- on-chain
- macro / cross-asset
- event risk
- Kronos independent market-model evidence
- cross-model agreement/disagreement

Kronos is an evidence sensor. It has no decision, capital, risk or execution authority.

### Stocks

A stock admission model must not reuse crypto factor weights.

Required evidence families should include:

- market structure and volume
- earnings and guidance
- valuation
- fundamental trend / revisions
- options positioning
- institutional flow
- sector/industry regime
- macro sensitivity
- corporate/event risk

### Indices

Required evidence families should include:

- breadth
- sector leadership
- volatility
- rates
- credit conditions
- futures/options positioning
- liquidity
- macro regime

### Commodities

Required evidence families vary by commodity and should include where relevant:

- curve / term structure
- inventories
- physical supply/demand
- USD
- real rates
- positioning
- options
- seasonality
- geopolitical/event risk

Gold remains a separate factor model and must not inherit generic crypto weights.

### Currencies

Required evidence families should include:

- policy-rate differential
- central-bank policy
- inflation differential
- growth differential
- carry
- positioning
- volatility
- USD/global liquidity
- event risk

### Rates & Bonds

Required evidence families should include:

- central-bank path
- inflation
- growth
- curve / term premium
- issuance/supply
- liquidity
- positioning
- credit quality/spreads when relevant

### RWA

RWA is not treated as a ticker-only price market. Before any quality or investment decision, VETO must model the instrument itself.

Required evidence can include:

- legal structure and jurisdiction
- beneficial ownership / claim hierarchy
- underlying asset quality
- reserve/collateral verification
- custodian / issuer / counterparty risk
- valuation methodology
- cash-flow/yield source
- liquidity
- redemption terms
- oracle/source integrity
- token smart-contract risk where applicable
- regulatory/data-rights envelope

V197 makes no custody, marketplace or execution claim for RWA.

## Activation sequence for a new market

A new market should move through these states only:

`RESEARCH -> CONTEXT_ONLY -> MODULE_READY -> LIVE_DECISION`

Promotion must be evidence based. A source adapter alone is insufficient.

Minimum activation checklist:

1. choose and document source(s) and commercial rights;
2. create canonical instrument identity;
3. retain source timestamps and lineage;
4. build/version the asset-specific factor contract;
5. define data-quality and stale/future/gap behavior;
6. define regime compatibility;
7. define admission scoring and hard vetoes;
8. run replay/walk-forward validation without look-ahead;
9. run paper/shadow observation;
10. publish immutable decisions and outcomes;
11. establish minimum sample/calibration thresholds;
12. only then expose live canonical decisions in VETO Markets.

## UI contract

`/markets` is the World Decision Map.

It may show:

- real live decisions where canonical admission is trusted;
- real public prices when a trusted public feed is live;
- explicit coverage state everywhere else.

It must not manufacture missing prices, confidence values, event counts, historical analogues or decisions.

`/asset/:symbol` is the unified market-intelligence page. It keeps the same product grammar across all asset classes while exposing asset-specific evidence and activation status.

The existing Market State, Market Safety, venue reliability, incident memory and low-level diagnostics remain the infrastructure layer beneath VETO Markets.
