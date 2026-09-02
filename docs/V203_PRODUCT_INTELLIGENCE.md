# V203 product intelligence

## Delivered surfaces

- `/intelligence`: Natural Earth coordinate map, world-event category filters,
  source links, verification timestamps, exposure channels and asset matching;
  directed capital-pressure graph with node filters and accessible evidence table.
- `/app`: observed read-only Hyperliquid account plus additional-position scenario,
  before/after leverage and gross concentration, user-entered limit capacity;
  explicit self-reported user-risk preview with no automatic activation.
- `/ai`: current-decision interrogation in RU/EN, evidence identity/source citations,
  reconsideration, confidence explanation, world and capital queries. This extends
  the existing account/ledger assistant without replacing it. Deterministic intent
  routing, not a newly connected LLM. Answers recompute as their evidence expires.

## Backend and safety

`product_context.build_product_context` consumes normalized public observations.
Only explicitly approved flow sources and distribution-approved world events can
be exported. Private lineage and unverified dollar amounts are excluded. Duplicate
IDs, stale/future observations and bad numerical data cannot create valid context.
`assess_world_risk` adapts verified active/upcoming events to existing EventRiskAssessment.
`analyze_pretrade` now honors that assessment's wait gate independently of the
feature vector; events cannot independently grant ENTER.

`user_risk.assess_user_risk` validates owner, full proposal fingerprint, source,
policy version, completeness, freshness, daily limits, size and cooldown. The
pretrade hook blocks new admission when required evidence is absent or a limit
fails, while retaining the underlying market thesis in the decision payload.
An owner binding and persistence guard prevent personal-gate decisions from
entering public market records or another user's history. PASS grants no execution
authority. Existing-position thesis-invalidated EXIT behavior remains intact.

Portfolio concentration uses gross same-asset exposure; an opposing new leg cannot
hide exposure by netting. Both gross and net are reported separately. It remains
an additional-position calculation, not a reduce-only/order-position reconciliation
model. No unmeasured correlation or VaR numbers are displayed.

## Activation deferred by request

No production credentials, migration or deployment was changed. No new DB migration
is required. Existing V201 migrations/runtime remain separate release gates.

An operator must publish the result of `build_product_context` at an approved HTTPS
JSON endpoint and configure server-only `VETO_PUBLIC_CONTEXT_URL`. The `/api/context`
proxy validates and whitelists the payload with a five-second timeout, 512 KB bound,
no redirects and no browser credentials. Without configuration, the UI explicitly
reports NOT_CONFIGURED and shows no invented events or capital flows. The context
fingerprint is traceability, not a cryptographic source signature; trust comes from
the operator-approved HTTPS publisher. Renew exports within five minutes and source
observations within their own freshness limits.

Provider ingestion/licensing and automatic publisher scheduling are not included.
World exposure channels must come from a reviewed mapping/adapter; they are not
price forecasts or proven causal claims. Asset IDs must match the selected UI
symbol exactly; add explicit canonical mappings in the provider adapter as needed.

Private runtime adapters must load owner-scoped observed history and configured
policies and pass `user_risk`, authenticated `principal_id`, and `require_user_risk`
into `analyze_pretrade`. Do not accept browser previews as authoritative evidence.
No runtime enforcement is claimed before that integration/activation. The current
browser form is deliberately transient and does not save or activate a policy.

## Checks

Python tests cover public export boundaries, world event gating, freshness,
user/proposal ownership, private persistence, limit enforcement and gross/net risk.
Node tests cover runtime parsers, duplicate IDs, expiry, non-authoritative previews,
evidence-grounded conversation and the bounded public-context proxy.
`test:decision-experience` includes the new Node suite in existing GitHub CI.

Map outline: Natural Earth 110m land, public domain.
Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson
Terms: https://www.naturalearthdata.com/about/terms-of-use/
Derived equirectangular path only; no geopolitical event data is bundled.
