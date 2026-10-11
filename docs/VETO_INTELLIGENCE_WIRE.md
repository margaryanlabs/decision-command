# VETO Intelligence Wire — zero paid LLM API, source-backed publication

## What this is
A **read-only, versioned editorial channel**, separate from the capital decision engine. It summarizes observed production facts and shows the independent live dataset health from existing `veto_data_health_latest` RLS-protected read models. The channel **does not generate quotes**, backfill missed ticks, create trades, train models, promote hypotheses or bypass access gates.

The site fetches `/intelligence/veto-editorial-wire.json` (committed in GitHub) and polls existing public data-health projections. No new OpenAI / OpenRouter model API key is used; the existing public Supabase publishable key and source APIs still need to work. ChatGPT can help research, review, translate and commit editorial updates via the connected GitHub tool while a chat/authorized task is running; that is **not** a persistent direct ChatGPT-to-site connection.

## Publishing protocol
1. Inspect real source receipts/read models and collect UTC `asOf`, exact query/window and quality. Record links to existing public VETO source pages only.
2. Write bilingual entries into `public/intelligence/veto-editorial-wire.json`; unique stable `id`, `status=OBSERVED_SNAPSHOT` or `REVIEWED_ANALYSIS`, source timestamp, claim and limitation.
3. Open a reviewable PR, check route generation/typecheck/build, merge to main, verify deployment and both guest/mobile views. Vercel redeployment is needed for each JSON editorial update.
4. Never call a historical entry LIVE; UI marks entries older than 24h as Historical. Current source health comes from `veto_data_health_latest` and has its own per-row freshness test. If unavailable, render `—`, not zero.
5. Keep client read-only. The editorial channel must never touch `veto_*` trading/admission tables, orders, balance, strategy promotion, paper fills or research source-receipt ledgers.

## Expanding the channel later
For zero-redeploy publishing, implement a separate RLS-protected published-editorial table with **service-only writes**, anon published SELECT and approval workflow. Avoid giving anon/authenticated INSERT or accepting arbitrary user text as published evidence. ChatGPT scheduled tasks may draft or propose changes, but no unattended auto-publication is guaranteed without a properly authorized execution path and successfully verified schedules.

## Audit baseline
At 2026-10-11 11:54:11 UTC, production VETO Supabase reported 10 rows in `veto_market_state_latest`, 62 rows in `veto_data_health_latest`, 18 candidate rows in `veto_research_candidate_projection` and 7 catalog rows in `veto_data_core_catalog`. Count of records ≠ count of healthy sources, validated strategies or trades. This report is a historical snapshot, not a claim that these numbers remain constant.
