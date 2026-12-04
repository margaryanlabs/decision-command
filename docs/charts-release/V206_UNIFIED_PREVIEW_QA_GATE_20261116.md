# VETO Charts V206 — unified preview integration (16 November 2026)

**DRAFT · NO-GO · CODE ONLY · LIVE OFF**

V202 parent `0bfee9e88b8fae904a48a762ad416f85a493b77a` includes V201 UX + HELIX Private V22 + Exchange Command TESTNET. From V205 exact branch we import the V203 Lens pointer hit fix, V204 real compiled React Chromium acceptance suites and V205 fail-closed fixture network/lineage gates. Preserve all V202 server bot, spot, research and production gates; add source QA and screenshot receipts. The production baseline SHA `ae8af9f2b96d5c1312aa348df656500392744882` is already an ancestor of the V202 parent.

No Render service/domain, production, payments, real trading, Supabase persistent schema, workers or exchange keys changed. The new V206 commit is **not a verified browser build**: full locked install, typechecks, Vite/SSR, Chromium, two-user auth/RLS, signed testnet lifecycle, owner-wide truly concurrent PostgreSQL and HELIX funding are all unverified. Render Labs build minutes are exhausted; GitHub Actions startup failed independently. Do not merge/deploy production until all release gates pass and the owner reviews preview.

Run after capacity restoration: `npm ci`; `npm run qa:charts-v202-unified`; `npm run qa:charts-v204-staging`; `npm run qa:charts:production`; `VETO_LIVE_BASELINE_SHA=<exact-current-successful-Render-SHA> npm run qa:charts-release-lineage`. Validate real Charts QA, market source, mobile/tablet/desktop screenshots and rollback. Preserve separate Charts/Intelligence Supabase projects.
