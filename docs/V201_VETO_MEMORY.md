# V201 — VETO Memory and Historical Analogues

## Purpose

V201 turns the existing outcome/similarity foundation into a server-verified, descriptive historical-memory surface for a current VETO decision.

It answers a narrow question:

> What happened in sufficiently similar market states that were fully known and resolved before this decision was made?

It does **not** answer:

- what will happen next;
- the probability of profit;
- whether the user should override the current VETO decision;
- whether a model should be promoted;
- whether an order may be executed.

The proprietary VETO Judge remains the only decision authority.

## Architecture

```text
committed StructuredDecision
        |
        +--> immutable decision + factors + reconsideration + outcome jobs
        |
        `--> post-commit historical-memory publisher
                  |
                  +--> PUBLIC_MARKET / VETO_DERIVED only
                  +--> user_id IS NULL on source + candidates
                  +--> prior decisions for same instrument/direction/trade horizon
                  +--> matching decision model + calculation contract
                  +--> exact factor -> feature_version schema match
                  +--> exact regime-key schema match
                  +--> explicit mapped outcome horizon
                  +--> outcome-path-v2 only
                  +--> outcome resolved before current decision time
                  +--> point-in-time feature/regime comparison
                  +--> duplicate-state/factor quarantine
                  +--> minimum sample + period-diversity gate
                  +--> internal outcome/price lineage
                  |
                  `--> public.veto_decision_memory
                              +--> opaque analogue ids
                              +--> hashed public lineage fingerprints
                              +--> pinned methodology versions
                              +--> RLS expiry at valid_until
                              |
                              `--> fail-closed browser parser
                                       |
                                       `--> Historical Analogues UI
```

## Similarity contract

`regime-similarity-v2` extends the previous aggregate-only helper.

A candidate historical state is excluded when:

- the state id is duplicated;
- its decision model/calculation contract differs from the current decision;
- its factor set or any `feature_version` differs from the current comparison schema;
- its regime-key schema differs from the current decision;
- a comparison feature/regime value is missing, non-finite or malformed;
- the outcome is malformed;
- the state or its resolved outcome was not available by the current decision timestamp;
- similarity is below the configured threshold.

Individual historical analogues are not returned until the aggregate sample gate and period-diversity gate pass. This prevents a few visually attractive examples from being shown without a supporting comparison set.

The default public-memory gates are:

- at least 30 comparable states;
- at least 2 UTC historical periods;
- at least 3 and at most 5 lineage-complete displayed analogues;
- current outcome calculation version only (`outcome-path-v2`);
- same instrument, direction and trade horizon;
- mapped outcome horizon (`scalp -> 5m`, `swing -> 24h`, fixed horizons map to themselves);
- matching decision model/calculation version;
- matching factor names and `feature_version` values;
- matching regime-key schema;
- `PUBLIC_MARKET` or `VETO_DERIVED` history only;
- source decision and historical candidates must be non-user-linked (`user_id IS NULL`).

Positive and negative outcome shares are raw observed frequencies inside the gated comparable sample: strictly positive and strictly negative signed outcomes respectively. A zero outcome belongs to neither share, so the two percentages are not required to sum to 100%. They are descriptive frequencies, not calibrated probabilities. `expected_outcome_bps` is the separate similarity-weighted historical mean.

## Point-in-time integrity

The current decision timestamp is the cutoff.

A historical decision may be used only when:

1. the historical decision existed before the current decision;
2. its selected outcome had already been resolved before the current decision;
3. its factor and regime values are the values persisted for that historical decision;
4. the factor/version and regime-key schemas remain comparable to the current decision;
5. the selected outcome uses the required versioned calculation methodology.

A later price, later-resolved outcome or future-known label cannot enter the current analogue set.

## Publication and failure semantics

`persist_structured_decision()` commits the authoritative decision graph first.

Historical-memory publication happens only after that transaction has completed. Memory is derived and non-authoritative:

- a missing V201 migration is a no-op;
- insufficient or incompatible history is a no-op;
- private or user-linked decisions are a no-op;
- publication failure is logged but cannot roll back the source decision.

This preserves the established fail-closed decision boundary while making Historical Analogues opportunistically available when evidence is strong enough.

