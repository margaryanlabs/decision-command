# V207 · HELIX Private $149 — commercial and real-trading readiness (16 Nov 2026)

## Exact delivered source
Draft PR #846 targets isolated V206. Existing Charts PLUS ($19) and PRO ($49) remain unchanged. HELIX has a **$149 USD monthly-only** fixed-price server SKU; no annual checkout, no $129 founding reservation, no automatic recurring merchant charge. V207 extends provider receipt identity and order validation, membership ownership and expiry checks, source-only checkout preview, HELIX→PRO baseline feature entitlement and a draft transactional SQL constraint migration. The independent HELIX membership authorizer never accepts legacy PRO or another user's membership.

## Release gates intentionally not met
- The HELIX source catalogue still has `checkoutEnabled:false`, `paymentProviderIntegrated:false`, `realTradingEnabled:false`; Charts plan `HELIX.available=false`. No merchant or client field alone can open checkout.
- Additional server gates require `VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED=true` and `VETO_CHARTS_HELIX_DELIVERY_CERTIFIED=true` **after** successful subscription delivery QA. The existing `VETO_CHARTS_PAYMENTS_ENABLED=true` alone is insufficient.
- `docs/sql/V207_HELIX_149_BILLING_REVIEW.sql` is **review-only**: it compares the four existing production Charts constraints and the SHA-style md5 fingerprint of its exact observed settlement function. It is **not a replacement for a migration/rehearsal**. Never apply it to the institutional VETO Intelligence DB.
- No paid HELIX checkout, entitlements or LIVE orders have been activated. No Supabase writes, DNS changes, real exchange keys or Render deployments were made.
- Existing HELIX Binance/Bybit/OKX futures connectors are still planned, not production execution; Exchange Command is spot only and source-gated. Need real read-only key validation, server credential vault, signed create/cancel/reconcile lifecycle, leverage/margin funding/position safety and emergency kill-switch before LIVE admission.
- V202 atomic owner-wide spot reservation RPC is not installed in Charts production. Do not fall back to non-atomic V197 RPC.

## Evidence / missing verification
- Read-only current Charts LABS2 catalog showed all four expected SQL constraint names.
- Read-only SQL predicate matrix ran **7/7**: $149 HELIX monthly valid, $129/$49/annual HELIX invalid, previous PLUS/PRO/RESEARCH catalog valid.
- Checked-in Node tests were **not executed**: GitHub Actions `startup_failure` 0 jobs; Render LABS out of build minutes and 25/25 free service cap in both accounts.
- Still required: real Node/TS build, two-owner RLS, SQL TEMP+ROLLBACK and transaction locking QA, provider signed IPN webhook/idempotency/refund/expiry, complete browser UI at mobile sizes, verified service delivery, operator consent and live exchange safety pilot.

## Work separation
This PR is **commercial infrastructure and owner access**, not a certification that HELIX wins in markets. No promise of profitability or live execution is made. Once a safe proof exists and production preview passes, the user can authorize a separate controlled LIVE pilot. See #845 release-control and V206 Draft #844.
