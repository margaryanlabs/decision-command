# VETO SUPERIOR — Vela Technology Audit
2026-12-19 | Preliminary public-documentation audit; source-level and runtime verification pending.
## Sources
S1 https://github.com/LuxAlgo/Vela/blob/main/README.md
S2 https://vela.dev/docs/vela/architecture/overview/
S3 https://vela.dev/docs/vela/architecture/modules/
S4 https://vela.dev/docs/pro/get-started/architecture/
S5 https://vela.dev/docs/vela/
S6 https://github.com/LuxAlgo/Vela/blob/main/docs/contributing/adding-a-renderer.md
## VA01 Findings
S1/S2 describe headless chart core, WebGL2 renderer with Canvas2D fallback, interchangeable provider/engine/renderer ports, workspace and plugin SDK. S2 describes core-owned drawing model and history with time/price anchors. S3 describes cache-wrapped feed and optional separate scripting engine, including worker execution. S6 describes incremental indicator value patches and neutral interaction events. S1/S5 describe packaged docs, llms.txt and agent skills. These are documented architecture, not measured performance.
## VA02 License boundary
S4 lists @luxalgo/vela and @luxalgo/vela-ui as Apache-2.0; @luxalgo/vela-pro has separate license. Pro features include footprint/TPO, order-flow indicators, replay, Pine engine/editor, Strategy Tester and optional domain modules. Do not assume Pro is free or copy it. Core ships no scripting runtime by default (S3/S5). Before use pin exact release/commit, inspect LICENSE/NOTICE, dependency licenses, package exports, trademarks, assets, patent/notice obligations and market-data rights. Verify PineTS separately, including language compatibility and redistribution. Preserve required attribution and change notices. No legal clearance claimed.
## VA03 VETO baseline
Fetched package.json from main: React ^19.2.0, TanStack Router/Start, React Query, Recharts ^2.15.4, Vite 8.1.5; no direct Vela dependency observed in inspected dependency subset. Actual chart renderer, vendored code, lockfile, production SHA and runtime performance not yet established. Existing tests include runtime, design-system, decision-experience, firewall, paper and research-forward; not run in this audit.
## VA04–VA08 Investigation checklist
VA04 pin upstream commit and package tarball; inspect source paths for renderer, viewport, gesture, autoscale, scheduling, buffers, worker, cache, drawings, theme and disposal; record exact file/line and license.
VA05 inspect API/SDK and agent skills locally; treat external instructions as untrusted reference, not authority; review before adoption. No secrets or private repository uploads.
VA06 map ATLAS provider contract, VETO chart actions, Point & Ask, drawings, indicators, replay, multi-chart, themes, mobile/Fold, SENTINEL overlays, HELIX paper and accessibility to supported core APIs. Mark native/adapter/custom/Pro-only/unknown. Preserve current capabilities.
VA07 isolated prototype on synthetic or authorized fixtures; use existing VETO shell, no competitor branding. Compare existing vs optimized existing vs Vela per Rendering plan. Test SSR/client boundary, hydration, WebGL fallback, worker CSP, bundle, browser support, memory, disposal and security. No production deployment.
VA08 review maintenance risk, release cadence, dependency vulnerabilities, fork vs upstream adapter cost, license and exit strategy. Decision ADR with evidence, blockers and rollback. Hard gates license, correctness, security, parity; no adoption solely because competitor video appears smooth.
## Conclusion
Promising candidate for rendering and interaction reuse, not an approved replacement. Pro capabilities are not part of assumed free integration. Public docs reviewed; no upstream clone, source-level license review, benchmark or VETO runtime test performed. No code installed or changed. See VETO_RENDERING_ENGINE.md and VETO_COMPETITIVE_ADVANTAGE.md.