## Public read model

Migration: `db/migrations/20260901_v201_decision_memory.sql`

`public.veto_decision_memory` stores only gated descriptive snapshots. The table contains explicit database constraints that prevent it from granting decision, risk or execution authority and pins V201 to `regime-similarity-v2` / `veto-decision-memory-v1` until a deliberate future migration changes the contract.

Raw internal price/source lineage is not published. Public analogue ids are opaque and lineage is represented by deterministic SHA-256 fingerprints, while the authoritative full lineage remains in internal VETO decision/outcome storage.

Public RLS also requires `valid_until > now()`, so an expired snapshot is not merely hidden by the UI — it is no longer readable through the public policy.

The browser validates the row again before display:

- expected asset must match;
- source decision must not be expired;
- trade and outcome horizons must form an allowed mapping;
- sample and period gates must still be present;
- positive and negative frequencies cannot jointly exceed 100%;
- analogue count must remain between 3 and 5;
- analogue ids and lineage fingerprints must be unique;
- analogue ranks must be contiguous from 1 and every analogue must predate the source decision;
- analogue outcome calculation version must be `outcome-path-v2`;
- analogue lineage must be a SHA-256 public fingerprint;
- memory/similarity methodology versions must match the supported V201 contract;
- all three authority fields must be `false`;
- semantic scope must be `DESCRIPTIVE_ONLY`.

The client reads only the newest row for an asset. A newer invalid row never revives an older healthy row.

## UI semantics

The Decision Context adds `VETO MEMORY · HISTORICAL ANALOGUES` below Regime Map and Evidence Timeline.

It may show:

- comparable sample size;
- observed positive-outcome share;
- median MFE and MAE;
- average similarity;
- period coverage;
- up to five ranked historical analogues with signed outcome, MFE, MAE, timestamp/horizon.

It deliberately does not show a `win probability`, synthetic price path or fake sparkline. The positive-outcome share is explicitly an observed historical frequency in the gated sample, not a probability of future profit. Full historical path visualization can be added only when a server-verified path contract is available.

The snapshot expires with the source decision and disappears from the public/current-decision surface when `valid_until` is reached.

## Operational activation

V201 code can be merged while Vercel/Supabase are unavailable. Do not report the feature as live until the following checks pass against the intended production environment:

1. Back up and confirm the target Supabase/Postgres project.
2. Apply `db/migrations/20260901_v201_decision_memory.sql` after all earlier migrations.
3. Verify RLS, expiry behavior and `veto_intelligence_runtime` insert permissions.
4. Confirm `veto.decision_outcomes` contains `outcome-path-v2` history with explicit source-price references.
5. Confirm comparable historical rows use the intended decision model/calculation, factor-version and regime-key schema.
6. Confirm public-memory source/candidate decisions have `user_id IS NULL`.
7. Start the long-running VETO worker and persist a non-user-linked `PUBLIC_MARKET` or `VETO_DERIVED` structured decision.
8. Confirm thin or schema-incompatible samples publish nothing.
9. Once the gates are met, confirm the latest memory row is created, exposes only opaque public lineage, and contains no private-user data.
10. Confirm the public read policy and browser both suppress the row after the source decision expires.
11. Restore a reachable Vercel preview and visually review desktop/mobile layouts.
12. Verify authenticated and anonymous read behavior against the intended product policy.

## Historical backfill

V201 does not fabricate or silently convert old outcomes. If enough compatible `outcome-path-v2` history does not yet exist, the UI stays empty.

Any future backfill must:

- use the versioned outcome path methodology;
- preserve decision-time and outcome-resolution timestamps;
- preserve internal source-price lineage;
- preserve the decision model/calculation, factor-version and regime-key contract used for comparison;
- exclude user-linked rows from this public memory product;
- remain separated from user-private history unless a separate explicit consented private-memory product is designed.

## Follow-on work

V201 intentionally does not implement:

- full tick/queue/latency simulation;
- NautilusTrader/Hummingbot/LEAN integrations;
- trained Qlib experiments;
- path-chart analogues without verified path storage;
- portfolio-aware analogue cohorts;
- VETO World / geospatial intelligence;
- behavioral execution gating.
