# VETO / Decision Command — Vercel production topology

## Public application

Vercel is the canonical frontend/SSR deployment target. Lovable is no longer required for production.

Required Vercel environment variables:

- `VITE_SUPABASE_URL=https://xvtmgzzaomolnvkcgosk.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<Supabase publishable key>`

Do not expose service-role keys, database credentials, exchange API secrets, or Railway secrets to `VITE_*` variables.

## Supabase

Supabase remains the canonical Auth + user workspace + Decision Memory + market intelligence database. RLS stays enabled for user-scoped data.

After the final Vercel production URL is known, update Supabase Auth:

- Site URL = the canonical Vercel production origin
- Redirect URLs = `${origin}/auth` and `${origin}/**` as required by the auth flows
- Replace localhost production redirects
- Configure production SMTP before public signup

## Railway

The realtime VETO intelligence worker remains on Railway. It is intentionally not moved to Vercel Functions because it maintains continuous websocket ingestion and lease/heartbeat loops.

Production service: `veto-intelligence-worker-live`

Deployment gate: `/readyz`

## Release path

1. Merge only after VETO Build and VETO Intelligence CI pass.
2. Vercel deploys `main`.
3. Verify `/`, `/auth`, `/profile`, `/playbooks`, `/markets`, `/risk`, `/terminal`, and `/memory`.
4. Verify Supabase signup, confirmation, recovery, RLS hydration, and Decision Memory sync.
5. Verify Railway `veto-live` heartbeat and feed freshness.
6. Promote the validated deployment to production.
