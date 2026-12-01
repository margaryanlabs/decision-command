# MOBILE-002B verification
2026-12-01. Local Node v22.16.0, Java 21.0.12. npm registry lookup failed EAI_AGAIN. SDK/Gradle absent.
Byte-exact Git blob verification before executing node --test navigation.test.mjs scripts/android-build.test.mjs:
- android-build.mjs 4e6798376bd15f627cce598baa933296aa1f3df7
- android-build.test.mjs dbb610cc8f38c6d08e31936945ad2850c1a2b23d
- capacitor.config.json b25d385ddde453aeddeded1ef26ffee2f67ebd8e
- navigation.mjs d34e9a083aee088687e4ef52d2ef29c86fb8d390
- navigation.test.mjs 2a6536e509f489553aa3c35dff01455985f73b80
Result: 10 tests, 10 passed, 0 failed. Actual preflight exit 1: NODE_22_21_1_REQUIRED, ANDROID_SDK_36_MISSING, LOCKFILE_MISSING, DEPENDENCIES_MISSING. Prior PR workflow reports startup_failure. No dependency install, generated Gradle project, Vite bundle, APK, signing, browser or device acceptance.
Production source reference 6c9e3d3665e25968b3d7259a1e8e38e7c5195022: package.json has test:pcc, test:auto-charts, test:charts-memory, test:charts-intelligence-bridge-v121, test:charts-auth-v49, test:eye-intelligence, test:charts-responsive. These are identified scripts, not mobile test passes. Public routes /veto-ai, /veto-charts, /eye and private charts/AI routes present in generated route tree. Existing server startup node .output/server/index.mjs. Production integration remains gated.
No production changes or paid resources. Next: networked SDK build environment, review/commit generated npm lock, native project and APK; in parallel read production contracts and implement safe client adapters.
