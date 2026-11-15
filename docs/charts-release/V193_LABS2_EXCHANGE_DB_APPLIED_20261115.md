# Exchange schema installation receipt — LABS2 Charts

**Observed: 2026-11-15 (Asia/Tbilisi)**
**Supabase project**: `zomtqhwbkzvgbaxfzxvs` (isolated VETO Charts, LABS2 linked account)
**Migration**: `veto_charts_v193_exchange_vault_and_spot_ledger`
**Source**: `docs/charts-release/sql-proposals/V192_REAL_SPOT_VAULT_AND_LEDGER_REVIEW_ONLY.sql`
**Result**: Supabase connector returned `{"success":true}`.

The SQL proposal has now been **applied to LABS2 only** by an explicit, project-pinned migration call. This is not the institutional Intelligence Supabase. Do not add this migration to the monorepo's global institutional migration stream.

## Independent post-installation checks

- Tables `public.vc_live_exchange_accounts`, `public.vc_live_order_intents`, `public.vc_live_request_limits` all exist.
- All three have `relrowsecurity=true`.
- `anon` SELECT = false; `authenticated` SELECT = false; `service_role` SELECT = true for each.
- `anon` EXECUTE on `public.vc_live_rate_limit(uuid,text)` = false.
- `authenticated` EXECUTE on `public.vc_live_reserve_spot_order(...)` = false.
- Row counts at verification: accounts=0, orders=0, rate limit rows=0.
- Fail-closed smoke: reserve with non-existent account returned `ACCOUNT_MISSING`; no order was placed.
- Security advisors after installation: 21 RLS-enabled/no-policy **INFO** (increased from baseline 18 because newly created service-only tables intentionally have no public RLS policies); 3 anonymous SECURITY DEFINER warnings, 10 authenticated SECURITY DEFINER warnings, and 1 leaked-password-protection warning — unchanged warning categories from baseline.
  The 3/10 warnings are existing unrelated Charts Paper/Community functions; must be reviewed before public financial launch.

## Still NOT configured or verified

- Charts Nitro SSR service environment variables and encryption master key are not set here.
- No credential key has been stored. No connection from actual Binance, Bybit or OKX testnet credentials.
- No source/build tests or browser visual QA have passed; GitHub Actions / Vercel builds are blocked by account infrastructure.
- No account A/B isolation acceptance with two actual user sessions.
- No order sent, no fill reconciled, no private streaming of positions, no continuous trade scheduler.
- `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` remains source-hardlocked; /api/charts-live rejects every browser live-money intent.
- No Render deployment or main-domain changes were made.

This receipt verifies database readiness only, not that exchange connectors or real-money execution work end-to-end.
