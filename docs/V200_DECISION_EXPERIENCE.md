# V200: decision experience and evidence contracts

This change turns Markets, the decision workspace, asset pages and public LIVE into surfaces of the same observed decision. It also repairs execution and outcome boundaries and introduces an isolated research adapter. The proprietary Judge remains the decision authority.

## Product changes

- Shared asset catalog, local company/crypto marks, commodity identities, FX identities and custom VETO glyphs.
- Graphite surfaces, a large decision hero, tabular numbers, restrained state transitions, keyboard focus, reduced-motion support and responsive layouts.
- Global Decision Radar with search, asset-class filters and a local watchlist.
- Shared decision, evidence confidence, evidence coverage, data integrity and published reconsideration conditions.
- Regime map from current backend regime observations. Its coordinates describe a balance of published scores; they are not another regime model.
- Evidence timeline from persisted factor changes. Event sequence is not evidence of causality.
- Session Pulse records actual observed state/confidence/reason changes. Persisted history still comes from the LIVE proof publisher. No synthetic activity, historical counts, prices, probabilities or sparklines are added.
- Public proof child routes now render through their parent outlet.

BTC, ETH and SOL can show decisions only when all required sources are available and trusted. A catalog entry for an equity, index, commodity, currency or rate does not activate an execution model. Module-ready/context-only/research assets retain their admission boundaries.

## Decision projection

`src/domain/decision-presentation.ts` is a display projection, not a trading authority. Canonical Admission `action` is authoritative; `candidate_action` cannot grant entry.

| Observation | Contract |
| --- | --- |
| Admission confidence | Finite 0..1, displayed on 0..100 |
| Coverage, quality and safety scores | Finite 0..100; a value of 1 means 1/100 |
| Admission freshness | At most 20 seconds and before its explicit expiry |
| Market safety / state | At most 15 seconds |
| Worker heartbeat | At most 45 seconds and HEALTHY |
| Quote | Own asset's observed price at most 15 seconds old |
| Market context | Own asset's observation at most 45 seconds old |
| Future-clock tolerance | At most 1 second |

Freshness expires on a shared clock even when no new response arrives. Source failures cannot reuse cached evidence as a current permission. Newer invalid rows do not revive older healthy rows. The terminal cannot substitute another asset's quote.

The chosen decision owns its confidence, factors, timestamp and model version. A safety/state gate has no Admission confidence or factors of its own. WAIT/OBSERVE remains WAIT on the display while execution continues to be blocked by existing safety policy. Simultaneous canonical LONG and SHORT entries are unavailable. The persistent publisher skips this conflict instead of creating a fictional WAIT proof.

The browser reads the configured public backend through a shared query layer. Hardcoded fallback Supabase project/key references were removed from research hooks.

## Execution and outcomes

`cross-venue-book-walk-v2` validates finite, fresh, non-crossed displayed books. It deduplicates venue snapshots, quarantines ambiguous duplicates and does not revive a healthy old book after a newer outage. The walk uses price and fees and cannot count the same liquidity twice. Instrument, side, notional, source quality and observation time accompany the assessment.

When an assessment is supplied to pre-trade, it must match the proposal and be fresh. An incomplete fill, identity/size mismatch, stale evidence or excessive cost blocks entry. Caution produces review/WAIT. The payload preserves the market decision separately from the execution gate. Missing execution remains explicitly UNOBSERVED under the existing API; this change does not introduce live order submission.

`outcome-path-v2` measures only prices at or before the horizon. A later point can establish that the horizon elapsed, but cannot change MFE/MAE, the return, or stop/target hits. Conflicting simultaneous prices and nonfinite observations remain unmeasurable. Existing versioned outcome storage can retain both calculation versions; consumers must select one methodology when aggregating, and operators should budget any historical v2 backfill.

`counterfactual_simulation.py` adds a callable, hypothetical replay boundary:
- explicit entry/exit fees, slippage, signed funding cost and cost provenance;
- direction-aware returns and first observed stop/target ordering;
- maximum observation-gap checks;
- net return, hypothetical PnL, estimated avoided loss and missed opportunity;
- TRUE/FALSE VETO classifications that can acknowledge a profitable blocked opportunity.

This is a bounded sampled-path simulation. Barrier fills use the planned price plus supplied assumptions. It is not a latency/queue/venue simulator, an actual fill receipt, or realized savings. It is not yet exposed as a dollar-savings product card.

## Personal memory attribution

A matching symbol and later timestamp no longer establish that an account fill belongs to a decision. Ledger adapters must supply explicit `decisionId`, `positionSide` and `positionEffect` lineage. Partial realized fills stay OPEN; explicit CLOSE can resolve flat outcomes too. Duplicate fills are deduplicated and conflicting duplicate IDs are quarantined.

Verified personal statistics require `decision-linked-v2` attribution. Legacy outcomes are preserved but excluded from verified baselines and behavioral pattern confidence. Missing executions cannot establish a VETO-respect rate.

Existing account adapters do not infer these new lineage fields. Their unlinked events therefore cannot resolve a decision. The existing cloud memory schema is unchanged: attribution must be rebuilt from a currently available linked ledger after a cloud reload. Persisted, server-verified memory lineage is a subsequent backend integration.

## Isolated Qlib research boundary

`qlib_bridge.py` consumes versioned FeatureSnapshot observations without importing Qlib into the decision worker. It checks:

- feature observation/availability at decision time;
- universe membership known by that time;
- label end and availability before the dataset cutoff;
- finite values, source lineage and feature quality;
- consistent feature/schema/regime/label versions and horizon;
- explicit market-data scope, excluding private user data;
- a deterministic manifest/fingerprint and immutable selected inputs.

`research_folds` keeps assets sharing a timestamp in the same fold and excludes training labels unavailable at fit time. Preprocessors must be fit inside each fold.

`qlib_frame` creates the datetime/instrument index and feature/label columns expected by Qlib's StaticDataLoader. Install the optional, isolated adapter dependency with:

```bash
python -m pip install -e "services/veto_intelligence[test,research]"
```

Then pass the prepared frame to `qlib.data.dataset.loader.StaticDataLoader` in a separately managed Qlib research environment. Labels are gross basis-point returns; net evaluation must apply the manifest costs. A candidate must still pass the existing validation, shadow, promotion and governance process. There is no automatic training job or production model promotion in this change.

Primary interface references:
- [Qlib data and StaticDataLoader](https://qlib.readthedocs.io/en/latest/component/data.html)
- [Qlib experiment recorder](https://qlib.readthedocs.io/en/latest/component/recorder.html)
- [Qlib workflow](https://qlib.readthedocs.io/en/stable/component/workflow.html)

## Validation and deployment boundaries

The PR includes decision freshness/conflict/attribution regressions, execution and outcome regressions, research leakage checks, strict TypeScript checking, a production build and HTTP route smoke checks. CI installs the lockfile, runs the new browser-domain tests and collects both Python test directories.

The source registry and production database were not mutated. Live database inspection failed with a refused connection through the connected Supabase tool, so current production schema/data and worker health still need operational verification. The browser read models require the existing market-state quality fields already declared by the frontend contract.

Visual review in the connected browser requires a reachable preview. Localhost was blocked from that browser. Production HTTP smoke tests do not establish visual or authenticated end-to-end acceptance.

Full source-licensed global-market activation, trained Qlib experiments, Nautilus/Hummingbot/LEAN integrations, server-verified historical analogues, portfolio UI expansion, a live World map, conversational intelligence and a user behavioral execution gate remain distinct follow-on work. They are not advertised as completed by this release.
