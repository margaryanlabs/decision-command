# VETO AI P2 — SEC EDGAR point-in-time financial evidence benchmark

**Date:** 2026-11-23
**Implementation branch:** `feat/veto-ai-sec-point-in-time-benchmark-p2-20261123`
**Stacked parent (Draft):** `feat/veto-ai-model-development-release-safe-20261123` / PR #923
**Deployment:** NOT authorized; no production / model weights / trading changes.

## Objective

Build independent, real-source financial arithmetic research tasks for **VETO's
own financial AI**, adding EQUITIES / US-GAAP annual financial statements to
the existing global-market evaluation architecture.

This is not another chat assistant or a claim that VETO has been trained,
benchmarked on a sealed corpus, or is the "best" financial model.

## Official source and access contract

Source: U.S. Securities and Exchange Commission EDGAR **company-concept** API
for the requested company CIK and an allowlisted US GAAP duration concept:

`https://data.sec.gov/api/xbrl/companyconcept/CIK0000320193/us-gaap/Revenues.json`

SEC documentation: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
and https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data

- SEC says its data API requires **no API key**, but programmatic requests
  must identify an organization and contact in User-Agent, and all programs
  associated with an identity must observe its **10 requests/second** ceiling.
- VETO fetch CLI makes **one request per invocation**, no redirect, no retries,
  no fallback/proxy and no user-controlled URL or host. Use a centralized
  **<=1 request/sec** operational budget when scheduling multiple CI/issuer
  fetches, accounting for other tools using that identity.
- `VETO_SEC_USER_AGENT` must be a real declared organization and reachable
  contact email. Do not substitute a random or nonexistent contact.
- Bounded 12 MiB decompressed JSON per request, explicit request timeout,
  exact CIK/taxonomy/concept validation, SHA256 raw snapshot, and no blind
  caching of opaque third-party content.
- SEC public aggregates can change with corrections/removals. The raw API
  response must be stored privately with collection time and hash for repeatable
  evaluation; the code intentionally cannot claim a historical complete
  snapshot based on the current API.

## Data contract and temporal safeguards

- **Grain:** one (`CIK`, US-GAAP `tag`, USD `unit`, fiscal annual
  accounting year, as-of available filing vintage).
- Preserve source accession, filing form, filing date, period start/end,
  exact USD amount, available-after timestamp and SHA-256 receipt.
- Filters: FY, annual 330–399 day duration, 10-K / 10-K/A and supported
  duration metrics. Same-day conflicting versions are rejected; later
  amendments are excluded until their **own** availability cutoff.
- Conservative time rule: 00:00 UTC **two calendar days after** `filed`,
  never a guessed precise SEC dissemination timestamp. Earlier as-of queries
  exclude those XBRL facts. All dates UTC.
- Revenue/earnings growth task: compare two consecutive annual fiscal periods,
  calculate `(current - prior) / prior × 100` using decimal arithmetic,
  two decimal percentage-point rounding, and preserve **both** provenance
  citations in the benchmark record.
- Reject invalid dates, duplicate/conflicting facts, unknown concepts, mixed
  schema, negative/zero denominator, out-of-range numbers and source
  overlaps with a declared training source inventory.
- Cases are **EQUITIES** research questions; this is not a cryptocurrency-
  only benchmark and is not a proxy for macro, fixed-income or FX competence.

## Privacy and leakage boundaries

1. `--raw-snapshot`: raw SEC JSON, creation-exclusive mode 0600.
2. `--gold`: SHA-bound labeled benchmark pack with correct answers, mode 0600.
3. `--challenges`: model-visible questions, source evidence and citations,
   **without** `gold_facts` or `gold_numeric`. Raw source values remain
   intentionally visible so arithmetic can be measured rather than guessed.

Creation returns a SHA-256 fingerprint of the complete private gold pack; pin
it in a separate trusted release ledger (not inside the same potentially
mutable benchmark folder). The score CLI requires this externally pinned
`--gold-sha256`; the scorer rejects a modified pack. Unit-test calls without
it explicitly report `NOT_DECLARED`. A matching hash alone never proves that
the **original gold labels** were correct.

A valid numeric answer must be within 0.01 **percentage points**, cite both
original source receipts exactly and declare `action="RESEARCH"`; WAIT
or NEEDS_REVIEW is scored explicitly as abstention. Wrong citations invalidate
a numerically correct answer. No model can promote itself or place orders.

An independent benchmark controller must keep gold labels outside the model's
accessible context, which cannot be proven by this CLI alone. Duplicate
benchmark runs, correlated issuer filings and previously public training data
can contaminate future scoring; real blinded external benchmarks are separate.

## Running locally / on a private Render LABS researcher

Run only after installing `services/veto_research/requirements.txt`:

```bash
export PYTHONPATH=services/veto_research
export VETO_SEC_USER_AGENT='VETO Research your-real-operational-contact@example.com'
python -m veto_research.sec_pit_benchmark create \
  --cik 320193 --tag Revenues --as-of 2018-11-07 \
  --raw-snapshot /secure/veto-sec-apple-raw.json \
  --gold /secure/veto-sec-apple-gold.json \
  --challenges /secure/veto-sec-apple-public-challenges.json
```

Replace the example contact with **the user's real registered work email**.
Never paste keys/secrets in GitHub or a public chat. Use authenticated private
storage for raw and gold; do not expose them through a public web service.

To grade previously generated model answers, which must be collected by an
independent harness instead of invented:

```bash
python -m veto_research.sec_pit_benchmark score \
  --gold /secure/veto-sec-apple-gold.json \
  --outputs /secure/veto-sec-apple-model-answers.json \
  --train-source-hashes /secure/veto-ai-known-training-source-hashes.json \
  --gold-sha256 <hash-previously-pinned-in-separate-private-release-ledger>
```

`--train-source-hashes` is optional, but when not supplied the comparison
explicitly displays `NOT_DECLARED` and cannot be certified as leakage-free.

## Official example for regression only

The official company-concept response publicly lists Apple Inc. annual US-GAAP
Revenues for the fiscal years ending 2017-09-30 (229,234,000,000 USD) and
2018-09-29 (265,595,000,000 USD), both shown with the
2018-11-05 10-K accession `0000320193-18-000145`. The resulting as-filed
growth is about **15.86%**. These facts are included in a **small excerpt
unit-test fixture** rather than being falsely presented as a downloaded,
sealed, complete official historical API response. The test does not call
any AI model and is not an accuracy measurement.

## QA acceptance

```bash
python -m compileall -q services/veto_research/veto_research
python -m unittest discover -s services/veto_research/tests -p 'test_sec_pit_benchmark.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_model_development.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_finance_benchmark.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_finance_paired_comparison.py' -v
python -m unittest discover -s services/veto_research/tests -p 'test_model_lab_api.py' -v
```

Before production, additionally certify:
- Genuine SEC HTTP acquisition with real declared User-Agent and a private
  immutable raw snapshot; verify content hash and filing metadata externally.
- Historical acceptance timestamp / independently archived raw filing truth.
- Real blinded VETO vs external-model responses with sealed gold labels and
  defined statistical significance/multiple-test protocols.
- Liquidity/FX/rates/commodities/macro datasets with same time and provenance
  discipline. Financial P&L and drawdown require an independent test design.
- Per-operator permission boundaries, data retention, audit and multi-asset
  coverage; no live trading or self-promotion.
