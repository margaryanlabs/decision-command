# VETO Chart Professional V2 — product contract
Baseline: 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553 (restored production).
Scope: Chart / Trade only. No production deployment until explicit owner acceptance; no changes to Scalp, Invest, Portfolio, Global Markets, Eye, AI platform, HELIX, billing, account, legacy Intelligence, database boundaries, live orders or production infrastructure.
Rejected build backup: backup/chart-professional-rejected-live-20261125. Reuse useful engineering only after individual validation; never wholesale cherry-pick.

## Product intent
Automatic, evidence-backed technical analysis is the natural state of VETO, not a giant mandatory Auto Analyze button. Clean = manual price/volume/drawings, Smart = key structure and levels, Pro = expanded verified layers. Keep current mode semantics and preferences. Optional Deep Analysis belongs inside Intelligence. Recompute on admissible data, do not invent predictions, prices or confidence. Every meaningful analytical object can be selected, explained, located on chart and traced to the exact source, instrument, interval, timestamp and confirmation state. Preserve original algorithms and guardrails; any semantic change needs separate rationale and tests.
One coherent chart engine and workspace across supported intervals. No separate seconds chart, no fake equity quotes or derivative substitution. Explicit unsupported/delayed/stale states. Preserve scenario, drawing and viewport identity; never reset on cosmetic interaction. Replay must not see future data.
Preserve all current Chart features: Clean/Smart/Pro, swing/trend/levels/structure toggles, EMA/Fibonacci, AutoCharts, Lens, NOW, Intelligence tabs Overview/Structure/Scenarios/Evidence/Ask, Decision Cockpit, Scenario Focus/Lab/Watch, Risk Budget, LIVE, CVD/liquidity/trades/book/derivatives, Decision Chain/Passport, Market Radar, Memory, Replay/Time Machine, indicators, drawings, alerts, comparison, workspace, Paper bridge and existing account boundary. Inventory exact source and runtime behavior before migration; no deletion or replacement by placeholders.
## Visual direction
Obsidian #0A0A0C, Burgundy #681A2B, White #F5F5F6; neutral graphite/gray; no purple/pink/orange/yellow UI accents, random gradients or full burgundy backgrounds. Official instrument logos retain original colors. Red/green market semantics only. Dark + Light; RU/EN complete. Compact chart-first layout, restrained typography, desktop resizable dock, mobile peek/half/full sheet, tablet and folded/unfolded Fold 5. No page jumps, collisions, hidden overflow masking or duplicate controls.
Signature interactions: preserve existing selected-level glow and improve subtle precision; focus ring, related scenario level highlight, object inspector, confirmation pulse, controlled panel transitions, reduced-motion support. Effects are meaningful and temporary, not decoration; no invented future price paths.
Search: canonical instrument identity, names, logos, venue, actual asset class vs linked derivative, recent/favorites, keyboard + touch, readable filters, verified availability. Timeframe menu grouped seconds/minutes/hours/days/weeks/months, favorites, only provider-supported or correctly aggregated data. One engine. LIVE is market context, not a duplicate Scalp.
Scenarios: immutable source snapshot and separate state transitions; confirmation/invalidation, evidence, risk, follow and save. Local watch explicitly labeled while terminal open; background monitoring separate and never claimed until implemented. Unified notification feed, deduped events and meaningful deep links. Ask bound to selected chart context; memory preserves evidence and actual outcomes.

## Ordered owner gates (one at a time)
00. Real preview infrastructure, exact commit receipt, browser verification, no production deployment.
01. Complete feature preservation inventory and baseline browser capture.
02. Renderer comparison on same real recorded data (existing SVG vs Lightweight Charts vs KLineChart as warranted); measure performance and overlay/drawing parity before selecting. No predetermined library decision.
03. Chart-first desktop/mobile/fold layout and approved visual interactions.
04. Search, logos, asset identities.
05. Real data and unified intervals.
06. Controls, fullscreen and gestures.
07. Drawing tools, indicators and templates.
08. Clean/Smart/Pro.
09. Automatic analysis orchestration (no redundant giant button).
10. Intelligence/Lens/Evidence.
11. Decision Cockpit and scenarios.
12. Scenario Watch, notifications and risk.
13. VETO LIVE.
14. Memory, Replay, Ask.
15. Comparison and multi-chart.
16. Device, theme, language, accessibility and performance polish.
17. Final integrated browser acceptance, then explicit owner release.

Each gate: exact scope and existing feature map; commit in isolated branch; tests plus working browser interaction; verified clickable HTTPS preview of actual app (not separate mock HTML or stale bundle); exact SHA and limitations; user approves before next gate. No paid resources without explicit approval. No skipped safety tests. Do not claim live/complete from a build or source check alone. Browser checks: 320/360/375/390/430/600/700/820/1024/1280/1440/1920/2560, portrait/landscape and Fold, RU/EN, dark/light; target 60fps on capable devices, report actual measurements not promises. 
