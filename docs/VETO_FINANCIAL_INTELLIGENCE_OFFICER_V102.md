# VETO Financial Intelligence Officer — V102

## Mission

VETO FIO is a mission-driven financial intelligence layer above the existing
Decision Firewall. It investigates what is changing, why it may matter, what
contradicts the leading explanation, what remains unknown and whether the new
information should reduce or revoke capital permission.

FIO is not a chat persona, news summarizer, autonomous trader or price oracle.
Its mandate is:

> Discover financially material information before it becomes obvious, preserve
> competing explanations, expose uncertainty and convert only well-supported
> intelligence into bounded decision constraints.

The deterministic Decision Firewall remains the authority for trade admission.
FIO may lower confidence, force WAIT, recommend reduction/reconsideration or add
a hard VETO condition. It can never manufacture ENTER authority.

## Intelligence cycle

```text
Direction / mission
  -> Priority intelligence requirements
  -> Competing hypotheses
  -> Collection plan
  -> Source-aware evidence
  -> Evidence / contradiction graph
  -> Early-warning + divergence analysis
  -> Red-team challenge
  -> Intelligence assessment
  -> Decision constraint
  -> Outcome attribution / intelligence memory
```

## Core contracts

### Mission

Every investigation has a target, objective, horizon and explicit priority.
Examples:

- BTC / 24h / find a regime change the market may be underpricing;
- MSTR / 7d / find evidence that invalidates a proposed long;
- portfolio / 4h / identify hidden convergence or event risk.

### Competing hypotheses

FIO must retain multiple explanations. Each hypothesis declares observations
expected if true and, where useful, observations expected if false. Evidence is
linked explicitly as SUPPORTS, CONTRADICTS or CONTEXT.

The first implementation uses bounded evidence-weighted scoring. Numerical
outputs are research scores, not calibrated probabilities of profit.

### Source truth

Every evidence record carries event time, known time, source, confidence,
reliability, half-life, provenance and a rights envelope. Stale evidence decays
and eventually stops contributing to coverage. Missing evidence remains missing;
it must never be converted to a neutral zero.

### Fail-closed rule

If required independent evidence families do not meet mission coverage, FIO
returns a WAIT constraint. This protects VETO from generating confident-looking
intelligence when options, macro, positioning, event or other required context
is absent.

### Red team

Every material assessment is eligible for an independent counter-case. Absence
of contradictory evidence is recorded as an unknown, not proof that the leading
hypothesis is correct.

### Narrative / revealed-behavior divergence

FIO may measure divergence between stated narrative and observed behavior, but it
must not infer deception or intent without independent evidence. Product language
should use `STATED / REVEALED DIVERGENCE`, not accusations of lying.

### Early warning

The state machine is:

`NORMAL -> WATCH -> ANOMALY -> BUILDING_PRESSURE -> PRE_CRISIS -> EVENT -> AFTERMATH`

The state describes system pressure, not price direction. A PRE_CRISIS or EVENT
state may create a hard VETO constraint when evidence coverage is sufficient.

## V102 code

- `intelligence_officer.py` — missions, requirements, hypotheses, evidence,
  bounded scoring, divergence, red-team case and early-warning state machine.
- `intelligence_bridge.py` — converts FIO assessments into one-way risk
  constraints for the existing decision stack. FIO can only preserve or reduce
  permission/confidence.
- `intelligence_repository.py` — Postgres persistence boundary for missions,
  evidence lineage and immutable assessments.
- `20260827_v102_financial_intelligence_officer.sql` — mission/evidence graph,
  assessments, leads, red-team records and intelligence outcomes.
- `test_intelligence_officer.py` and `test_intelligence_bridge.py` — fail-closed,
  contradiction, freshness, divergence, warning-state and admission-boundary tests.

## Storage model

### Postgres / Supabase control plane

V102 adds:

- `veto.intelligence_missions`
- `veto.intelligence_requirements`
- `veto.intelligence_hypotheses`
- `veto.intelligence_evidence`
- `veto.intelligence_evidence_edges`
- `veto.intelligence_assessments`
- `veto.intelligence_leads`
- `veto.red_team_assessments`
- `veto.intelligence_outcomes`

These tables contain bounded intelligence work products and provenance. Raw
high-frequency market payloads remain in ClickHouse/object storage.

### Proprietary intelligence memory

The long-term moat is not raw exchange prices. It is the time-indexed history of:

mission -> hypotheses -> evidence available at the time -> assessment -> decision
impact -> what happened next -> whether the lead was useful, late, false,
non-material, loss-preventing or opportunity-costly.

This dataset should become an input to source ranking, conditional edge,
similarity and model governance, without rewriting historical assessments.

## Next implementation blocks

1. Mission API and authenticated owner-scoped read models.
2. Runtime collection planner for BTC/ETH/SOL using existing market, options,
   macro and event adapters.
3. Evidence graph builder with entity/event relationships and source lineage.
4. Unknown-unknown hunter using change points, relationship breaks and anomaly
   clusters; output is an intelligence lead, never an automatic trade signal.
5. Persistent red-team worker and disagreement tracking.
6. Link assessments to immutable VETO decisions and outcome jobs.
7. Intelligence-outcome scorer: lead time, false alarm, decision impact and
   prevented-loss / missed-opportunity research labels.
8. Client UI: Missions, Active Leads, Hypotheses, Evidence Graph, Red Team,
   Early Warning and Intelligence Memory.
9. ChatGPT/MCP surface that can create/read missions and explain structured
   assessments without bypassing VETO's deterministic risk controls.

## Production boundary

V102 is the foundation. It does not claim that every required provider is live,
that an intelligence edge has been commercially proven or that corporate/global
entity coverage matches incumbent institutional data platforms. Provider health,
rights, history and forward validation remain required before authoritative
professional claims are made.
