# AI-V3-033 — Commercial readiness (HOLD)

Reuse existing Charts commerce catalogue, checkout, owner-scoped membership and capability resolver; no new SKU or payment implementation.

| Charts tier | Catalogue monthly USD | V3 AI release state |
|---|---:|---|
| FREE | 0 | Existing authenticated pilot remains independent of payments |
| PLUS | 19 | Existing Charts benefits; no new paid AI access |
| PRO | 49 | Existing SERVER_RESEARCH capability; V3 paid activation not open |
| RESEARCH | 199 | Closed |
| HELIX | 149 | Closed for new checkout, separate private product |

Annual pricing unchanged. The institutional $99 My VETO Pro is a separate product. No new pricing promises, payment activation, subscription grants, provider spend or limit changes.

Optional GET /api/veto-synapse?access=research uses the existing verified Charts actor and server-only checkChartsPaidCapability(ownerId,"SERVER_RESEARCH"). VETO_AI_V3_COMMERCIAL_STATUS_ENABLED must be true; no setting changed. Returns membership status only, no payment metadata or user identity. Backend errors remain unavailable rather than asserting FREE. Paid AI activation NOT_OPEN, no quota upgrade, no operator or execution authority. Existing access=1 and public dialogue behavior unchanged. A confirmed plan does not bypass licensing, private/experimental flags, authentication or quota.

Existing Python contextual agent shares the atomic database quota "copilot" (30 per actor per UTC day); dialogue calls the same path for new answers. Existing saved-conversation limits 40 conversations / 20 turns. No new rate policy introduced. Paid AI feature admission, coordinated Python enforcement, entitlement expiry/revocation, plan change and Stars/legacy resolution, cross-account isolation and transactional quota require end-to-end tests. Do not infer paid AI readiness from Charts checkout readiness or from catalogue flags. Merchant identity, terms/refunds, approved countries, signed IPN, amount/currency/order/owner reconciliation and delivery tests remain mandatory before selling AI. No live payment test or actual account access tested here.

10 isolated cases executed on fetched committed access branch with mocked actor and entitlement dependency. Full gateway integration suite extended, not run; no full native build/real account/DB acceptance. Production remains HOLD.
