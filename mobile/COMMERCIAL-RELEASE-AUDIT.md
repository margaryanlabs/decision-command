# MOBILE-INT-011 — Commercial release audit checkpoint

Baseline audited: c49bc4cc91cc935620de28fc3d49b3e63f8ed89a.

Actual local Node v22.16.0 run: node --test native-layout.test.mjs workspace-continuity.test.mjs — 13 pass, zero fail. Local git hash-object matched the repository for:
- src/native-layout.mjs 86903cb5038479a469a06d1c253495f50e58afe6
- src/navigation.mjs 976c6d57d1b930ea9bb57cb6400e038d80a77120
- src/workspace-continuity.mjs a1fec9cb9f2b17c0aedfd6db60144e0472cf5d84
- native-layout.test.mjs 961216369e99edfa989ec77f3d4ce7d13de6f73b
- workspace-continuity.test.mjs 5df21724cd400baba95fd91f02f87b80836ae8d5

These are isolated module tests under Node below the package's required runtime floor. No build/Chromium/native/API acceptance implied.
GitHub Actions run 46768404984 at baseline: completed/startup_failure; zero jobs. Root cause not verified.

Changes after audit: lazy mount Markets only after first visible visit; keep it mounted after visiting except account scope changes or research-room replacement; clear aborted refresh loading state; pause shell network probes when document hidden; add Chromium cold-start mount assertions and measured resource summary. No benchmark result yet, no FPS claim or device SLA.

Release remains HOLD: reviewed lockfile and supported Node runtime, all tests, compile, Chromium smoke, strict exact-origin API and authenticated two-account isolation, signed release artifacts, physical Android/iOS/Fold and memory/performance measurement. Native CORS admission remains separate from web preview. No deployment, new infrastructure, or billing changes.
