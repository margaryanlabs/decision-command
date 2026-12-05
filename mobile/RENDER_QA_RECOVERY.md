# Temporary Mobile build recovery — proposed only

Base candidate: f13411722caa4b0e257243a4d6929dae71f95426
Existing service: veto-charts-responsive-qa-20261123 (srv-dc1ok6etlv9c73cm28o0).
Original configuration: branch fix/veto-charts-responsive-hardening-20261123; root directory empty; auto-deploy off; static publish path dist/charts-review; build plan starter; pull request previews off. Original build command:
```sh
npm ci --no-audit --no-fund && npm run test:charts-responsive && npm run test:charts-languages && npm run typecheck:charts && npm run build:charts-review && npx playwright install chromium --only-shell && npm run test:charts-responsive-browser
```

Adopt only the existing named static site. No additional services, no production or current Mobile Preview changes. Auto sync and auto deploy remain off. Existing workspace build minutes may be consumed; approval must confirm the plan and cost. The discovery runner generates a lock with npm against the public registry, emits gzip/base64 chunks to account build logs only after structural and registry URL checks, runs npm ci, unit, compile, HTTP and guest browser checks. The public static directory contains only a neutral QA marker. Feature flags explicitly false; discovery is not full-feature or authenticated acceptance. The lock must be reconstructed, verified and reviewed on the Mobile branch before strict release acceptance. This plan does not yet establish runner availability, lock generation success, or any test pass.

Rollback: restore the original branch, build command and publish path above, preserve original settings, remove the introduced NODE_VERSION override if it was not previously present, and restore original headers from dashboard configuration. Plan and verify restoration separately. Do not modify unrelated QA resources.
