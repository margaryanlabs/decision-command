# COP-006A — Bidirectional native chart action approval
2026-12-01. Review-only extension of existing Ask VETO.
- Strict JSON action allowlist: highlight, replay, event_study, layers; reject unknown discriminants, extra fields, malformed IDs/times/booleans/layers. No trade, watch, drawing or remote model action admission.
- Single-use immutable approval ticket, current context key check at proposal and confirmation, explicit cancellation and revalidation. Existing chart owner retains its canonical guard.
- Native Ask answer actions in review mode now show explicit preview and Apply/Cancel. Selected registry object offers highlight; structure events offer existing event study checkpoint. Preview names target, asset, interval and evidence ID/state; source and confirmation cutoff verified. No new object geometry, no automatic chart changes. Status says dispatched, not success.
- Preview resets on context/action identity changes; existing non-review Ask unchanged. No new server transport, storage, permissions, costs or production deployment.
- 20 action approval logic assertions executed from retrieved Git source; 12 source contract checks passed. Full Node runner, TS compile, browser/device, actual chart action acceptance, API/RLS/FPS not run.
- Remaining: expanded action integration with contextual LLM, proposal drawing lifecycle/geometry, multi-chart, Canvas, verified runtime acceptance. COP-007 should prioritize real build and device QA before adding further feature breadth.
