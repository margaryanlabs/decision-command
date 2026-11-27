# Final UI system acceptance — pending evidence
Owner baseline: preview 3aceb040 / 1effed564e2fa13c99775df8e689064e9561aa05.
Review parent: 8ab7516da9330f8a44570aab21724c1bdd332db4. Production HOLD. No SVG or calculation changes.
## Evidence classification
Source inspection is not browser acceptance. The baseline build passed 498 automated tests; those are not a receipt for the current branch. At inspection, preview 315e03e3 and all later-than-baseline previews checked remained queued. Local DNS to the published preview failed. No new screenshots or full runtime tests are available.
## Visual inventory
| Surface | Current evidence | Required runtime evidence |
|---|---|---|
| Chart Core | Owner-approved baseline | Desktop/Mobile/Fold geometry and viewport persistence |
| Asset Search | Controlled review picker, Crypto First, catalog receipts | Search, venue filters, favorites, source degradation, focus, keyboard |
| More | Exclusive menu and direct search route | Asset transition, outside, Escape, Back |
| Chart Settings | Fixed review overlay | No chart displacement, all controls, themes |
| Drawings | Presentation-only price formatter | Tick metadata, unchanged anchor, edit/save/undo |
| Indicators / Layers | Existing controls retained | All study controls, layer visibility |
| Multi-Chart / Export | Existing controls retained | 1/2/4 layouts, export actual result |
| Intelligence | Prior duplicate-action fixes | All tabs, exact evidence identity |
| Evidence Inspector | Exact object selection fix | Source identity and snapshot |
| Decisions / Challenge / Risk / Watch | Existing interfaces | Current source, complete scroll, no duplicate Watch |
| VETO LIVE | Existing interfaces | Fresh and degraded feeds, replay exclusion |
| Time Machine / Replay | Route fix and browser scenarios | Enter, cursor, return to current, no look-ahead |
| Decision Memory | Existing interface | Save/read, authenticated boundaries |
| RU/EN and dark/light | Existing theme and language controls | Every auxiliary surface and keyboard |
## Acceptance gates
Original PRODUCT_SPEC gates 00–17 remain authoritative. This inventory is not owner sign-off. Android Back, native IME, server authorization, performance, screenshots and final browser acceptance remain open. Do not spend additional resources or deploy production without owner authorization.

## P1 visual alignment (source changes; runtime not accepted)
Review-only CSS aligns the Decision Cockpit, embedded challenge readout, Risk Budget, Watch and Evidence Inspector to the existing terminal theme. Removed decorative non-semantic accent colors in those specific surfaces; preserved market-state semantics and source warnings. Added Russian Decision Cockpit title and browser screenshot scenarios for visible decision surfaces. Challenge screenshot requires actual admissible evidence; absence is not a pass. No plot or analytics changes. Browser/Light/Dark/native Fold proof remains pending.

## P1 remaining surfaces (source changes only)
Aligned LIVE (Hyperliquid and Binance panels), Time Machine, Replay controls, Memory surfaces and More to existing theme tokens inside the Chart review boundary. Preserved explicit provider status, data receipts, buy/sell direction and replay behavior. Added a LIVE capture step to the browser suite; no actual screenshot produced. The current build queue remains unresolved; stop further decorative changes until browser verification of accumulated changes. Android Back, full memory interaction receipts, exact device/IME checks and Gate 00–17 remain open.
