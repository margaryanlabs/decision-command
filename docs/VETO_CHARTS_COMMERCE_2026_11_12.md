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
- Draft separate `vc_billing_orders`, `vc_billing_memberships`, `vc_billing_events` and Founding seats with RLS and server-only privilege grants. Do not alter existing institutional tables/migrations.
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

## Domain & incoming mail — corrected registrar information
- The founder clarified that the domain was bought through **“Тотел”** (provider spelling and DNS delegation still need independent confirmation). Prior Namecheap registrar assumptions were incorrect.
- The public Charts site is hosted in the **Render Labs** workspace; the domain provider/registrar and authoritative DNS manager may differ from the hosting service.
- Do NOT change MX, SPF, DKIM, DMARC, nameservers or Render A/CNAME records without first checking the authoritative DNS zone.
- Resend Labs sending domain is verified; a forwarding inbox for `payments@vetointelligence.com` exists, but branded inbound mail remains unverified until a forwarder is configured with the actual DNS/mail provider.
- Destination of the existing Resend forwarding inbox: `84fd943c@eomelausil.resend.app`.
- Test delivery using an external mailbox after setting up forwarding. No inbound routing or production DNS was changed by this branch.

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

## Premium commercial UX / user journey (2026-11-12)
- Membership Studio fully redesigned with the evidence-first VETO visual language (graphite + muted burgundy, restrained glass, responsive mobile layout), four honest provisional plans, an illustrative Decision Workflow, accessible plan comparison, FAQ and founder note.
- All paid CTA links lead only to current Free account/register routes, never a nonfunctional checkout. Existing-user-only QA mode still routes to Login.
- Founding Circle shows the prospective 100-person plan without claiming reservations, sales, lifetime pricing or live availability.
- New member welcome in account asks for research intent (Charts / Eye Lite / Paper Bot / Academy), stores the choice only in owner-keyed localStorage, and navigates to an actual product route.
- Membership journey in account shows server-read Free/Pro label plus a clearly inactive Founding preview. Consumer Auth remains in Charts Supabase only.
- Paper bot shows a contextual, honest plan discovery notice after at least **3 owner-scoped server-recorded closed virtual fills** (never counts public observer fills). No demo stops, premium privileges or live payments are granted by this notice.
- Email sending is not yet wired to registration; welcome HTML and plaintext are prepared as templates only. No messages are sent without a verified reply address, duplicate prevention and delivery QA.
- IMPORTANT: Render Labs **veto-charts-live** still deploys from release/veto-charts-v134-production-candidate-20261111 and auto deploy is OFF. Commercial work uses a separate branch based on V140 Academy; central release coordinator must reconcile branches prior to release. No production switch performed.

## Live-first integration (2026-11-12)
- Actual Render Labs web service: `veto-charts-live`, ID `srv-dbqctpl6e07s73eri20g`, normal source branch `release/veto-charts-v134-production-candidate-20261111`.
- This integration branch was created from the current live source branch HEAD **after** Eye Lite V6 / Academy changes, not from the earlier V140 preview or the institutional product.
- Only commerce-related modules were added. Exact account/Paper changes from V147 source were verified to differ from this base only in commercial onboarding additions. No market data engines, Eye Lite, Academy, Community or Supabase schema were replaced.
- The Charts-only `/pricing` route is connected to both the existing SSR TanStack route and the original Charts standalone Vite router; landing links to `/pricing`.
- The strict V134 candidate gate now also asserts `VITE_VETO_CHARTS_PRODUCT_SITE=true` before deployment to prevent a misleading $99 institutional pricing view on the Charts website.
- Paid checkout, merchant credentials, Founding seat allocation and welcome email sends remain disabled. No changes were made to the live Render service, SQL, DNS or private Auth accounts.
- This work targets the existing Render service via a dedicated pull request. The central release manager should merge/deploy only after the service's exact branch HEAD, production env and QA are re-verified.

## Charts-only full billing and post-payment lifecycle (2026-11-12)

Target is EXISTING Render Labs web service veto-charts-live, source branch release/veto-charts-v134-production-candidate-20261111, with the code changes in live-first draft PR #793. No new website and no production deployment.
Applied to LABS2 Charts Supabase only (zomtqhwbkzvgbaxfzxvs):
- supabase/charts-migrations/20261112172617_vc_charts_one_time_billing_atomic_foundation.sql
- supabase/charts-migrations/20261112173647_vc_billing_refund_revoke_without_date_constraint_violation.sql
- supabase/charts-migrations/20261112174105_vc_charts_founder_welcome_idempotent_delivery_log.sql
Database rollback smoke tested: finished grants PRO once; duplicate finished does not extend; refunded revokes to FREE. No test account, order or subscription persisted. Ordinary users have owner-read-only access; they cannot mutate paid state or call service-only settlement functions. Founder welcome unique claim returned true once/false on replay in rollback test.

