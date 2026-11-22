# VETO Charts production release

The Render LABS service is `veto-charts-live` (`srv-dbqctpl6e07s73eri20g`). Its deploy branch is `release/veto-charts-v134-production-candidate-20261111` and autodeploy is off. The Charts database is project `zomtqhwbkzvgbaxfzxvs`.

The release combines Checkout and Billing (#862), managed HELIX and VETO Bots (#863), customer UX and VETO Assist (#864), and public SEO (#865, stacked on #864). The Render starting point is `a51b4a87b7ec85fd689df95994f11f7be18582e3`, deploy `dep-dbvrb8ks728c73bnu3hg`. It already contains the public launch, HELIX seat guard and private-control commerce updates leading through #861.

## Release checks

- Run `npm ci --no-audit --no-fund` and `npm run qa:charts-v134-candidate` with the same Charts public Auth configuration used in Render. Keep the strict dependency audit enabled.
- Check the built site with `node scripts/veto-charts-public-seo-qa.mjs` against a local Nitro server. Verify the primary host and all localized sitemap URLs again after Render deploys.
- Run the Support PostgreSQL test, the Spot/Futures PostgreSQL acceptance script and the Paper/Billing PostgreSQL acceptance script using disposable databases. Run the existing checkout browser scenarios against the build with fixtures and verify purchase availability on the deployed site.
- Keep public Checkout and real order dispatch closed during this release. Verify the merchant preflight, public billing availability and the standing HELIX worker's dispatch status. Support articles, FAQ and the email link are available without the ticket schema.

## Schema and rollback

The billing migration adds four nullable columns and replaces the settlement RPC. Before applying it, capture the installed function definition and ACL and check the old function fingerprint, affected order count, and the absence of the new columns. The expected function fingerprint is `60d836f6c5bcf0c033ced2c32ed0baf9`. If the backfill would update existing paid orders, capture a restorable database backup before migrating. Review the isolated database settlement and refund test results.

If deployment or smoke checks fail, use Render's Rollback action for deploy `dep-dbvrb8ks728c73bnu3hg` or deploy a fast-forward recovery commit with the previous production tree. Verify the live SHA, Charts health, merchant intake state and restored user paths. Keep autodeploy off. The previous web revision can read the additive billing schema. Keep the new billing columns and receipts during a web rollback. If the RPC itself needs recovery, pause new invoices, inspect provider settlement since the cutover, and restore the captured RPC and service-only grants in a transaction with a fingerprint check. The baseline RPC is also in `supabase/charts-migrations/20261112173647_vc_billing_refund_revoke_without_date_constraint_violation.sql`.

Support tickets require operator enrollment, response coverage and a retention decision before the ticket rollout. The managed trading migrations and worker activation require separate hosted acceptance for each market, reconciliation and protective exits, and the owner's explicit live authorization. See the support desk, sales activation and HELIX acceptance documents for the independent release conditions.
