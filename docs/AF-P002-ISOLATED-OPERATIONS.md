# VETO Alpha Factory P002 — isolated research operator (no trading)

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
