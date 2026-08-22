# VETO product analytics collector

This collector is prepared but must not be enabled against production until the database migration has been applied successfully.

## Architecture

Browser event layer (`src/lib/product-analytics.ts`) → Supabase Edge Function (`product-events`) → `private.product_events` → `private.product_funnel_daily`.

The browser never receives a secret/service-role key and never writes directly to the analytics table.

## Rollout order

1. Apply `db/migrations/20260822_v90_product_analytics.sql` to the intended Supabase project.
2. Verify `private.product_events` and `private.product_funnel_daily` exist.
3. Run Supabase security and performance advisors and resolve any relevant findings.
4. Deploy `supabase/functions/product-events/index.ts` as the `product-events` Edge Function. The endpoint is intentionally public because the marketing funnel begins before authentication; validation occurs inside the function and the function alone holds elevated database credentials.
5. Smoke test one event and confirm one row is inserted.
6. Set the frontend environment variable:

   `VITE_PRODUCT_ANALYTICS_ENDPOINT=https://<project-ref>.supabase.co/functions/v1/product-events`

7. Deploy the web app and verify `/growth` transitions from local-only diagnostics to collector-configured mode.

## Security properties

- Storage lives in the `private` schema.
- `anon` and `authenticated` have no direct privileges on the table or view.
- RLS is enabled as defense in depth.
- Edge Function uses server-only Supabase secret credentials; legacy `SUPABASE_SERVICE_ROLE_KEY` is fallback only.
- Raw IP addresses are not stored.
- Event names are allow-listed and field lengths are bounded.
- Client timestamps outside ±7 days are rejected.
- No analytics event is allowed to mutate trading, execution, decision, or market-data state.

## Aggregate dashboard

The current `/growth` dashboard is intentionally honest: local event history is available immediately. Aggregate customer analytics should be loaded server-side from the private daily read model or from a restricted admin endpoint. Do not expose the private table directly through the browser Data API.
