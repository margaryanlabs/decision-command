# VETO Private Hindsight Engine / After Trade

**Development branch only. Not deployed to production. Not financial performance evidence.**

This is a private, illustrative **ex-post** historical simulation. It deliberately
selects a profitable direction *after* each public 1m market bar has completed.
The model does not predict the future. A hindsight-selected entry is **not a
trade that really occurred**, and is not a verified paper fill. Its results are
unfit for performance advertising or investor/client claims.

## What works in the code

- Owner can specify a virtual starting USD balance from 1 to 1,000,000,000,000.
- BTC/ETH/SOL. Start / pause / resume. A maximum of three simultaneous
  private scenario runs, 30 archived/active runs per owner.
- Dedicated data entities `veto.private_hindsight_runs` and
  `veto.private_hindsight_trades`. No mutation of true paper trades, forward
  research, decision memory, external portfolios or exchange APIs.
- Scheduled Edge Function reads only **closed public Hyperliquid 1m candles**.
  Server-side SQL serializes updates and deduplicates a bar per run.
- After a completed bar, it retrospectively selects LONG or SHORT depending
  on known open/close. Uses 25% of hypothetical balance, with 1 bp per side
  modeled fee and 1 bp adverse slippage per side. Bars without positive
  ex-post net outcome are skipped. **This ensures a selection-biased,
  usually monotonically increasing hypothetical curve BY CONSTRUCTION.**
- Every row stores **entered_at / exited_at** as the *historical candle
  illustration* and **generated_at** as the *actual time the simulation
  manufactured its result*. The true creation time is never backdated.
- Separate `After Trade · Private` tab in VETO Paper Trading Arena, guarded
  by server-managed private access. No real-money controls.

## Security / private enablement

The feature is **disabled for everyone by default**. A trusted Supabase admin
must grant the target user's server-managed
`app_metadata.veto_private_hindsight_access=true` via the Supabase Admin
Auth API or equivalent account-management action. Do **not** use
`user_metadata`, which users can modify. Refresh that user's login session
after authorization. The SQL authorization function also checks
`auth.users.raw_app_meta_data` on every private RPC, regardless of stale
browser claims. Do not grant the flag to customer accounts.

Private tables have RLS enabled, no direct anonymous/authenticated table
grants, and no general-access policies. Owner-only control/dashboard RPCs
verify `auth.uid()` and the entitlement. Server-only ledger write/list RPCs
are executable by `service_role` alone.

## Deployment requirements

1. Use the **correct Supabase project serving decision-command**. Do not
   deploy to the separate VETO Chart or experimental DB. Verify project ID
   and that the existing `veto_paper_lab_verify_scheduler` RPC and its
   Vault-backed scheduler token are installed.
2. Apply
   `supabase/migrations/20261108150000_veto_private_hindsight_lab.sql`
   with the normal deployment migration workflow. Review security and
   performance advisors after applying. Do not run the SQL manually on an
   unidentified production instance.
3. Deploy `supabase/functions/veto-private-hindsight-worker/index.ts` as
   `veto-private-hindsight-worker`. The function is server-to-server,
   so its endpoint should have Supabase gateway JWT checking disabled
   **only because its handler verifies the existing secret scheduler header**
   `x-veto-paper-scheduler` via
   `veto_paper_lab_verify_scheduler`. Verify that invalid/missing header
   returns 401; backend outage returns 503. Never expose the secret.
4. Configure a 1-minute backend schedule (Supabase Cron/pg_cron +
   pg_net, or a secure external scheduler) that POSTs to
   `/functions/v1/veto-private-hindsight-worker` with
   `x-veto-paper-scheduler` containing the **same encrypted-Vault scheduler
   token** used for the existing Paper Lab worker. No browser timer controls
   the worker. Use secret values from Vault only, not hardcoded SQL or a
   web client.
5. Test start / exit browser / two scheduled minutes / reopen / balance and
   immutable generated_at receipts, pause/resume, missed candles, wrong auth
   account, invalid scheduler token, revoked entitlement, and existing paper
   ledger independence. Verify the source is reachable from the Edge region.

**Production is NOT ready solely because this branch exists.** The database
migration, Edge deployment, secret scheduling, UI deployment and real runtime
tests must all succeed. If Cron is not configured the run remains enabled
but the screen explicitly reports the last observed bar is stale.

## Constraints

- Public Hyperliquid candles are indicative research context, not executable
  order fill proof. No real exchange orders or brokerage connectivity.
- This is not an auto-trading strategy. It is a live-updated historical
  **illustration** using already-complete bars. Historical trading timestamps
  must never be used to imply prior live execution.
- 15-minute fetch window; a long scheduler outage can leave historical gaps.
- SQL RPC admits completed 1-minute bars only and rejects future/stale or
  out-of-order markers. Results only increase by construction because losing
  intervals are omitted. No guarantee of a positive trade in a quiet market.
- Postgres numeric arithmetic provides the authoritative equity value.
  Browser does not compute or submit trade results.
- New feature is isolated from the existing VETO governed paper and
  registered forward research. Don't combine their track records.
