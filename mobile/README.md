# VETO Mobile — MOBILE-001
Baseline main: 5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05. Isolated branch only. No production deploy, payments, or paid infrastructure.
## Observed source, not runtime certification
- React 19 / TanStack Start / Nitro / Vite 8; root manifest has no Capacitor. `vite.config.ts` bundles server runtime; mobile must ship client assets only.
- AI: `src/routes/_shell.ai.tsx` and `src/components/ai/grounded-assistant.tsx` use existing grounded-ai and decision-memory; advanced AI candidate #982, pilot #964 not assumed merged or deployed.
- Markets: `src/routes/_shell.markets.tsx` imports observations, regime, EvidenceAtlas. EYE: `src/routes/_shell.gods-eye.tsx`; candidate #969.
- Risk/paper: `src/routes/_shell.terminal.$symbol.tsx` imports decision firewall, paper execution, risk rules; NOT a verified Charts V2 renderer.
- Activity: `src/routes/_shell.alerts.tsx` derives observed alerts; push not verified.
- You: `src/routes/_shell.profile.tsx`, account route and Decision Memory; secure device storage and cross-device persistence not verified.
- Identity: `src/routes/_shell.tsx` uses existing session boundary; `src/routes/api.entitlements.ts` verifies bearer user and uses user JWT with entitlement RLS. `GET /api/context` is public read with degraded 503. No new data store.
- Unverified individually: Financial Reasoning, Financial Memory, Hypothesis Book, Challenge, advanced Evidence Engine, AutoCharts, Multi-Chart, Risk Budget, Time Machine, Strategy Lab, Trading Journal, Watch Center, Economic Calendar, Invest, Prediction, HELIX readiness. Inspect release lineage and live contracts before enabling. HELIX remains closed.
## Architecture decision (provisional)
Capacitor with packaged React client assets, dedicated mobile build configuration under mobile/, no remote server.url production wrapper. Reuse browser-safe shared components; server-only code stays on existing backend. Typed HTTPS API adapters for server features, exact origin/CORS/CSRF checks, server auth/entitlements, native secure token storage, no credentials in app. No direct database execution or trading tools. Avoid copying engines.
References: https://capacitorjs.com/docs/getting-started ; https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode
## Release gates
Production SHA, runtime data, API compatibility, CI and device acceptance are not verified here. No claims of real financial functionality until runtime evidence, authorization, source freshness and user isolation tests pass. Candidate routes are not native release entitlements. Android first; provisional app ID com.vetointelligence.mobile (verify ownership before signing). Native SDK, dependency lock, signed/debug build, physical Fold acceptance and iOS remain separate gates.
