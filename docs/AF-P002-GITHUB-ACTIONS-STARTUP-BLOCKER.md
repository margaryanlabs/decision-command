# GitHub Actions startup blocker — VETO P002 evidence, 2026-10-10

## Observed in this repository, not a hypothesis

At isolated research-operator PR #520 HEAD
`2a7ec32a1bf54b6d7ad8c0e8537cd1e42525631a`, GitHub reported
a workflow run with ID **38081731112**, and:

- workflow `name` was empty;
- `status=completed`;
- `conclusion=startup_failure`;
- fetched workflow job list was **empty (0 jobs)**;
- no job-level logs or Python test failure existed for that run.

This is a **pre-job startup failure**, not evidence that the P002
Python implementation was executed, passed, or failed. No exchange
orders, database research observations or source processing were
produced by the failed Actions run.

## What it does and does not prove

GitHub never allocated a job for that run. Therefore fixing a Python
assertion or merely rerunning a job cannot repair that particular
run: there is no job to rerun. Community reports show this signature
can arise from several different causes, including billing/payment
restrictions or account/repository Actions dispatch and workflow
registration issues. **The exact cause for Margaryan Labs remains
UNCONFIRMED.** Do not present it as a verified billing problem.

## Read-only manual triage by account owner

1. Check GitHub organization/repository Actions settings: enabled,
   allowed actions/reusable workflows and any branch protection gate.
2. Check organization/account Billing & Licensing > Actions usage,
   spending limits, card/payment authorization and any account lock.
3. Inspect run **38081731112** and at least one default-branch run.
   Record whether both show empty name, `startup_failure`, jobs=0.
4. If account billing and Actions settings are healthy, contact GitHub
   Support with repository name, run ID, UTC timestamp, and the
   zero-job signature; ask for investigation of repository Actions
   workflow registration / dispatch state.
5. Re-test the **secret-free** P002 Python test workflow. Do NOT store
   trading or broad-scope Supabase admin credentials in CI.

## What remains gated

The isolated P002 workflow cannot be truthfully called operating
while GitHub Actions has startup failures, while the PR is unmerged,
or while the scoped private database secret is missing. The
`VETO_ALPHA_RESEARCH_DATABASE_URL` gate intentionally skips DB
operations safely if absent; that skip is not a successful research
observation.

Vercel READY status checks execute the frontend build, not the private
Python/GitHub Actions runner. All independent source-test outcomes still
need a genuine Python CI runner or manually auditable local test run.


## Alternative activation: DB-native pg_cron verified (October 10, 2026)

The GitHub Actions zero-job startup issue remains unresolved for CI,
but it is no longer the sole gate for collecting scientific market
reference evidence. The EXISTING VETO Supabase PostgreSQL has a working
pg_cron 1.6.4 scheduler, GMT. Two bounded, research-only jobs were
actually registered and verified `active=true`:
`veto-alpha-p002-capture` job #3 (11 minutes after each six-hour UTC
slot) and `veto-alpha-p002-mature` job #4 (every hour at :31).

A temporary one-minute `select 1` scheduled smoke succeeded
as run #86 at 2026-10-10 20:21 UTC, and job #5 was unscheduled.
This verifies pg_cron launches jobs, NOT that the scientific jobs
have yet executed or produced new evidence. The scheduled P002
GitHub Actions workflow was reduced to manual dispatch only,
preventing duplicate cron owners if PR #520 later merges.

Fixed source and harmless read-only verification are documented at
`docs/AF-P002-ISOLATED-OPERATIONS.md`. The first new P002
scheduled source receipt and its later outcome still require
inspection via `research/alpha-factory/AF-P002-db-cron-status.sql`.
The Python unit tests remain blocked by GitHub Actions startup until
the repository issue is independently corrected.

**Security caveat:** current DB-native pg_cron executes fixed SQL as
`postgres`, not as a restricted secret-scoped DB role; review owner
and permissions as a hardening task. It cannot access exchange
credentials and the fixed scripts contain no live trading operations.
