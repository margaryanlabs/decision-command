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
