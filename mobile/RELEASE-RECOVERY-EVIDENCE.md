# MOBILE-INT-013 — Release recovery evidence

Baseline 1306459d160a64a7626629bf65c5bcfc5de32912, PR #990. Read-only Render LABS (My Workspace) verification on 2026-12-02 Asia/Tbilisi:

- Dedicated Mobile Preview srv-dc777a0m7kps73dfs140 remains configured for PR #983 branch. Last live deployment dep-dc7a6mflot8c7391j1n0 is 6302e66793cb93c8eb9e049a82766a1e219288e5. Latest deployment dep-dc7ac1utlv9c73ds33bg at 4adce80289a20f727f262439f6c9690c78f45cce failed in Vite with three unresolved imports (engine-comparison-drawings and engine-comparison-lightweight, latter referenced twice). Current mobile candidate contains both original review/charts modules and explicit reviewed-tree staging; this is static evidence of a repair, NOT a successful compile.
- Unified Node QA dep-dc7dohm7bikc73c73alg at 036b7c9a22845130aa41d000c67b53324c3f5bbb build_failed; logs show an assertion failure in tests/veto-global-v235-integration.test.mjs:27. Unified Python QA dep-dc7doik0916s73fciut0 at the same revision live. Neither establishes current #990 acceptance. Leave these shared services and PR #989 unchanged.
- Executed ten synthetic integration checks against existing adapter function bodies retrieved at baseline in a JS isolate: V3 receipt, verified 24 candles, Charts admission, CoPilot same receipt, Activity metadata, archive exclusion, wrong asset rejection, deduplication, archive replacement denial, conflicting memory artifact rejection. All ten true. Only type annotations/declarations and import/export syntax removed for isolate execution; this is not Node native execution, a real backend or financial-source validation.
- Added equivalent integration regression in the existing native ai-v3-crypto-research.test.mjs suite. It must still run under the full supported runtime.

Next release gate: existing dedicated mobile QA only; review exact candidate, dependency lock and permitted build capacity before executing a final preview build. Shared QA must be coordinated with unified release, not retargeted. No deployment in this checkpoint, new paid resources, changed flags, native APK/IPA, or production modifications. RELEASE HOLD.

## MOBILE-P17C4C — isolated document gateway QA (2026-12-03)

Tested revision: a1e0c7d2a71137652abdbe8bbc036e3d0ea04771. Reconstructed the six exact UTF-8 source/test files via GitHub content reads and independently checked each local Git blob SHA using git hash-object before execution (all matched):

- document_gateway.py: fbed80bcd9a63376226da7c1885e9607f590d518
- document_intake.py: 9ea772d034fc818fdf7e4c49ed9e4da17d45a707
- png_stream.py: 4bc7cc7d39d877ca6c0ff461f8832bab746dd773
- test_document_gateway.py: baaa1b6256922f56920ad330be056c96df01904e
- test_document_intake.py: 4c804b570b8641d48a2b483a2fadfc153438fdbe
- test_png_stream.py: 275351346ba7c2e16cb237fffdace014e51b3c54

Executed python -m unittest discover -s tests -v in isolated local runtime: Python 3.13.5, FastAPI 0.128.2, Starlette 0.50.0, HTTPX 0.28.1. Result: 20/20 passed (9 gateway, 6 intake, 5 scanline), 0 failures/errors. Gateway tests use a synthetic actor, test app and injected session/quota; no live DB, real user data, production endpoint, OCR or semantic analysis. PNG receipt remains UNVERIFIED_CONTENT, NOT_PERSISTED, no facts or trading authorization. No source changes required by this test subset.

GitHub Actions push run 47069518228 reported startup_failure; this local test result does not repair CI or establish full runtime compatibility. Full repository suite, production-pinned dependencies, authentic user/device flow, API authorization integration, Render and public release remain unverified. Next: reconcile client receipt contract and full private API acceptance before any activation. No deploy, flag changes, additional dependencies or paid resources. RELEASE HOLD.
