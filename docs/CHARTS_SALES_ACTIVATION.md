# VETO Charts sales activation

The release is designed for vetointelligence.com on Render LABS, backed by the Charts Supabase project. Public checkout and real trading require separate release decisions. No production credentials, payout destinations, registration documents or residential addresses belong in this repository.

## Product offers

| Offer | Monthly | Annual | Release decision |
| --- | ---: | ---: | --- |
| Free | $0 | $0 | Public Charts access, no invoice |
| Plus | $19 | $190 | Eligible for standard release after checkout acceptance |
| Pro | $49 | $490 | Eligible for standard release after checkout acceptance |
| HELIX Private | $149 | — | Own membership, 500 launch seats, independently certified delivery required |
| Research | $199 | $1,990 | Restricted catalogue preview. Research tooling is operator-only and the paid SKU is closed |

The existing Founding Pro proposal is $29 monthly for up to 100 members with a twelve-month price window. The separate HELIX founding proposal is $129 monthly with a 100-seat subcohort inside the 500 launch seats. Keep both offers closed until their terms and separate reservation, pricing, billing and renewal paths are accepted. Standard Pro and HELIX cannot be purchased at those prices through browser input.

Checkout creates a one-time invoice. A paid period starts after verified settlement or extends the paid-through date for a same-plan renewal. The renewal window is seven days. Plan changes happen after the current term. The atomic ledger preserves unrelated paid terms when one receipt is refunded and rejects attempts to switch away from a future paid period. Older orders without individual term history can preserve the current aggregate window only. The migration does not reconstruct unknown historical periods.

## Test without funds

Run `npm run test:charts-commerce`, `npm run test:helix`, `npm run test:charts-live-spot`, the route generator, both type checks, and a local Charts SSR build. Run `scripts/veto-helix-portfolio-postgres-qa.mjs` with `VETO_QA_POSTGRES_BIN` and a local `pg` driver as described in `review/helix/PAPER_STORAGE_ROLLOUT.md`. Tests use fixture receipts and disposable Supabase-like roles. No payment webhook fixture is ever sent to production.

NOWPayments Sandbox requires its own merchant credentials and IPN secret. Use a sandbox merchant and an isolated non-production callback receiver. Exercise signed, duplicate, underpaid and terminal callbacks there when credentials are available. Provider status `finished` is accepted only when the provider-fetched deposit amount matches the stored quote and `actually_paid` covers that quote in the same asset. Wrong-asset or inconsistent deposits require support review. Cryptocurrencies and networks must be verified against the merchant configuration and minimum amounts before advertising them.

## Seller publishing and market review

The initial seller profile is a natural person in Armenia. Verify the owner's ability to sell recurring-term digital access under the applicable registration and tax rules, the first buyer markets, mandatory buyer disclosures and withdrawal/refund terms, and the merchant's eligibility for the actual operator and receiving wallet. A confirmed residential address stays in private operational records. Establish whether an approved non-residential service address can satisfy the buyer disclosures, or whether disclosure is required for the chosen markets. Review payment support mailbox delivery and response ownership before publishing it as the billing contact.

Public disclosures come from approved server-side settings. Set `VETO_CHARTS_SELLER_TYPE` (`individual` or `company`), `VETO_CHARTS_SELLER_LEGAL_NAME`, `VETO_CHARTS_SELLER_COUNTRY` (ISO 3166-1 alpha-2) and `VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE` (`approved-address` or `no-address-required`). Set `VETO_CHARTS_SELLER_APPROVED_PUBLIC_ADDRESS` only for a legally sufficient, explicitly approved public address. Use `no-address-required` only after confirming that none of the initial markets requires one. `VETO_CHARTS_SELLER_PUBLIC_REGISTRATION` is required when the seller is a company. Change the approved seller configuration and policy version when the operator changes. This does not transfer a NOWPayments merchant account or permit reuse of existing credentials for a new legal entity.

## Release sequence

1. With public payment intake closed, review and apply `supabase/charts-migrations/20261120133000_vc_billing_independent_paid_periods.sql` to Charts only after matching the installed RPC fingerprint. The transaction adds the paid term and public-order acceptance record. Rehearse rollback and preserve confirmed receipts. Confirm Render builds the intended commit and check Terms, Privacy, Risk, Billing, Refunds and Support on the primary domain.
2. Keep `VETO_CHARTS_PAYMENTS_ENABLED=false`. Verify fresh registration and email confirmation in a production-controlled account path. If Render's `VITE_VETO_CHARTS_EXISTING_USER_ONLY` or `_QA` flags are active, prepare public signup alongside the eventual approved sales deployment and confirm Supabase signup and mandatory email verification settings. Exercise account isolation, support delivery and hosted checkout without transferring money.
3. Settle the owner's real private Plus invoice when the owner is ready. Inspect the provider state and amount server-side, match the stored provider ID, confirm the signed callback (or authenticated reconciliation where a callback is delayed), verify one `finished` receipt in Charts and check exact entitlement start/end, paid features and invoice history. Never treat a fixture or manually assigned membership as proof of payment.
4. After explicit final launch authorization, configure `VETO_CHARTS_SELLER_POLICY_APPROVED=charts-billing-v1`, `VETO_CHARTS_APPROVED_SALE_COUNTRIES` (comma-separated ISO country codes), `VETO_CHARTS_VERIFIED_CONTROL_ORDER_ID` (the completed real Plus or Pro order), and `VETO_CHARTS_PUBLIC_SALE_PLANS=PLUS,PRO`. Set `VETO_CHARTS_PAYMENTS_ENABLED=true` for the reviewed Render deployment. Confirm anonymous availability contains exactly the approved plans and authenticated checkout records the currently accepted billing policy and the buyer's declared residence. Residence is self-reported. It does not replace payment-provider eligibility or jurisdiction checks.
5. Pause new public invoices by setting `VETO_CHARTS_PAYMENTS_ENABLED=false`. Keep the Charts-specific provider credentials and webhook running to reconcile already bound orders. The purchase pause does not cancel accounts or erase receipts. Check that anonymous checkout is unavailable and that signed provider callbacks can still reconcile existing orders.
6. HELIX paid delivery is separate. The source catalogue and merchant contract, `VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED`, `VETO_CHARTS_HELIX_DELIVERY_CERTIFIED`, the Charts ledger guard and the explicit plan allowlist must agree. Verify the hosted worker, exchange data, owner permissions, risk settings, journal, protective close after suspension, emergency stop and incident handling against the marketed scope. Keep live order switches off. Any future client order execution requires engineering, operational and jurisdiction-specific legal acceptance independent of billing.
