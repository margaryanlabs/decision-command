# VETO Charts — Commerce & Onboarding foundation (2026-11-12)

## Scope and confirmed state
- Consumer product **VETO Charts**, not institutional VETO Intelligence.
- Public product is selected by `VITE_VETO_CHARTS_PRODUCT_SITE=true`.
- Charts Supabase project: `zomtqhwbkzvgbaxfzxvs` on account LABS2.
- Institutional Supabase database, account roles and $99 / 30-day NOWPayments workflow must not be reused.
- Current Charts database: `vc_entitlements` supports only `FREE` and `PRO`; no proven Charts merchant flow.
- Existing-account-only registration gates remain in effect until email delivery and two-owner data isolation pass QA.
- This branch deliberately **does not change any Supabase tables, auth providers, DNS or deployment**.

## First implementation in this branch
- `src/domain/veto-charts-commerce.ts`: separate catalogue and prices; `paymentsLive=false`; `foundingEnrollmentLive=false`.
- `src/domain/veto-charts-lifecycle.ts`: event policy, consent checks, dedup/cooldown, bilingual founder copy. This is not an email sender.
- `src/components/charts/veto-charts-membership.tsx`: responsive RU/EN preview pricing screen; no clickable paid checkout.
- `src/components/charts/veto-charts-founder-welcome.tsx`: dismissible first-21-days welcome, stored locally per user. No outbound emails.
- `src/routes/pricing.tsx`: route switches to Charts presentation only on Charts product build.
- Tests in `tests/veto-charts-commerce.test.mjs`.

## Provisional prices — not active offers
| Plan | Monthly USD | Annual USD | Status |
|---|---:|---:|---|
| Free | 0 | 0 | Existing public capabilities only |
| Plus | 19 | 190 | Preview / unavailable |
| Pro | 49 | 490 | Preview / unavailable |
| Research | 199 | 1990 | Future research tier |
| Founding Pro | 29 (first 12 months) | none | Proposed cap 100, no live inventory |

**Founding 100 is not a lifetime discount.** Server inventory, validation of eligibility, payment confirmation and expiry rules are prerequisites. Never manufacture "remaining spots".

## Transactional messaging / Founder welcome
- The in-app welcome is shown based on verified Supabase Auth `created_at`; it is not a marketing email.
- Founder's RU and EN email template is content-only. Emails must not be sent before:
  - domain ownership and verified sender domain;
  - company mailbox or forwarding capable of receiving replies;
  - double-delivery protections, template approval, unsubscribe for marketing, data retention controls;
  - idempotent event ledger and rate limits; user locale;
  - explicit confirmation that the CEO sender name and reply handling are accurate.
- Paid promotions require marketing consent, and successful paper observations must come from server-verified forward trades only.

## Verified Resend Labs state (2026-11-12)
- `vetointelligence.com` verified for **sending**; receiving disabled for this Resend domain.
- A new **forwarding-mode** Resend inbox was created for `payments@vetointelligence.com`.
- Inbox forwarding target: `84fd943c@eomelausil.resend.app`.
- **Not functional for incoming domain email yet**: current mail/DNS provider must forward messages sent to `payments@vetointelligence.com` to that receiving target.
- Do not change primary domain MX records blindly, since other mail routing might already exist. Test inbound and outgoing replies before using this as an official payment provider address.
- No customer-facing emails were sent.

## Corporate email / NOWPayments onboarding checklist
1. Check existing DNS/MX ownership and hosting for `vetointelligence.com`; do not overwrite records blindly.
2. Create `payments@vetointelligence.com` receiving email, and `support@... ` as a monitored reply destination; verify mail in and mail out.
3. Free forwarding can be configured through Cloudflare Email Routing if the domain DNS is hosted there; otherwise use DNS-provider-specific email setup or a full hosted inbox.
4. Prepare `notifications@` and `founder@` after sending-domain SPF/DKIM/DMARC tests. Resend can handle application transactional messages after sender verification.
5. NOWPayments: choose truthful individual/business account type. Official help permits personal email with extra activity and website details; corporate email requirement may apply to specific partner/fiat flows.
6. Confirm approved jurisdiction/business use, merchant onboarding, settlement wallet **outside source code**, network/currency fees and customer support terms.
7. Obtain Charts-only merchant API key/IPN secret and put them in private Render service settings, never `VITE_*`, GitHub or browser. No production settings are changed by this branch.

## Payments implementation — separate follow-on
- Create new `vc_payment_orders`, `vc_subscriptions` and `vc_membership_events` with RLS and server-only privilege grants. Do not alter existing institutional tables/migrations.
- A Charts-only server endpoint calculates server-owned plan price; never trust browser price, plan privileges or user_id.
- Verify original signed NOWPayments IPN plus provider-fetched payment details, matching currency, amount, provider payment ID, order ID and owner. Make state transitions idempotent and monotonic; refuse replay/fake successes.
- Do not grant entitlement on success-page navigation or user-controlled metadata. Grant only after verified paid state and durable database transaction.
- Test pending, short-paid, wrong coin/network, expired, duplicated callback, concurrent callbacks, refund, chargeback if applicable, and renewal grace/expiry.
- Do not enable annual / auto-renewal until provider and legal consent flows are validated. Define cancellation/refund terms and receipts.
- Existing `vc_entitlements` only supports Free/Pro; upgrading it requires a designed migration after QA, not a client-side string update.

