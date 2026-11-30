# AI-CORE-05B — Scientific validation checkpoint (2026-11-30)

## Delivered

- CORE-05 uses the existing contextual agent with a four-section read-only research plan; no new provider or execution authority.
- Corrected paired F1 scoring to use the same numerical gold-value and unit validation as the existing finance benchmark. A correct citation with an incorrect labelled number, wrong unit, or missing numeric value cannot earn credit. Malformed non-string source references receive no credit instead of throwing in paired scoring. The result identifies scoring revision `numeric-label-aware-v2`; do not compare old and corrected scores without recomputing both.
- Added three paired-comparison regression methods (100 synthetic cases with wrong challenger numbers; missing values, wrong units and malformed hashes; duplicate claims).
- Added two contextual-agent regression methods for conflicting common receipts, future availability and stale observations.

## Verification status

Native isolated Python 3.13.5: 9/9 tests passed using the copied corrected `_scores`, existing `_numeric_match` and decimal parser, with a stub for the existing validated-case boundary. Includes exact/tolerance bounds, wrong numbers, units, missing values, malformed sources, duplicates, empty and unlabelled claims, and 100 synthetic adversarial paired differences. In that constructed example the challenger has F1 0, baseline F1 1, delta -1; these are NOT measured model-performance results. Full repository test execution and hosted Deep Research acceptance remain unverified. GitHub Actions for f4870c6 reported startup_failure.

## Frozen evaluation requirements before any quality claim

1. Independent, source-backed gold labels with as-of publication clocks; seal suite and model outputs before inspection. Keep training/source overlap explicit, and audit temporal and source/issuer clusters.
2. Compare VETO and baseline on the identical questions, source availability, scope, and cutoffs. Preserve both model identities and version/revision.
3. Map structured claim IDs, exact source hashes, numeric values and units to the existing benchmark schema; do not grade generated prose by simply extracting favourable citations. Current Deep Research text is not an independently scored benchmark submission.
4. Use the existing paired comparison for grounded fact F1; evaluate numeric recall, action accuracy, abstention, missing coverage and unsupported claims separately. Minimum existing breadth gate: 100 cases across >=5 domains, >=12 per domain. This gate alone is not statistical certification.
5. Test contradiction handling, unavailable sources, stale clocks and source mismatch; keep descriptive section coverage distinct from source independence.
6. Do not promote based on synthetic examples. Independent held-out labels, paired outputs, cluster-aware statistical review, and authenticated hosted/two-user acceptance are outstanding.

No deployment, database changes, paid infrastructure, provider calls, model promotion, or execution authority in this checkpoint.
