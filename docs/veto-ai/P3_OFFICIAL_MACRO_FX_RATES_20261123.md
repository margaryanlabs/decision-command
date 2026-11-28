# VETO AI P3 — Official Macro, FX and Rates Evidence Benchmark

**Created:** 2026-11-23

**Branch:** `feat/veto-ai-macro-fx-rates-p3-20261123`
**Parent:** `feat/veto-ai-sec-point-in-time-benchmark-p2-20261123` (Draft PR #933, stacked on Draft PR #923)

This is part of **VETO's proprietary AI Research and Model Governance**. It is *not* an autonomous execution system, order router, externally trained LLM, verified live profitability result, or published production product.

## Purpose and truthful release status

Establish three additional official-public, fixed-provider research inputs for model evaluation alongside the earlier SEC equity/filing QA:

| Domain | Official institution and data | Measured task | Important semantics |
| --- | --- | --- | --- |
| MACRO | U.S. Bureau of Labor Statistics, CPI-U all items **not seasonally adjusted** (`CUUR0000SA0`) | Change in published monthly index versus same month one year earlier | CPI monthly series observations; not a policy prediction or a tradable price |
| FX | European Central Bank, daily euro reference `EXR/D.<USD/GBP/CHF/JPY>.EUR.SP00.A` | Percent change in **foreign currency units per 1 EUR**, comparing latest two business-day observations | ECB *reference* rate, not an FX market bid/ask fill |
| RATES | U.S. Department of the Treasury, daily par yield curve | Latest **nominal 10-year minus 2-year par yield** spread, percentage points converted to basis points | CMT par curve, not coupons, executable yields or forward market rates |

This delivers **MACRO + FX + RATES** on top of earlier **EQUITIES**. It does not yet cover commodities or every country's financial data. There is no accuracy claim until independently sourced real model answers exist.

## Official documentation
- BLS Public Data API v1: https://www.bls.gov/developers/api_signature.htm
- BLS FAQ and version-1 limits: https://www.bls.gov/developers/api_FAQs.htm
  - Version 1 does not require API registration; max **25 queries/day**, max **10 years/query** and up to **25 series** per query per BLS guidance.
- ECB Data Portal API: https://data.ecb.europa.eu/help/api/data
- ECB FX methodology: https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
  - Daily reference rates typically disseminated about 16:00 CET/CEST on business days, with market-closure exceptions. Historical corrections may exist.
- Treasury official XML developer notice:
  https://home.treasury.gov/developer-notice-xml-changes
  - Official atom/OData feed includes fields `BC_10YEAR`, `BC_2YEAR`, and `NEW_DATE`. New XML elements may appear as maturities evolve.

## Implementation

`services/veto_research/veto_research/official_macro_evidence.py`

- **Official URL allowlist** only; no user-supplied host or arbitrary URL. Each request is HTTPS and bounded to 6 MiB decompressed bytes and explicit status/content-type. No follow redirects, retry storms, credential transmission or signed trading requests. The runner makes one GET for a chosen source, with source-specific rate/usage budgeting required for repeated runs.
- **Source identity** enforced: BLS exact series ID, ECB SDMX CSV dimensions, Treasury year and XML OData properties. Duplicate period values must agree. No "missing observation = zero" fallback.
- **Time and revision protection:** The API data available today is **not** an immutable history of what was published that day in the past. The earliest eligible `as_of_ms` equals the actual captured snapshot's timestamp; a request to use it earlier **fails closed**. It never fabricates prior dissemination timestamps, monthly BLS release calendars or revised-vintage truth.
- **Evidence receipts:** each input amount carries source URL, source-snapshot SHA-256, observation period, observed numeric value, and acquisition timestamp. Both inputs have unique receipt hashes; labels use Decimal with 0.01 precision. Underlying fiscal/market quote semantics are preserved.
- **Hidden model targets**: `challenge(pack)` strips answer and gold identity keys while exposing precisely the data citations necessary for answer calculation. The score CLI requires an **independently pinned gold SHA-256** and both source receipts; an uncited but numerically correct answer still fails.
- **Version governance:** no model promotion, risk permission, connected exchange key, automatic retraining or LIVE/Paper trading action can arise from these tasks.

## Use on an isolated private research machine (not a public production site)

Install the existing Python Research dependencies. **The examples below are user-initiated and will contact public official providers; running P3 tests never calls these APIs.**

```bash
export PYTHONPATH=services/veto_research
python -m veto_research.official_macro_evidence create \
  --source bls_cpi \
  --raw /secure/bls-cpi-raw.json \
  --gold /secure/bls-cpi-gold.json \
  --challenge /secure/bls-cpi-public-task.json
```

For FX change use `--source ecb_fx --currency USD` and distinct output files. For rates use `--source treasury_yields --year 2026`. All accepted base URLs are pinned inside code. Raw and sealed-gold files are **exclusive-creation 0600**; `--challenge` is also 0600 and does not contain target labels.

A newly generated gold pack prints its SHA-256 fingerprint. Independently record it in a trusted, separate versioned manifest before the model is invoked. Never give the gold file or evaluation scoring function to a benchmarked AI model.

Score genuine, independently produced model response JSON:

```bash
python -m veto_research.official_macro_evidence score \
  --gold /secure/bls-cpi-gold.json \
  --outputs /secure/bls-cpi-model-answers.json \
  --pinned-gold-sha256 <your-separately-pinned-sha256>
```

Scores can optionally check known training-source hashes through `--train-source-hashes`; absent such an inventory is explicitly `NOT_DECLARED`, **not evidence of a clean pretraining split**.

A model response must contain `model_id`, `case_id`, `action` one of RESEARCH/WAIT/NEEDS_REVIEW, `answer` numeric or null on abstention, and exact two source hashes in `citations`. READ ONLY.

## Invariants and test contract

```bash
python -m compileall -q services/veto_research/veto_research
python -m unittest discover -s services/veto_research/tests -p 'test_official_macro_evidence.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_sec_pit_benchmark.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_finance_benchmark.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_finance_paired_comparison.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_model_development.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_model_lab_api.py' -v
```

Unit tests use **synthetic CPI/FX/Treasury response fixtures** and mocked HTTP; assertions about arithmetic are not claimed as verified contemporary official economic data or actual model accuracy.

## Before independently asserting financial model performance

1. Create an immutable private raw snapshot archive by fetching the official APIs with documented source terms, budgets and provenance.
2. Independently verify enough historical release-time vintages (BLS release schedule and revisions, ECB disseminated timestamps, Treasury XML archival status). Current P3 snapshot availability is conservative, and historical replay is intentionally refused.
3. Supply 100+ independently adjudicated matched cases **per relevant domain** from multiple issuers/periods/regimes. This P3 creates a single compact case per snapshot, not a broad benchmark suite.
4. Compare VETO, current Champion, outside baselines and no-information/abstention baselines on identical sealed cases; register model ID, prompt and tool policy hashes, run budget and provider latency/cost.
5. Address clustered data, multiple testing, drift, domain weighting, broker/exchange data permissions, explicit human review, longitudinal Decision Memory and rollback.
6. Add a truly official commodity price source (e.g., properly vetted World Bank Pink Sheet or EIA depending on access terms) as **separate P4** rather than mislabeling ECB FX or U.S. Treasury securities as commodity prices.
7. The VETO model/HELIX must not authorize real trades based on these evaluation tasks; keep protected deployment and execution systems independent.

**Infrastructure:** Render LABS QA only. Do not replace or redeploy `veto-charts-live` or change Charts/Intelligence Supabase, billing, exchange integrations, trading policies or external API keys.
