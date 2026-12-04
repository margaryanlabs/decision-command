# VETO AI P2 — source and native QA receipt · 2026-11-23

## Change isolation
- Draft stacked PR #933: https://github.com/margaryanlabs/decision-command/pull/933
- Parent Draft PR #923: https://github.com/margaryanlabs/decision-command/pull/923
- P2 branch: `feat/veto-ai-sec-point-in-time-benchmark-p2-20261123`
- Latest **tested code** SHA: `482bf07cfcb86c7d9ff99990b7437b465b8fe3a0`
- P2 scoped paths: `sec_pit_benchmark.py`, `test_sec_pit_benchmark.py`,
  `P2_SEC_PIT_BENCHMARK_20261123.md` and isolated SEC P2 GitHub workflow.
- No production deploy, no domain/Supabase/payment changes, no model-weight
  update, no HELIX or live trading change.

## Native Python QA — verified on Render LABS

QA service: `veto-ai-sec-pit-python-qa-20261123`
Dashboard: https://dashboard.render.com/web/srv-dc1sq5d6e07s73e9srlg

- Deploy `dep-dc1sq656e07s73e9st8g`, source
  `9ba060cef0a90260d8cffd62384f6091ab816db7`: native Python compile
  and 54/54 tests PASS. The 18 P2 tests exercised official Apple 2018 public
  data excerpt, future cutoff, corrections, citations, HTTP mocks and numeric
  arithmetic. This was an **earlier revision** without the later pinned-gold
  CLI contract.
- Deploy `dep-dc1ss47f3r2c73dm1k2g`, source
  `482bf07cfcb86c7d9ff99990b7437b465b8fe3a0`: Python compile and
  **57/57 tests PASS** across 5 suites:
  - SEC as-of / evidence / CLI: **21** PASS.
  - Registered Model Lab: **13** PASS.
  - Financial grounding: **13** PASS.
  - Paired comparison: **9** PASS.
  - Private model-lab API auth: **1** PASS.

The test of the CLI asserts gold and raw files are mode 0600,
model-visible challenges omit private gold values, file overwriting is
rejected, independent pinned SHA-256 matches and mismatches block scoring.

These are **native tests** in a separate QA service. The service's status
`live` only describes the QA documentation server and does not imply VETO
production deployment or a genuine finance-AI model responding to SEC facts.

## Official source evidence
- SEC official API reference:
  https://www.sec.gov/search-filings/edgar-application-programming-interfaces
- SEC fair-access/User-Agent guidance:
  https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data
- Official company concept example:
  https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/us-gaap/Revenues.json
- The small tested public excerpt includes Apple Inc. FY 2017 revenues
  229,234,000,000 USD and FY 2018 revenues 265,595,000,000 USD from filing
  `0000320193-18-000145`, dated 2018-11-05. 2018 growth is about 15.86%.
  **These are source-backed arithmetic facts, not VETO model accuracy scores.**

## Important remaining blockers
1. **No live SEC HTTP acquisition** was performed by this code's QA build.
   The HTTP layer is MockTransport and the official values are a reduced
   public excerpt. Real contact-bearing SEC requests must respect fair access.
2. No actual independently pinned historical SEC raw API archive or exact
   historical dissemination timestamp. Availability uses an explicit
   conservative +2-day-from-filing rule, not a verified exact event time.
3. No real **VETO vs external model** responses were collected from an
   independently blinded evaluation. No rank/accuracy/profitability claim.
4. No actual training of the user's proprietary model, no autonomous research
   queue, no OpenAI API billing, activation or secret exchange.
5. Parent PR #923 remains Draft; full Genesis RLS across real users,
   longitudinal champion/challenger monitoring and commercial model quality
   remain separate approval gates.
6. GitHub Actions may still have infrastructure `startup_failure` history;
   passing Render QA must not be misreported as passing GitHub CI.

## Next legitimate P3
- Authenticate official filing acquisition with genuine operator contact,
  immutable private raw snapshots, checksums, audited as-of/vintage.
- Add macro (BLS/BEA/ECB), FX, rates, commodities, company events under
  source-specific temporal contracts, not cryptocurrency-only.
- Run VETO and established baselines on identical sealed tasks via a bounded
  server-side inference harness. Record model IDs, costs, prompt-version hashes,
  evidence and adjudicated outcomes. Keep training sets distinct from tests.
- Advance models only after genuine independent shadow evaluation, human
  approval and explicit risk/deployment gates. No live execution permission
  from benchmark outputs.
