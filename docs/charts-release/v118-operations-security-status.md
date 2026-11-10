# VETO Charts V118 — public Paper checkpoint operations and security

Date: 2026-11-10 UTC. Scope: Supabase project `zomtqhwbkzvgbaxfzxvs`, repository `margaryanlabs/decision-command`.

## Delivered and observed

- Deployed Edge Function `veto-chart-paper-checkpoint` (ACTIVE, v1, `verify_jwt=false`) at
  `https://zomtqhwbkzvgbaxfzxvs.supabase.co/functions/v1/veto-chart-paper-checkpoint`.
- The unauthenticated endpoint intentionally returns **only** public Paper run IDs, strategy labels, chain-head SHA-256 values, evaluator tags and SQL execution-policy hashes. It does not accept queries for a private run; an unknown run returned HTTP 404.
- Historical anchor retrieval with `?run_id=<public-id>&seq=<positive-int>` was verified against the initial V117 GitHub hash (`MOMENTUM`, sequence 3).
- The `main` branch contains a fail-closed Python snapshot archiver, standard-library unit tests, and GitHub Actions workflow `.github/workflows/veto-paper-checkpoints-v118.yml`. Schedule: 01:17, 07:17, 13:17, 19:17 **UTC**. The workflow has *not* executed successfully.
- Two snapshots exist on GitHub in `docs/charts-release/v118-checkpoints/`:
  - `20261110T145517Z.json` — V117 seed, three public runs at sequence 3;
  - `20261110T163350061Z.json` — read-only Supabase-connected check, three public runs at sequences 107 (MOMENTUM), 103 (BASELINE_DCA), 105 (VETO_GUARDED). The three V117 initial anchors were still present.
- V117 server-side Paper chain continues collecting new records. No customer Paper history, wallet private keys, API secrets, or service-role credentials are written into GitHub snapshots.

## BLOCKER: GitHub Actions is not running

Actual observed GitHub run `42855123496`, commit `d791b770`: `conclusion=startup_failure`, synthetic workflow path `BuildFailed`, empty workflow name and **0 jobs**. At least 100 recent repository pushes showed the same conclusion, including commits predating the V118 workflow. This is a *runner/control-plane or account/repository* failure before tests or script execution, not evidence that the Python program or new workflow passed or failed.

Owner should inspect GitHub **Settings → Billing and licensing / Payment information** and this repository's **Settings → Actions → General** (allowed Actions, workflow permissions), then contact GitHub Support with the run ID and `BuildFailed` signature if needed. Billing is one possible cause but **not confirmed**.

**Acceptance:** a real workflow run shows at least one job, the V118 unit tests pass, a new checkpoint is committed, and a subsequent execution verifies that checkpoint's historical event hashes. Until then, **do not claim periodic external backup is active**. The code is deployed and a manual external checkpoint exists.

## Supabase advisor findings reviewed

- `anon_security_definer_function_executable`: 2 RPCs (`veto_chart_paper_observer()`, `veto_chart_paper_public_runs()`) intentionally serve public observer results. They use a `public_observer` predicate. Continue auditing returned fields and indirect calls; do not blindly revoke without replacing the public demo API.
- `authenticated_security_definer_function_executable`: 7 RPCs including Paper control, dashboard, evidence, surveillance and audit. Some require definer reads because Paper tables are RLS-restricted. They must enforce ownership and parameter validation; a full independent authorization audit is still outstanding.
- `rls_enabled_no_policy`: private/server-only tables intentionally have RLS without direct-user policies, and no direct `anon` or `authenticated` table grants were found for the Paper tables inspected.
- `auth_leaked_password_protection` was flagged as disabled. Assess against the actual production authentication configuration. Email OTP alone does not make password leak protection a substitute for session security.
- V118 public Edge Function internally uses a service-role key only on Supabase. It permits GET, caps result size at 20 public runs and verifies that an anchor query belongs to that list. Public access still poses quota/abuse risk and needs rate-limiting or an authenticated automation endpoint for higher-scale use.

## Unresolved production requirements

1. **Automated external archival blocked** by GitHub Actions execution failure.
2. GitHub history and its admin rights are outside Supabase but still **not WORM/object-lock storage**. For independent immutability, provision an object-locked store with externally controlled retention and verify anchors there.
3. Forward-Paper ROI, exchange execution, funding, environment configuration and alert calibration require further validation. **Real Trading remains disabled.**
4. Authorization testing across two genuine user accounts and a comprehensive penetration/security audit remain outstanding.
