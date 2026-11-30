# AI-004 runtime and verification receipt — 2026-11-28

Read-only Render LABS inspection (workspace tea-dbo5kojm8hqs73fkdqv0):
- Existing Genesis worker srv-dbvnhvff3r2c73cqhco0, plan 1c-2g, last deploy dep-dbvntguk1f9s73fcanhg, status live, commit 282dc720d56cc9d0ac3c6d36c77a2839bc65f969, finished 2026-11-19 22:57:47 UTC.
- Existing private API srv-dbvnh0nf3r2c73cqehr0, plan 0.5c-512mb, last deploy dep-dbvntgflk1mc739v77ig, same commit, status live. No recent API log entries returned; authenticated endpoint not exercised.
- Twelve consecutive Genesis heartbeat lines from 07:13:00 to 07:24:06 UTC on Nov 28. This verifies worker liveness only. Log queries for research_result, research_attempt_deferred and research_input_rejected from Nov 21 to Nov 28 returned no matching entries. No current training job/checkpoint/model quality proof.
- New activation code is NOT deployed to these services. No configuration or database changes, resource creation or spend authorization.
- PR #964 prior head ab233cf5eebf875d06bc7fde18544baa9a1a0b91: Actions runs 46120807363 and 46120804006 reported startup_failure, not passing QA. Vercel comment check irrelevant.
- Direct source access from the local execution environment failed DNS resolution; web access to the three Binance.US URLs unavailable. This does not establish source availability in Render Frankfurt.

New verification tools:
- Manual-only GitHub Actions QA workflow (not dispatched; no automatic charge).
- Regression for two synthetic observations using the existing FilesystemObjects implementation (actual local file round trip when run, not live market data).
- Live isolated smoke: with source rights approved, set VETO_MARKET_BRIEF_SOURCE_APPROVED=true and PYTHONPATH=services/veto_research; run python -m veto_research.market_brief_smoke --directory /private/qa.
- Repeat after a later closed hourly bar with --previous /private/qa/receipt-....json, using the same directory. Same-observation comparison fails closed. No production storage or DB writes. Smoke prints actual source, hashes, bar count, timestamps and total measured duration. This command is implemented, not yet executed.
- No fabricated benchmark, live analysis, learning or cost figures. Cost for existing Render plans remains unverified.