## Launch gates
- [ ] Actual Charts website build verified (mobile + desktop)
- [ ] New user registration QA after the existing-user-only gate is deliberately lifted
- [ ] CI typecheck / build and tests including `node --experimental-strip-types --test tests/veto-charts-commerce.test.mjs`
- [ ] Email sender + receiver verified
- [ ] Supabase isolated product schema migration reviewed and security advisors clean
- [ ] NOWPayments merchant acceptance and sandbox to signed IPN
- [ ] Data, privacy, refund, cancellation and risk disclosures reviewed
- [ ] Only then open paid checkout and approved lifecycle sends

## Domain operations (discovered setup)
- Domain registrar and previous DNS editor: **Namecheap Advanced DNS**. Website is hosted on Render.
- Earlier web DNS configuration used an apex A record to Render and a `www` CNAME to Render. **Never delete, overwrite or reset nameservers** when enabling mail.
- Namecheap Free Email Forwarding is available only when the domain uses Namecheap BasicDNS/PremiumDNS/FreeDNS, not arbitrary external nameservers.
- In Namecheap: Domain List → Manage → Advanced DNS → Mail Settings → Email Forwarding → Save, then Domain tab → Redirect Email → Add Forwarder with alias `payments` and destination `84fd943c@eomelausil.resend.app`.
- The Mail Settings change can generate MX and SPF settings. Review the existing records and preserve verified Resend sender DKIM and SPF arrangements. Do not blindly switch MX if another receiving provider exists.
- Wait for DNS propagation, then test email from a separate external address, and inspect the Resend Labs forwarding inbox before registering a merchant.
- Authoritative vendor instructions: https://www.namecheap.com/support/knowledgebase/article.aspx/308/2214/how-to-set-up-free-email-forwarding/
- This PR does not access or change Namecheap DNS. Resend inbox exists but receiving at the branded address is **not** verified yet.

## Consumer OAuth and institutional merchant isolation
- A production-only OAuth helper allows Google/Apple only after individual provider-ready flags are set. Both flags default to absent (hidden UI).
- These providers use the **Charts Supabase** client and a verified `https://vetointelligence.com/account` return path, not Intelligence Supabase.
- If existing-user-only access is enabled, social sign-in buttons remain hidden to avoid opening registration in the QA environment.
- The institutional `/checkout` page redirects consumer Charts builds to the Charts membership preview.
- Institutional payment create/IPN/status and institutional entitlement endpoints are blocked or unavailable in Charts mode; a shared merchant env flag must not open VETO Intelligence $99 subscriptions on Charts.
- Added tests for OAuth redirect validation and institutional merchant disabling.
- Avoid enabling OAuth before registering the website and Supabase callback URLs with the individual identity providers.

## V141 draft — server-side settlement protocol, NO deployment (2026-11-12)
- New `src/domain/veto-charts-payment-protocol.ts`: exact server-defined USD prices, fixed integer cents, allowed NOWPayments states, monotonic state transitions, strict order/provider/coin identity comparison, and month-end-safe period arithmetic.
- New `src/lib/veto-charts-payments.server.ts`: independent Charts merchant namespace and HMAC-SHA512 canonical IPN validation with constant-time signature comparison. Required Charts-only credentials are NOT currently configured. Hard-coded catalogue launch switch remains OFF.
- New **unapplied** `docs/sql/VETO_CHARTS_COMMERCE_SCHEMA_PREVIEW.sql`: owner-read-only `vc_billing_orders`/`vc_billing_memberships`, private `vc_billing_events`, founding seats restricted to 1–100, RLS plus REVOKE/grants. This is an engineering proposal, NOT a migration; it must be generated with Supabase CLI and tested before applying.
- Additional security tests in `tests/veto-charts-payment-protocol.test.mjs` and `tests/veto-charts-payment-security.test.mjs`. `npm run test:charts-commerce` now gates prebuild.
- **Signed callback AND server-fetched provider receipt** are required before an order is even eligible for settlement; *both checks are insufficient without an atomic database transaction* that guarantees at-most-once grant and refund/revocation handling. That transaction and real Charts checkout API have NOT been implemented.
- `created`, `waiting`, `confirming`, `confirmed`, `sending`, and `partially_paid` must NOT grant access. `finished` is necessary but only verified server-side; `refunded` revokes/adjusts access per reviewed policy. Do not trust a success page or raw IPN.
- NOWPayments docs: https://nowpayments.io/help/dashboard/how-to-view-past-payments-and-purchases ; https://nowpayments.io/help/what-is/what-is-ipn

### QA blockers and existing Supabase security advisories
- GitHub Actions workflow failed to start and Vercel returned a build-rate-limit check on the prior commit; that is an **infrastructure/CI blocker, not proof that this implementation passed tests**.
- Supabase LABS2 security advisor shows existing public-callable `SECURITY DEFINER` Paper/observer functions and authenticated-callable privileged functions. These MAY be intentional public observers. Check source, intended privileges and owner authorization before commercial release; do not revoke blindly because public Paper products may depend on them.
  https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- Paid products need a test run with two distinct users to confirm RLS and access isolation (read own membership, no read of other owner, no client insert/update/delete).
- Existing `vc_entitlements` permits only `FREE` and `PRO`; new subscription tiers are not active and must not be shown as unlocked.
- No public website visual QA or end-to-end payment has been verified in this session.
