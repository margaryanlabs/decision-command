# VETO Paper Lab · reuse the existing server, do not create a second ledger

Date: 2026-10-12. Existing repository `margaryanlabs/decision-command`.

## Verified against production DB metadata (read-only)

**Present, not hypothetical:** `veto.paper_portfolios`, `veto.paper_portfolio_positions`, `veto.paper_execution_intents`, `veto.paper_execution_fills`, `veto.paper_execution_lifecycle_events`, `veto.paper_fill_applications`, `veto.paper_portfolio_risk_state`, `veto.paper_autonomy_binding`, `veto.autonomy_paper_performance`.

**Existing browser-callable owner-scoped RPCs:**
- `public.veto_get_paper_portfolio()` returns up to one ACTIVE paper account by `auth.uid()`. Security definer, search path `public,veto`, no parameters. Execution granted to `authenticated`, denied to `anon`.
- `public.veto_upsert_paper_portfolio(p_starting_equity_usd numeric,p_name text)` creates a paper account for `auth.uid()` **BUT resets any existing ACTIVE one first**. Do not represent it as a safe idempotent create operation. Only expose creation after verifying there is no account, and never make an automatic reset action in the UI.
- `public.veto_archive_paper_portfolio()` archives ACTIVE for `auth.uid()`. Not surfaced yet.

**Production observed during inspection:** two existing portfolio records, but no `paper_execution_intents`, `paper_execution_fills` or `paper_portfolio_positions` rows. The presence of tables is **not** a working automatic paper trader.

The backing `veto.paper_*` tables have RLS enabled. Runtime roles have explicit policies. Owner access in the public RPCs uses `auth.uid()`; client never accesses private `veto` tables or ships service-role keys.

## Implemented in this phase

Existing authenticated `/bots` page shows a **server Paper account** panel, beside the **browser-tab-only** manual Paper Lab. It reads the existing owner RPC and shows cash/starting equity/realized P&L/fees and update timestamp exactly as returned. For verified empty accounts it can create an account with explicit user confirmation, then re-read.

UI guardrail: reject unexpected source classification, live permissions, proof-edge claims, invalid/multiple rows and untrusted numbers. This display does not create trade authority or server fills. Existing client `sessionStorage` manual fills remain *separate* from server holdings and realized P&L. A client re-read cannot eliminate the race between a concurrent device and the legacy reset-on-upsert RPC; replacing this RPC with an atomic create-only endpoint is a next-step requirement before public self-service onboarding at scale.

## Required future work, in dependency order

1. **Atomic server create-only RPC**: authenticated owner guard, unique ACTIVE-account invariant, idempotency request key, bounded account count; never reset automatically. Verify security and RLS with least privileges.
2. **Owner-scoped read-only paper execution history**: join `paper_execution_intents` → `paper_execution_fills` → `paper_fill_applications`, restricted by owner and portfolio ID, stable ordering, zero-live-authority validation. Read-only endpoint; no frontend write privileges.
3. **Server-authoritative paper execution method**: fresh original market source timestamp, consistent symbol/contract/venue, commission/slippage methodology and deterministic order sizing, model-versioned decisions, idempotency & concurrency locks, per-owner limits, verified fills & reconcile.
4. **Automated strategy and lab UI** only after a server paper filling path exists. Hypotheses/Alpha Factory and live orders remain separate. Paper track-record needs prospective, immutable and independently source-verified evidence before any statistical claims.
5. **QA**: auth/anon/cross-account isolation, stale market fail-closed, rollback on multi-step error, repeat idempotency, high-concurrency duplicate attempts, mobile/desktop, RU/EN and disconnected source.

**Non-goals:** creating another redundant Paper schema, granting backend read/write on raw private tables, merging browser fills into VETO outcomes, enabling exchange live transport or claiming strategy profitability.
