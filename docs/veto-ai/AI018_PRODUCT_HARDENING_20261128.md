# AI-018 — Sentinel safety and API boundaries

Baseline c0a6de70ee4978b276cee3d62184af7082fccc8c. User requested continuing corrections but leaving GitHub Actions untouched. No CI changes, deployment, billing, production data or migrations.

Fixes: daily creation quota cannot prevent cancellation; disabled new monitoring still allows authenticated listing/cancellation if schema exists, monitoring status explicitly MONITORING_DISABLED. Sentinel lists filtered by requested symbol and actor. Publication verifies existing anchor ID and close before updating watches. Proposed migrations bind anchors to exact completed observation evidence via composite FK; insertion policy checks initial last_close and thresholds against shared anchor. External planner consent now strict boolean. No migration applied; fresh disposable PostgreSQL RLS and role checks still required. Three new unit tests; separate local run to establish results. Existing watch retention limits and batch cap remain; no push delivery.


## Follow-up fixes and executed regression

Second source commit 6964d78d70a8e43693ac3ac46534f676348fc146: Market Brief comparison no longer reports a confirmed/invalidated condition across missing hourly observations or when the current close precedes prior publication. Finite change required; actual prior completion passed by run(). Browser market overview marks displayed data stale after two hours, hides macro card when stale and validates integer hourly timestamps/USDT scope. Contextual agent clears the previous answer when question/consent changes, prevents edits during submission. Gateway rejects unknown/duplicate views, mixed access/view, unrecognized query fields, POST with query and non-string action. Existing authenticated routes preserved. Disposable SQL probe updated to accept RLS denial as well as FK denial for mismatched evidence, and checks false anchor price denial.

Actual isolated test receipts from /tmp/veto-ai018 (same dependency limitations as AI016):
- Sentinel 10/10, 0.016s. Exact Git blobs scenario_sentinel.py d61f77f74e65555e71bed4e2cdebc73b6be472ed, test_scenario_sentinel.py 688e44d56a6f3bff4aa029f338c25be8660da838.
- All selected Python tests 61/61 PASS, 0.536s. One FastAPI auth test excluded. Exact modified market_brief.py blob 0073f14a91d0ab2465f3c302f69b25cc9318b848. Local test_market_brief.py manually transcribed, local d8238443263017b98118eba49479251cf8f80c4d vs Git b47c5cf78ec3529f6c6c78ef23d2a8a0436ba604; not a full clean checkout. New chronological comparison test executed.
- Synthetic integration CLI: 13/13 PASS, report SHA256 f76b9b0be77be3d383d387250d63570cfe18cb8d7e2dafd17a43bcbcb39330e4. This is not live financial quality.
- Node isolated gateway: exact Git blob 8eb5fa8f283e9fec666d70881351fa44051cca51, TypeScript transpileModule returned zero syntax diagnostics. Two local node:test scenarios PASS, 678.714 ms runner total: rejects eight ambiguous GET/POST variants, accepts existing 5 valid GET and 6 POST routes, confirms auth and operator identity (mock imports/auth/HTTP; no full TypeScript build, no full repository gateway suite). Browser changes not tested on actual device.

Remaining: actual PostgreSQL migrations and RLS/concurrency, bounded worker scheduling under research load, live provider, full native API/TS/browser/Fold and independent performance evaluation. No live execution or source data claims. GitHub Actions configuration deliberately untouched at owner's instruction. No build triggered manually, deployment, database writes, new paid capacity or billing changes. Release HOLD.
