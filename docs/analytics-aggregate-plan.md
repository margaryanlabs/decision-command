# VETO aggregate funnel rollout

The browser instrumentation and local Growth diagnostics are already production-safe. The remaining rollout is intentionally staged behind the Supabase database connection.

## Collector contract

`POST /functions/v1/product-events`
- accepts the allow-listed product event envelope used by `src/lib/product-analytics.ts`;
- may be called by anonymous public pages;
- never accepts arbitrary table/column names;
- validates event name, timestamp skew, path/session lengths and properties shape;
- stores through a server-only Supabase secret key into `private.product_events`.

`GET /functions/v1/product-events?days=30`
- must require a valid authenticated VETO user bearer token;
- returns only aggregate daily funnel rows, never raw events or user identifiers;
- caps the lookback window;
- reads `private.product_funnel_daily` server-side.

## Production activation

1. Verify PostgreSQL connectivity.
2. Apply `db/migrations/20260822_v90_product_analytics.sql`.
3. Run Supabase security and performance advisors.
4. Deploy the `product-events` Edge Function with JWT verification disabled at the gateway because anonymous POST ingestion is required; the function itself must explicitly authenticate GET requests.
5. Smoke-test one anonymous POST and one authenticated GET.
6. Set `VITE_PRODUCT_ANALYTICS_ENDPOINT` to the Edge Function URL.
7. Confirm `/growth` switches from Local Diagnostic to Aggregate mode only after a successful aggregate response.

Do not expose the private schema to browser roles and do not return raw product event rows to the client.