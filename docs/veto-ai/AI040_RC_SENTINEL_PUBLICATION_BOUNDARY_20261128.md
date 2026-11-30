# AI-040 — Sentinel publication boundary

Detached RC parent a2e9a92d516798f9952e0d0f5d011df5b7abece3. Sentinel.publish previously reached SQL before validating the Market Brief envelope (watch-specific evaluation was conditional on active watches). New shared validator checks supported scope, version, mode, WAIT, evidence scope/quality/identifier shape, hourly observation/request/capture chronology, finite positive numeric close (rejects bool). Both publication and active-watch evaluation use it. Disabled and terminal paths unchanged. No schema or policy changes. This is envelope validation, not raw receipt authentication; upstream Market Brief replay remains required.

Local isolated actual Sentinel module baseline Git blob 02a49de6116d123f710b42b9e9f83262a57bc57b reproduced exactly. Seven new tests: baseline 20 subcase failures; fixed 7/7 PASS (0.007s). Tested corrected source blob 9250ff9b77e8678f1323047ce82f545f80960bba and test d7f690819a5d802fc7e2a2a482e4f89d426b28a1. Test DB connection mocked, local market_brief dependency limited to equivalent constants/scope. Full original Sentinel regression, real Market Brief pipeline, PostgreSQL/RLS, Contextual Agent, Financial Memory and deployed runtime not executed in this step.

Reproduce from complete checkout: PYTHONPATH=services/veto_research python -m unittest discover -s services/veto_research/tests -p test_sentinel_publication_boundary.py -v

HOLD. No branch refs, deployment, billing, Actions, source approvals, Chart or HELIX changes.
