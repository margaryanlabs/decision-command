# MOBILE-002B — Android build
Development shell only. No real financial data, payment, credentials, or trade execution. No release signing.
Pinned direct dependencies: Capacitor 8.6.3, React 19.2.0, Vite 8.1.5. Node >=22.21.1, JDK 21, Android SDK 36. Generated native projects ignored until actual generation/inspection; no custom native code yet.
## Bootstrap (networked environment with SDK)
From mobile/: npm install --package-lock-only --no-audit --no-fund
Review and commit package-lock.json to this branch before any release build. Then npm ci --no-audit --no-fund; npm run android:preflight; npm run android:debug.
The pipeline runs tests, builds local client assets, generates Android via pinned Capacitor if absent, syncs, runs Gradle assembleDebug, copies APK and SHA256 into artifacts/. Inspect generated native manifest and dependencies before physical acceptance. Never use debug signing for store release.
## Known blockers
Local npm registry DNS failure, SDK absent, Node v22.16.0 below selected documented environment floor. Prior GitHub Actions startup_failure. No paid runner or new infrastructure provisioned. No APK or generated Android project yet.
## Production lineage
Live 6c9e3d3665e25968b3d7259a1e8e38e7c5195022 exposes /veto-ai, /veto-charts, /eye, private /charts, /profile, /alerts routes in generated route tree. API candidates: charts-live, charts-asset-copilot, charts-decision-evidence, charts-memory, charts-paper-research, eye-lite-context, entitlements. Route presence is NOT permission or runtime evidence. Reconcile production branch with main and inspect method/auth contracts before enabling.
