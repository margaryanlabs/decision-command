# Renaissance Foundation Cycle 178 — 2026-12-10

## Verified offline acceptance subset

Exact tested HEAD: `a0f675cfe5fa9a860cf93500449ce18252e50ae3` (draft PR #1079). Python 3.13.5; `python -m unittest discover -s tests -v` executed against a local isolated copy of these seven exact Git blobs under `services/veto_research/`:

| File | Git blob |
|---|---|
| veto_research/sec_annual_periods.py | bf09c28c96cdcc056cf8c7ac7e0f5efb1b1169e5 |
| veto_research/sec_financial_reasoning.py | 2ebd17ede7cf7a6d90a884709f3d2a0943982c5d |
| veto_research/sec_multi_metric.py | 141cf6e175efd4522121a9b41f1d7e0f0ccbb32d |
| veto_research/sec_signed_change.py | 712bc7fb577713d8ff6885be0ec477ef5d66881a |
| tests/test_renaissance_sec_financial_reasoning.py | ed243c861ce1a2a67e37510d69abf0d1b875f447 |
| tests/test_renaissance_sec_multi_metric.py | 71836fdcbdd7aee12e9ffdd7157a2b7d5396b99d |
| tests/test_renaissance_sec_signed_change.py | 97e3ae333131ae26a3dd0202739a0a096886a54d |

Result: 23 tests, 0 failures/errors, 0.009 seconds. Financial reasoning 8/8; multi-metric 8/8; signed changes 7/7. Local Git blob hashes matched repository HEAD. No external SEC requests, no production data or paid services. This is a bounded synthetic-fixture suite, not full integration or an attestation of source availability. Source-parser regression from Cycle 177 not included.

## Remaining gates

GitHub Actions run 48631607504 concluded `startup_failure`, zero jobs; root cause not established. Vercel status pending at inspection. Preserve verified Charts reference; full Native/Hybrid and isolated PostgreSQL integration, full SEC source-parser regression and production acceptance remain pending. Production HOLD. No release or migrations authorized.
