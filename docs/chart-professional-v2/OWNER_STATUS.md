# VETO Chart Professional V2 — owner status / release gate
Updated 2026-11-26. Source of truth: PRODUCT_SPEC.md, FEATURE_INVENTORY.md, PROGRESS.md, ACCEPTANCE.md, NATIVE_PRIMARY_GATE.md.

- Owner entry: https://veto-chart-professional-review.pages.dev/veto-charts?lang=ru (one dedicated review host; Professional default; SVG default, explicitly selectable primary Canvas).
- Canonical published SHA 5e1f5d1c3be6ddade7b4aacc32b21f7ab29f5c34; deployment 6d30afc5-922b-478c-9e13-36b6965e1bdd succeeded 12:16:13 UTC. Same SHA e081ac3e-94de-4155-ab91-9b1c4044520f: 48+307+97+12=464 tests, successful build and publish. Duplicate deployment already completed; avoid further duplicates.
- Browser evidence on e081ac3e: 390x844 RU in-app focus 270->624->270 px, 40 bars; 1440x900 EN native browser fullscreen 440->660->440 px, 120 bars. Both retain actual Canvas node, no SVG duplicate and exact document width. BTC/1m extended RU 390x844: observed closed timestamp 1795695539999->1795695599999 in 36.163s, same Canvas/host, 40 bars, ready throughout endpoint observations, width 390. Real provider rollover proven for this one market/interval, not general sustained or reconnect proof.
- Earlier 961a30a7 (48ae75b2) browser receipts: BTC/30m native horizontal drawing stored locally, Replay hides and disables it; 320/1440 primary zoom and theme, no horizontal overflow. Other previous receipts in PROGRESS.md. Browser scripts are not physical Fold testing.

| Gate | Evidence state | Remaining acceptance |
|---|---|---|
| 00 | VERIFIED dedicated preview and published SHA | Preserve single owner URL |
| 01 | Inventory and baseline captured | Final feature-preservation check |
| 02 | Explicit primary Canvas, SVG fallback, real switching and closed-slice update receipts | Native parity and owner choice, SVG default |
| 03 | Chart-first candidate, desktop/mobile browser receipts | Owner visual acceptance and physical Fold |
| 04 | Verified market identity and catalog | Logos, provider discovery, search interaction coverage |
| 05 | Five terminal intervals; six extra research intervals previously verified on BTC/Hyperliquid; shared studies, renderer and presentation | Single terminal flow, all venues, history paging; extended research not trade-authorized |
| 06 | Mobile in-app focus and desktop native fullscreen verified on latest code; zoom/engine switching | Physical touch, gesture and all resolution parity |
| 07 | Nine research drawing tools, scoped storage, 16-study projection; actual horizontal drawing and Replay exclusion | Reload/restore, all edit/lock/drag/anchor tools, templates and cloud sync |
| 08 | Existing Clean/Smart/Pro plus shared research presets | Integrated renderer parity |
| 09 | Closed-bar analysis and canonical native evidence | Complete layer and interaction acceptance |
| 10 | Lens/Intelligence and scenario evidence routing | Unified inspection and object selection browser QA |
| 11 | Cockpit, scenario focus, structural drafts | Full lifecycle and risk/plan interactions |
| 12 | Foreground Watch, correction guards, local risk review | Account-bound Risk Firewall, durable server notifications and authenticated writes |
| 13 | Real BTC/1m closed-bar rollover without native remount; LIVE receipt freshness/reconnect guards | Sustained multi-venue feed, reconnect and forming-to-closed verification |
| 14 | Replay/Ask guard, exact cursor and observation provenance | Unified Memory, authenticated receipts and AI scope; full browser QA |
| 15 | Read-only comparison with independent navigation and causal linked cursor | Four-pane multi-venue interaction proof and renderer parity |
| 16 | Scoped responsive CSS published; 320/390/820/1440 scripted receipts across builds | Full 320–2560 matrix, dark/light, RU/EN, accessibility, sustained performance, physical Fold |
| 17 | RELEASE BLOCKED | All functional gates accepted, exact final build and explicit owner release |

The count of passed tests is not a completion percentage. Prioritize Gate 05 unified terminal flow and parity; do not expand unrelated features. No production merge/deploy, no live orders, no billing changes. Check current branch and canonical deployment before initiating another build.