### Entire consumer journey
1. /pricing is the real Charts membership page (RU/EN). Only Plus and Pro appear purchasable when Charts server GET /api/vc-billing/availability returns ready. Founding and Research remain closed.
2. /billing lets an authenticated, verified Charts user choose Plus $19/190 or Pro $49/490, one-time monthly or annual, and supported crypto asset/network. The server, not browser, computes USD price and owner identity.
3. POST /api/vc-billing/checkout creates a private order, prevents duplicates or overlapping plans, requests NOWPayments POST /v1/payment and validates provider payment ID, amount, currency, order ID and wallet before displaying a deposit address.
4. The user pays only the displayed address and correct network. GET /api/vc-billing/status shows user-owned status, POST /api/vc-billing/reconcile is rate-limited to 45 seconds, and browser refresh can recover the pending server order.
5. POST /api/vc-billing/nowpayments/ipn requires Charts-only HMAC signature, server independently fetches GET /v1/payment/{id}, validates stored identity and state, then calls the atomic service-role RPC. Only provider-fetched finished grants access; no pending/partial payment can unlock Pro.
6. /account shows verified tier, paid-through date, order history, payment/refund notices and a personal founder greeting. Manual same-tier renewal is allowed within seven days of expiry; plan switching waits until expiry. No automatic charges. Cancellation is an end-of-term preference, not an instant refund. Refunded latest order revokes linked paid membership.
7. On first verified account visit the client calls POST /api/vc-communications/welcome. The server checks Charts identity and a once-only private mail ledger and sends a branded RU/EN Resend founder email ONLY when a verified sender, monitored reply-to and explicit mail-enabled switch are configured. Currently OFF.

### Server-only Render environment values to verify later (do not share keys in chats)
- VETO_CHARTS_PRODUCT_SITE=true and VITE_VETO_CHARTS_PRODUCT_SITE=true (the second is a build flag for this product).
- VETO_CHARTS_SUPABASE_URL=https://zomtqhwbkzvgbaxfzxvs.supabase.co
- VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY = existing Charts public publishable key.
- VETO_CHARTS_SUPABASE_SECRET_KEY = Charts-only backend secret key (not institutional, never VITE_). Legacy VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY is also supported in code, but production candidate gate prohibits it by name.
- VETO_CHARTS_NOWPAYMENTS_API_KEY = YOUR FUTURE NOWPAYMENTS MERCHANT API KEY.
- VETO_CHARTS_NOWPAYMENTS_IPN_SECRET = YOUR FUTURE NOWPAYMENTS IPN SECRET.
- VETO_CHARTS_PAYMENTS_ENABLED=false until signed provider test and security review; toggle true only as last rollout action.
- VETO_CHARTS_RESEARCH_ENABLED=false (Research not sold).
- VETO_CHARTS_EMAIL_SENDING_ENABLED=false until operational email tested.
- VETO_CHARTS_RESEND_API_KEY = private Resend key if welcome email is enabled.
- VETO_CHARTS_EMAIL_FROM = verified founder@vetointelligence.com or allowed address.
- VETO_CHARTS_EMAIL_REPLY_TO = truly monitored and verified inbox (separate sending-domain verification alone is not sufficient).
- VETO_CHARTS_REPLY_INBOX_VERIFIED=false until confirmed inbound test.

NOWPayments webhook URL planned: https://vetointelligence.com/api/vc-billing/nowpayments/ipn . VERIFY THIS DOMAIN AND PATH ROUTE TO CURRENT CHARTS SSR SERVICE BEFORE USING. Never point it to institutional VETO or a static-only website.

### QA and release blockers
- Full live-first branch TypeScript+SSR CI has NOT passed: GitHub Actions has startup_failure and an unrelated Vercel account build-rate-limit failure.
- Before merge: run npm run test:charts-commerce ; npm run typecheck ; npm run typecheck:charts ; npm run qa:charts-v134-candidate on a functioning runner.
- Test actual live and callback routing, merchant wallet/currency/network fees, small real test payment and refund, duplicate/partial/expired callbacks, browser refresh, owner A/B security and user-facing mobile/desktop /pricing /billing /account plus original Charts/Academy/Paper/Eye Lite.
- Confirm legal refund/cancel/risk/privacy/support terms and release through the existing Render Labs service only with central release manager and rollback.
- No production payment API key, secret, merchant wallet, DNS change, live deploy or promotional blast has been performed.
- Founding 100 ($29 first 12 months), Research $199 and auto-renew are NOT activated. Founding needs atomic reservations with expiry to avoid overselling. Individual premium feature backend gates still require module-by-module integration; entitlement registry and capability policy are prepared but not blanket-enforced over all older public APIs.
## Checkout visual refresh — Glass V2 (2026-11-13)
- Only the **existing Charts /billing** screen was reskinned in `src/components/charts/veto-charts-billing-glass.css`, imported after the existing checkout stylesheet. No Engine/Paper/Academy/Eye Lite theme variables were changed.
- Obsidian `#080a0e` foundation, cool-silver separators, lightly tinted steel glass surfaces, gentle cyan ambient glow, a restrained VETO ruby primary CTA, and mint reserved for verified payment state.
- Actual CSS uses `backdrop-filter:blur(30px)` with a solid-background fallback, responsive 850px/550px layouts, and reduced-motion support.
- 3-stage progress indicator shows plan selection → payment → confirmed access; it does not simulate a payment on the actual site. A separate stand-alone HTML visual preview was created for review only, with an explicitly unusable demo address and no API calls.
- Original payment business logic, owner-only access, idempotency and safe `PAYMENTS_ENABLED` default are unchanged. The primary Render service remains on its own branch and has **not** been redeployed for this styling update.
- Local HTML preview validated in headless Chromium at desktop and phone sizes; plan/monthly/annual, simulated stages, RU/EN toggle and script execution passed. This is not a substitute for production React browser QA.
