# VETO PRO — production go-live (owner runbook)

Status: **payment acceptance disabled** until explicitly activated. Public and free VETO remain usable.

## Verified public entry point

- Public: `https://veto-decision-command.vercel.app`
- Pricing: `/pricing`
- Registration: `/auth`
- PRO: `/checkout`
- Readiness: `GET /api/payments/now/create` returns `{"ok":true,"ready":false}` until launch preflight is truly satisfied.
- Protected order progress: `GET /api/payments/now/status?orderId=...` requires a verified user's Bearer token, returns **only their own** stored order status/entitlement. Never use it for payment authorization.

## Merchant setup required (production env, never commit credentials)

Create these **server-owned** Vercel Production environment variables in the `margaryanlabs/veto-decision-command` project:

| Key | Required meaning |
| --- | --- |
| `VITE_PUBLIC_APP_URL` | Exact **https://veto-decision-command.vercel.app** or later verified canonical custom domain. No path/query. Currently defined in Vercel. |
| `NOWPAYMENTS_API_KEY` | Merchant API key, from user's own NOWPayments account. |
| `NOWPAYMENTS_IPN_SECRET` | Dedicated merchant IPN HMAC SHA512 secret, **never** sent to the browser. |
| `SUPABASE_URL` | Canonical production Supabase API origin, matching VETO's production auth database. |
| `SUPABASE_SECRET_KEY` | Dedicated **server-only** secret/service key permitted to manage `veto_payment_orders` and `veto_entitlements`. Legacy `SUPABASE_SERVICE_ROLE_KEY` supported, but never put either in `VITE_*`. |
| `VETO_PAYMENTS_ENABLED` | Remain **unset/false** until the entire test transaction and IPN run are verified, then explicitly set `true`. |

Service keys and NOWPayments IPN secret must never be pasted into a ChatGPT conversation, browser front end, GitHub issue, code or log.

## Database verification

Confirm application of migrations:
- `db/migrations/20260901_v193_live_growth_commerce.sql` creates server-only payment ledger and entitlement schema with RLS.
- `db/migrations/20261011_veto_entitlements_self_read.sql` lets authenticated users read **only their own** entitlements.

The service-role key must have correct access to both tables. No public INSERT/UPDATE grants. Payment admission now queries both ledgers before creating an external NOWPayments invoice. **Never enable** `VETO_PAYMENTS_ENABLED` if database validation is unavailable.

## Preflight and activation

1. Verify public registration, email confirmation redirect `/auth?intent=confirm`, sign-in, password recovery and My VETO onboarding from an external browser.
2. Verify `GET /api/payments/now/create` remains `ready:false` before the owner deliberately enables the launch flag.
3. Test merchant API + signed IPN in an authorized test environment; check order belongs to the signed-in subject, original order/payment ID match, amount/currency match, and DB update persists.
4. Test IPN retries, duplicates, failed payments, refunded/expired status, order ownership mismatches and provider offline errors. **A duplicate finished event cannot reset subscription expiry.**
5. Confirm a real or fully controlled approved test payment shows `proVerified:true` via the signed-in customer's status endpoint, entitlement row exists, and gated PRO features unlock.
6. Verify already-PRO accounts cannot create another invoice and outages show no unsafe payment address.
7. Only then set `VETO_PAYMENTS_ENABLED=true` in Vercel Production and redeploy. Verify `ready:true` anonymously but **do not create a real charge just to smoke-test**.
8. If anything fails: flip `VETO_PAYMENTS_ENABLED=false`, redeploy, keep public/free product online, investigate without modifying paid records ad hoc.

## Important boundaries

- Pricing is currently `PUBLIC $0`, `MY VETO PRO $99 / 30 days`, `DESK custom`. These are not returns or trading signals.
- One paid order means exactly one *original* 30-day entitlement; webhook retries do not add new time.
- Publishing checkout source code is **not** confirmation that merchant acquisition, provider approval, tax/KYC, data rights, live crypto payments or receipt/refund workflow is ready.
- Recorded `finished` event is verified directly against provider before order status can change.
- Current security dependency audit reports **2 high and 1 critical** inherited findings. Triage separately before major traffic.
- GitHub Actions startup failures should be fixed separately; Vercel green prebuild is not a substitute for every production runtime check.
