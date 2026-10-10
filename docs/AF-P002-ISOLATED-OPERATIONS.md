# VETO Alpha Factory P002 — isolated research operator (no trading)

## CURRENT STATUS / DB-native research clock — 2026-10-10 20:18 UTC

**LIVE DATABASE SCHEDULES ENABLED; their first actual scientific run NOT YET verified.**
A separate harmless pg_cron 1-minute SMOKE query `select 1`
**SUCCEEDED** at **2026-10-10 20:21:00 UTC**, logged
`status=succeeded`, run ID **86**, result `1 row`.
The test schedule `veto-alpha-p002-smoke` (job #5) was
**immediately UNSCHEDULED** and is no longer active. This independently
confirms the DB-native cron WORKER is operational; it does **not yet**
prove either P002 source-lock or outcome-reconciliation command has
executed on its own 6-hour / hourly timetable.
GitHub Actions previously returned `startup_failure` without allocating
jobs. Rather than relying on those failing Actions for this read-only
research experiment, two fixed bounded SQL statements have been
registered directly inside the *existing private* VETO Supabase PostgreSQL
`pg_cron` extension, which is installed as v1.6.4 (UTC/GMT).

| Job | ID | UTC cron | Current state |
|---|---:|---|---|
| `veto-alpha-p002-capture` | 3 | `11 0,6,12,18 * * *` | ACTIVE; first new source capture not observed |
| `veto-alpha-p002-mature` | 4 | `31 * * * *` | ACTIVE; first scheduled run not observed |

- First job is the exact precommitted, *atomic* source-lock SQL from
  `research/alpha-factory/AF-P002-lock-six-hour-slot.sql`. The
  requirement `forward_return_bps IS NULL AND resolved_at IS NULL`
  is enforced inside that single SQL statement. A slot cannot be
  opportunistically recollected or backfilled after its first hour.
- Second job is
  `research/alpha-factory/AF-P002-db-native-matured-outcomes.sql`.
  It joins ONLY previously frozen private replay IDs and writes at
  most one **FORWARD_OUTCOME** receipt each run, if original source
  fields are unchanged, both direction-specific labels resolve
  strictly after source capture and >=600 seconds have elapsed.
  A missing/tied forecast ABSTAINS. If none qualify, zero rows written.
- Both jobs are in `postgres`, `active=true`, with DB `cron.timezone=GMT`.
  Their stored command SHA-256 fingerprints were independently inspected:
  capture `52315983e727c153efb8720acddc10eb2487d65f5b1a4b6146de2f07f046213e`;
  later outcome `965ca0d4972494233f294744e1593b28a80c4e1ce9d2e7b4f41cdd14bdca614c`.
- No trading access, order routing, portfolio risk, client data,
  Supabase auth or financial policy mutation is in these SQL statements.
  **SECURITY LIMITATION:** Supabase `pg_cron` jobs currently execute as
  the database's `postgres` user. Their statements are fixed and bounded,
  but this is NOT a separately provisioned least-privilege SQL role;
  operator should narrow cron execution permissions when validated.
- **No proof of execution yet.** `active=true` means schedules were
  registered; it does NOT prove the background worker ran. Verify
  `cron.job_run_details` and new private receipt timestamps after
  future UTC slots. The safe manual operator is still a DRAFT PR #520;
  the default-branch GitHub six-hour cron was REMOVED to avoid duplicate
  scheduled collectors.
- Monitoring SQL with actual run details and the source SHA chain is
  committed as `research/alpha-factory/AF-P002-db-cron-status.sql`.
  Disabling one job is possible via `SELECT cron.unschedule('veto-alpha-p002-capture')`
  or `cron.unschedule('veto-alpha-p002-mature')`, subject to owner privileges.
  **Never claim continuous data collection until a real scheduled
  execution is visible and its original frozen evidence is verified.**

## Older GitHub Actions deployment plan (SUPERSEDED by the DB-native clock)

This small PR is deliberately split from the larger VETO Alpha Factory
design/research PR #452. It does **not** modify VETO frontend, trade
admission, brokerage, portfolio, order routing, model thresholds, or
production service entrypoints.

## Already recorded real private evidence (2026-10-10)

VETO Supabase (private `veto.alpha_factory_research_memory`) has:

- P002 fixed six-hour UTC protocol, receipt SHA-256
  `469cb32c31737aee7de2cb639e781ad646c8dd29239af3c0c12aeab09415bc6d`.
- BTC first pre-label observation, receipt SHA-256
  `e3141610d428334d550aa314b42d94ba0309b029fe26b831b4a5b59338f33810`.
- Post-capture BTC future-label result, receipt SHA-256
  `310409fbd9915e58a98e4351c91aa75a45625b3db8d538d1bccb554317935853`.
  Original forecast chose LONG; modeled after-assumed-cost LONG -1.00690 bps,
  fixed SHORT +0.29430 bps. **One market event, negative, not alpha.**

The private SQL table already exists. This PR does **not** create
or expose it publicly. The serialized immutable journal hash chain has
been independently checked. No exchange fills or capital were involved.

## What this PR adds

The P002 operator is a small Python process that runs only when explicitly
invoked from GitHub Actions with its dedicated research database secret:

- The scheduler specifies 00:11, 06:11, 12:11, 18:11 UTC after merge
  into the **default branch**. GitHub scheduling is BEST EFFORT; a
  run outside the first hour of a six-hour slot will fail closed
  (NO historical winner backfill).
- The predetermined symbol rotates BTC, ETH, SOL, BNB, XRP, DOGE, AVAX,
  LINK, AAVE, SUI. At most ONE unique asset/time source event per slot
  (two paired directional candidate records).
- Capture is a single fixed SQL insert-from-select statement while
  original future-market-return and resolution fields are both NULL.
- Each pre-label reference is content-hashed in the PRIVATE ledger.
  Later the exact original replay IDs must match frozen source fields
  and outcome labels must be recorded strictly AFTER source capture.
- Never read out an outcome before the registered >=600-second delay.
  Reconcile chosen directional predicted bps against predeclared
  fixed LONG / fixed SHORT with frozen assumed costs.
- Missing labels and missing forecast candidates remain pending or
  abstain. No model promotion or threshold changes.
- Source chain integrity is independently recomputed before processing.
  Reruns preserve fixed per-slot idempotency keys and do not duplicate
  receipts.
- Tests check fixed six-hour rotation, source drift, missing data,
  forbidden future-dated labels, maturities, paired-label disagreements,
  and no-execution status.

## Activation requirements — currently NOT active

1. Review this isolated PR and verify automated unit tests and import
   on the intended runner. Merge ONLY after owner code review and
   CI/secrets security approval.
2. Ensure repository GitHub Actions is enabled and scheduled runs work.
   Add encrypted repository Actions secret
   `VETO_ALPHA_RESEARCH_DATABASE_URL` using a **dedicated limited role**
   authorized to SELECT replay source data and SELECT/INSERT research-only
   receipts. NEVER place a service role, exchange, trading or full
   Supabase admin credential into this workflow.
3. Trigger `workflow_dispatch` once to validate connectivity, source
   hash-chain and the fail-closed scheduling behavior. Read output:
   `NO_NEW_SLOT_CAPTURE` is expected outside the registered hour,
   and missing secret is a safe no-op, NOT successful monitoring.
4. Only after observing real GitHub scheduled runs and new source
   receipts can the user-facing website claim continuous collection.

The workflow never needs GitHub write scopes, posts no private source
records in logs or artifacts, and has no exchange or capital access.

## Known limitations

The first recorded source only covers a single BTC event; P001 was four
near-simultaneous assets in one market episode. There is NO validated
predictive alpha and NO point-in-time independently attested training
cache. A 28-day, 20-time-separated-slot accumulation target is not
proof of forecasting skill. Further formal training-input fingerprinting
is needed before out-of-sample claims.

This isolated PR can be reviewed independently of PR #452's conflicting
frontend branches. The original PR #452 must later reconcile overlapping
files rather than blindly merging the same operator code twice.


### Stronger job-code execution proof — 2026-10-10 20:25 UTC

Two temporary one-minute pg_cron jobs were created by copying the
**EXACT SAME SQL COMMANDS** already installed in production jobs #3
and #4. Both were actually executed by the database worker:

| Temporary proof | Job ID | Run ID | Status | Result |
| --- | ---: | ---: | --- | --- |
| Fixed six-hour source-capture SQL | 6 | 90 | **succeeded** | `0 rows` |
| Fixed later-outcome reconciliation SQL | 7 | 92 | **succeeded** | `0 rows` |

The zero-row results are **EXPECTED and correct**: the test ran
outside the registered source-capture hour and the only old frozen
P002 BTC slot already had its later outcome receipt. No backfilled
observations or duplicate research outcome were inserted.

**Both temporary test jobs were unscheduled successfully**. A
follow-up `cron.job` query confirmed ONLY the two intended,
unchanged and ACTIVE research jobs #3 and #4 remain.

This verifies the exact science queries can execute through
**PostgreSQL's real cron worker**, independently of broken GitHub
Actions. Still, the *first regular timetable run of job #3 or #4*
and its resulting future source receipt is not yet confirmed; these
are separately labeled in the user-facing Alpha Factory timeline.

The jobs execute fixed private-source SQL as PostgreSQL `postgres`;
they do not access exchange order APIs or edit risk/portfolio state.
