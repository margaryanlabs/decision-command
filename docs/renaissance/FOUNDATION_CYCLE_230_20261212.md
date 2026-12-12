# Renaissance Foundation Cycle 230 — fail-closed Chromium host preflight (2026-12-12)
Parent f039d60bfa2b0e006bdde7a300306dc31dcb0881. Exact parent deployment dpl_BQJfPjQaP6A8eB7n2nUW5SXuPLdi: 268/268 integration and 4/4 PostgreSQL tests passed, TypeScript and Vite bundle completed, static artifact prepared. Postbuild workstation Chromium launch failed exit 127: missing libnspr4.so. Ported existing Foundation AL2023 host policy and bounded preflight. It installs locked Playwright headless shell, smoke launches, only attempts fixed package repair for exact Vercel AL2023 loader failure, rechecks launch, and fails closed otherwise. Added policy test before preflight; mandatory real-market workstation browser gate retained. No new npm dependencies, no lockfile mutation. Ported existing Foundation V109 browser harness and diagnostic probe plus explicit archive-not-live disclosure. Fixture auth uses disposable build and synthetic key with blocked external access for member context. Existing production gate remains mandatory, not certified. Adapted isolated policy tests 2/2, 11 assertions; 5 JS module bodies parsed after removing imports, shebang and module metadata; 6 structural guards passed. No actual native browser or OS package installation executed in this chat; actual Vercel host privileges and library repair remain unverified. No paid resources, no manual deploy. Production HOLD.
Blobs:
- package.json 96bedda8188b516206b0516b2ce90c951929de97
- scripts/charts-browser-host-policy.mjs e769295fd127a8ce97610884cbc634e51635ca76
- scripts/charts-browser-host-preflight.mjs 68bb6a9662824cbcce8f3eab6b70c2332f87fb37
- tests/charts-browser-host-policy.test.mjs 50a419bf4196ea8967ca27e52010c2a0382f631d
- tests/veto-charts-v109-release-browser.mjs 3631e6e79b2ee6139fe719bba7a3045b26939e64
- scripts/charts-browser-qa-probe.mjs a597d7b83289f1d2e8a13346848e98e854d14132
- src/components/charts/veto-landing-chart-explorer.tsx 78690afb5d3dd9afea8fc1ed72babe86acb87a06
