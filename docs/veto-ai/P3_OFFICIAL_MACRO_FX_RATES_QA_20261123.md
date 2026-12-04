# VETO AI P3 — Exact-Code Native and Live Official-Source QA Receipt

Date: 2026-11-23
Stacked Draft PR: https://github.com/margaryanlabs/decision-command/pull/937
Parent Draft PR: https://github.com/margaryanlabs/decision-command/pull/933
Original architecture Draft PR: https://github.com/margaryanlabs/decision-command/pull/923
Tested source SHA: `1d3dc0a8d4f7f85c67c9c3b54d40240a60c1aa98`

## Independent Render LABS evidence

| QA type | Render service | Exact deploy | Result |
| --- | --- | --- | --- |
| Native Python compile + regression | `veto-ai-macro-fx-rates-p3-qa-20261123` | `dep-dc1t6e2fngtc738jo6tg` | **PASS 78/78 Python tests** |
| Actual BLS + ECB + Treasury one-time HTTPS source smoke | `veto-ai-p3-official-provider-smoke-20261123` | `dep-dc1t6epksfps739sa3og` | **PASS 3/3 official API reads and parsers** |

Native test breakdown:
- **21** P3 macro/FX/rates parser, cutoff, research-only benchmark and private gold CLI tests
- **21** P2 SEC point-in-time source and private-gold tests
- **13** generic finance grounding tests
- **9** matched candidate-versus-baseline research tests
- **13** Model Lab governance tests
- **1** operator-authenticated private Model Lab API test

All 78 native tests pass on the stated code SHA. Tests are primarily fixtures/mocks and verify **software integrity and source contract**, not the model's knowledge, profitability or global ranking.

## Live API proof, exact tested source

The one-time QA build issued one GET to each provider with hardcoded allowlisted URLs, without API keys or production accounts. Data were parsed in memory; only the source-snapshot SHA-256, acquisition timestamp and case ID were printed.

| Provider | Case ID / last selected period | Captured UTC (ms) | Raw response SHA-256 |
| --- | --- | --- | --- |
| BLS CPI-U `CUUR0000SA0` | `P3_BLS_CPI_US_202609` / 2026-09 | `1795412816274` | `d946b3c556665a230cfd21cf8d6c73140b2a52760cefbdba679b0b8f1c7e47c5` |
| ECB EXR daily EUR/USD | `P3_ECB_FX_USD_20261120` / 2026-11-20 | `1795412818947` | `84b666b398336f6dacbf82bf61f789435e2e92cebfe16463eae7f1c5b2cf3f9f` |
| Treasury nominal 2Y/10Y par yields | `P3_TREASURY_YIELDS_2026_20261120` / 2026-11-20 | `1795412820234` | `dadd3fd49e69f30bbfdb64b9c375ffa32cab460853fef9c7b7bff05112262afa` |

**Initial failed live-source smoke and documented fix:** deploy `dep-dc1t5j9ksfps739s7f7g` encountered missing numeric observation tokens in BLS and ECB while Treasury passed. The code previously raised `malformed CPI index` and `malformed ECB FX reference`. P3 was corrected to skip **explicit official missing observation markers only** (`null`, blank, `-`, `.`, `:`), never impute zero and never ignore non-missing corrupted numeric strings. Two additional tests were added. The exact tested/fixed revision above passes all three live source reads and the complete native regression suite.

The smoke did **not** persist raw API bytes in an immutable private store and does **not** prove these historic values were actually disseminated on their observation dates. The capture timestamp is the earliest supported `as_of_ms` for a task built from these bytes.

## Security / scientific release gate

- This P3 changes only independent Research adapter/test/CI/docs paths; **no** production Render Charts service, payment integration, orders, risk policy, Supabase projects or external paid LLM configuration.
- No model inference, live orders, model weights update, automated training or champion promotion occurred.
- Historical data-vintage first-publication timing is **not verified**: current APIs can include subsequent revisions. The module rejects any attempt to backdate an `as_of_ms` before actual fetch time.
- Real sealed VETO-vs-external-model answers, multi-domain benchmark breadth, source licensing/privacy review, true immutable snapshot archive, independent blinded evaluation, real Genesis multi-actor RLS verification and monitored recurring ingestion are **still required**.
- Commodities are **not** represented by this P3 and must not be inferred from FX or Treasury bond rates.
- Release PR is **Draft**. Render QA services are isolated from the public VETO production domain. GitHub Actions workflow status is not inferred from passing Render builds.
- Note BLS's latest eligible annual comparison case in this one-time API response used September 2026. This is the provider response's available data at capture, not a claim of today's CPI release or a guarantee of current freshness.

Source documentation:
- https://www.bls.gov/developers/api_signature.htm
- https://www.bls.gov/developers/api_FAQs.htm
- https://data.ecb.europa.eu/help/api/data
- https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
- https://home.treasury.gov/developer-notice-xml-changes

## Next independent requirements

Create a private, immutable evidence store for raw provider bytes and externally pinned gold manifests, then execute VETO and established external baselines under the same blinded tasks. Develop domain-specific commodity datasets and measurable model-version improvement/rollback. No automatic promotion or trading authority is granted by these benchmarks.
