# VETO Charts V73 — Production launch checklist

## Real infrastructure status
- Independent Supabase Free project: veto-charts (zomtqhwbkzvgbaxfzxvs), Frankfurt.
- Institutional Decision Command Supabase is unchanged.
- New email RLS tables: public.vc_profiles, vc_watchlist, vc_entitlements.
- New Telegram backend-only tables: public.vc_tg_accounts, vc_tg_sessions, vc_tg_watchlist.
- All VETO user tables have RLS and anon access is denied; email users can only update their own data, not Pro privileges.
- Supabase Edge Function veto-charts-telegram v2 is deployed, but requires secret configuration.
- Source branch: feature/veto-charts-v73-production-auth-telegram-20261108. Public site not yet deployed.

## Email registration: required before external users
New Supabase Free default SMTP is NOT production-capable. It accepts only organization team member email addresses (~2 emails/hour). New Free projects require custom SMTP for branded templates.
Verified Resend sending domain exists in the connected account: promptence.tech. The owner can use that existing domain after approving the sender identity.
1. Create a send-only Resend key in the Resend dashboard, restricted to the verified domain.
2. In the NEW Supabase project → Authentication → SMTP: configure Resend SMTP using a secret API key, approved From email and sender name VETO Charts. Do not put the key in GitHub or this chat.
3. Under Authentication → Email Templates → Magic Link / OTP, use docs/charts-v73/emails/confirm-otp.html with subject VETO Charts — код подтверждения. Keep the literal variable {{ .Token }}.
4. Test signup and login to an external address, OTP expiration, invalid code, 429 rate limiting and delivery.
5. The email UI is passwordless with a six-digit code; it does not rely on a reset-password flow.

## Telegram Mini App: required before the bot can log in
1. Make a dedicated Telegram bot in @BotFather (or explicitly choose an owned bot).
2. New Supabase project → Edge Function secrets: set TELEGRAM_BOT_TOKEN and VETO_CHARTS_ALLOWED_ORIGIN to the exact HTTPS origin once the site is deployed. Secrets must never use VITE prefixes.
3. In BotFather set Mini App Menu Button URL to the deployed site's /account path.
4. The server validates signed initData using HMAC-SHA256, auth_date max age 300s and a verified user id. It issues a random 1-hour session token; only SHA-256 token hashes are stored. This is separate from email Supabase Auth.
5. Verify Android/iPhone Telegram Mini App: valid sign-in, wrong bot token rejected, signature tamper rejected, expired initData rejected, origin blocked, expired session rejected.
6. No Telegram Stars billing or automatic Pro plan grants are implemented yet.

## Static deployment
- render.yaml defines the independent V73 static web service. Owner must select the intended Render workspace and grant that service access to the private GitHub repository.
- Build: npm ci && npm run typecheck:charts && npm run test:charts-account-v73 && npm run build:charts-review.
- Publish: dist/charts-review. SPA route rewrite to index.html. Routes: / (charts), /account (consumer login).
- Only public Supabase URL + publishable key appear in VITE environment values; neither service_role nor bot token belongs in browser code.
- Once actually deployed, update Supabase allowed HTTPS origin; verify public UI, native mobile touch, recovery and all chart regressions.

## Non-negotiable release gates
- npm run test:charts-account-v73
- npm run typecheck:charts
- npm run build:charts-review
- npm run test:charts-account-browser-v73
- npm run qa:charts:production
- npm run qa:charts:review-browser
- Real email delivery; real signed Telegram auth; successful build and real HTTPS public URL.
- Final legal operating entity, data subject deletion/export, SMTP domain ownership, payment reconciliation and market-data commercial rights must be resolved before taking payments.

Current truth: Supabase tables and protected Telegram function deployed; code written; public host, SMTP and bot secrets are pending. Production certified: NO.