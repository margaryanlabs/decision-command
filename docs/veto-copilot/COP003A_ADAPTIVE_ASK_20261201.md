# COP-003A — Existing adaptive Ask workspace integration
2026-12-01. Review-only first tranche, explicit VITE_VETO_COPILOT_REVIEW=true AND standalone review. No production flag change.
- Existing VetoChartsExperience supplies verified selected market, native selected object, candle source and chartContextKey. Single primary pane only, non-extended research, existing native chart Ask panel only. No second chart or dialogue engine.
- Existing VetoChartsContextPanel owns its responsive dock/sheet, tabs and fullscreen. CoPilot reference is lazy-mounted only when Ask is open, keyed by current chart context. Existing Native Evidence Assistant is unchanged.
- VetoCopilotReference displays explicit scope and optional independent Binance.US Spot 1H reference. User must click; existing auth and server chart_intelligence action remain authoritative. No selected candle/object data or question sent to remote reference endpoint. No exact 4H claim. Replay cannot request remote reference.
- Abort on unmount/cancel/timeout, request identity guard, authentication subscription retires result on session change. No order or watch creation.
- Not yet: real unified AI dialogue, pin/independent UI, selected candle wiring, multi-pane mapping, left/right controls, preference persistence, native mobile, verified runtime or performance. Existing responsive panel behavior is reused, not newly certified.
- 15 source contract assertions inspected on exact Git blobs. No native TS build, Node suite, browser, real API call, physical devices, RLS, or FPS test. Production unchanged.
