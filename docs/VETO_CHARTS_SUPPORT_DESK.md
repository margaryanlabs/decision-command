# VETO Assist and the Charts support desk

The existing Charts storefront serves the help library at `/support`, the FAQ at `/faq` and the product guide at `/onboarding`. Search ranks the curated bilingual articles locally. The library and email link work independently of the ticket schema and any model provider.

## QA and operator onboarding

1. Apply `supabase/charts-migrations/20261120181000_vc_support_desk.sql` to an isolated Charts QA database with the Charts Auth roles. Verify the authenticated and anonymous cases in the SQL suite below.
2. Enrol named Charts Auth user IDs in `public.vc_support_operators` through an approved administrator session. An authenticated user can read only their own enrollment. Revoke an operator by removing that row.
3. Operators use `/support?view=queue` to review and answer requests. Customers use `/support?view=requests`. Queue access, message roles and thread membership are checked by the database. The app does not send notification emails from a ticket; answers are read in the thread. The existing email fallback opens the user's mail client.
4. Before rollout, accept two browser sessions against the intended QA project, approve named operators and a ticket retention procedure, and confirm inbox ownership and response coverage. Apply the migration to production only as part of an approved release. If the schema is unavailable, users see the email fallback.

## Technical verification

- Search, content and safe post-login paths: `node --experimental-strip-types --test tests/veto-charts-support-content.test.mjs`.
- Database lifecycle and RLS: run `node --test tests/veto-charts-support-postgres.mjs` with PGlite available. A disposable installation can be passed via `VETO_SUPPORT_PGLITE_MODULE` as the absolute path to the PGlite ES module. No external credentials are required.
- Threads store the minimum customer account reference, topic, subject, state and messages. Operator identity is kept for audit and excluded from the client read grant. Creation and replies are transactional, idempotent and rate-limited.

## Synapse evaluation

The current Synapse endpoint is an operator-scoped research gateway. Support uses an independent article index and ticket tables, so customers have a useful path even when the model or research service is unavailable. If generative answers are approved later, reuse the evidence-link and timeout patterns with a public, approved article corpus. The support path has no research operator key, private market pipeline or order capability.
