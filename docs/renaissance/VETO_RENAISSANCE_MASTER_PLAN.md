# VETO RENAISSANCE — Definitive Master Plan
Version 1.0 — 2026-12-07. Owner-directed planning baseline. This is a design/implementation contract, not a declaration of release readiness. Existing D001–D100 and R101–R120 are preserved; overlapping IDs are linked rather than double-counted as engineering work. Any legacy task wording conflicting with this version is superseded only explicitly (D082 globe, D046 view names). No silent scope changes.

## 0. Starting evidence and gates
Repository margaryanlabs/decision-command. Read-only inspection 2026-12-07:
- main 5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05.
- Genesis PR #1059 open, head 7b5918e2a0b9f9ef20cdfaf9d5d814fb583d8bad, QA service veto-genesis-ii-qa deploy dep-dc9u1cl9el5s73fjvblg live 2026-12-05.
- PR #983 open head 049de130704b395023df4df2d88b74418593a82f; #984 open head 8fd9ff33c6e6b806fe3ed12fba5dbb392c2acea5.
- Render veto-charts-live dep-dcaaieuk1f9s739b4hf0 and mobile-pwa-preview dep-dcaaigek1f9s739b4o3g both live at a55aedcd1a0ba34819e1610ac0ca2a1315ada710 since 2026-12-06. Custom-domain routing and actual authenticated device behavior still need verification.
- Compare service SHA...Genesis: diverged; Genesis ahead 30, behind 866; common ancestor 15043c3beb3490b5caab76ca5383f3e38e3afa3e. Do NOT blanket merge, reset, overwrite, or use main blindly. Documentation branch anchored at live-service SHA only; not chosen integration base.
- Existing sources include scenario overlay/layout and comparison, docs/ops/global-qre-owner-acceptance-ledger-20261203.md, docs/veto-ai/GLOBAL_QRE_ACCEPTANCE_TRACEABILITY_20261204.md, mobile/MASTER-PLAN-ADDENDUM.md. Source presence ≠ functionality or deployment.
- First work: reconcile trees, QRE and exact routes, existing design and runtime, produce feature matrix with source path/commit, status, test, target action. Verify production custom domain and auth. Choose integration branch and one existing isolated QA service only after reconciliation. No production merge/deploy, no paid infrastructure additions, no live trading changes.

## 1. Product and scope lock
VETO Financial Intelligence Operating System; Every decision needs evidence. Four commercial lines: VETO AI (Understand), VETO Terminal (Investigate; Charts remains graph capability), VETO ATLAS (Observe; Global Observation), HELIX Private (Engineer/Execute; Algorithmic Intelligence & Quantitative Trading). Today is common start, not fifth product. CoPilot, Decision Center, Evidence, Intelligence Library and Financial Memory are shared abilities, not competing apps. CORE, LABS, NEXT retained. EYE/Global/Radars/Observer/SENTINEL migrate to ATLAS/context and risk; old globe removed from public product and landing, no new globe. Invest/Portfolio/Bots/Sculpt/Community freeze public UI and preserve code/data; HELIX capital/positions unaffected. No sounds. No fake metrics, live claims, buttons, sources, monitoring or promised returns.
Phase I = Global Design System & Professional Product Experience: design, working UI, reuse and integration of available verified engines, responsive behavior, tests, QA, owner acceptance. New engine science/data adapters/real execution/billing changes beyond verified baseline gated to separately discussed Phase II+; unavailable functions explicit, not simulated as production. Phase II+ direction: data/evidence/reasoning/observation quality; HELIX research/validation; separately governed paper and live execution. Do not start later stages without agreement. Existing functioning capabilities must not be degraded or silently deferred.

## 2. Design and devices
Obsidian/Burgundy retained, not alternative AETHER blue. Monumental Genesis marketing, quiet editorial AI/Today, precise Terminal, structured ATLAS, monochrome engineering HELIX. Palette #0A0A0C #151519 #29292F #8E9098 #F5F5F6 #681A2B; accessible text/market up/down/risk independent of brand; avoid low contrast burgundy text. Typography neutral sans and original wordmark, tabular numbers, semantic heading, 4/8 spacing, compact panels, no pink neon. Dark/Light/System in app; dark marketing. Desktop header 48–56px, chart toolbar 36–44px, drawing rail 40–48px, mobile header 48–56px, navigation 56–64px plus safe area, hit areas 44–48px, right dock 340–480px adjustable. Targets not fixed breakpoints. CSS container/media query with available width, safe area, dynamic viewport, visual keyboard, touch/mouse; 320/360/390/430/768/1024/1280/1440/1920+ widths tested. iPhone Safari incl narrow, Android Chrome, Fold 5 cover and inner real state, tablet portrait/landscape, desktop/laptop, installed PWA. One engine and state source, no divergent UI versions. Weak devices: static/reduced-motion fallback, cap animation/stream work, no sounds. Focus/keyboard access, semantic ARIA, contrast and text scaling; light theme acceptance separate.

## 3. Public Genesis — exact 16 chapters
1 Genesis of Intelligence — monumental logo, original mark, titanium trajectories, one burgundy signal, Every decision needs evidence, Explore VETO, Launch VETO. Immediate content; progressive reveal, not blocking.
2 Intelligence in Action — historical chart, range selected, right CoPilot opens, explanation, evidence focus, conditional map, decision saved to Today in labeled demo. Stop autoplay on touch; replay/reset; no registration required for demo.
3 Meet VETO AI — independent welcome composer, prompts, limited genuine guest requests only if protected/affordable; otherwise interactive labeled demo. Continue retains context.
4 Beyond the Answer — claim→source→time→chart→uncertainty.
5 From Hypothesis to Decision — scenario and lifecycle, not future candles.
6 The World in Context — ATLAS stream plus Connections, no globe.
7 Your Financial World — Today personalized changes.
8 HELIX Private — algorithmic intelligence visual, no claims.
9 Strategy Foundry — versioned research and Passport.
10 The Science of Execution — Backtest→Validation→Paper→Risk Gate→Authorized Live→Ledger, stop at denied gate.
11 Built Differently — CORE explorable capabilities.
12 Inside the Intelligence — LABS verified research/methodology.
13 Intelligence Everywhere — iPhone/Android/Fold/Tablet/Desktop/PWA interactive responsive preview.
14 Beyond Today — NEXT future, no false release dates.
15 Membership — clear entitlements and genuine limits.
16 Enter VETO — final CTA, Welcome terms conditional on verified backend.
Desktop top menu Products (AI/Terminal/ATLAS/HELIX), Technology (CORE/LABS/NEXT/methodology), Research, Pricing, language, Sign in/Launch. Mobile full-screen menu, accessible close/back. Hero 0–1400ms layered reveal, chart demo several seconds and user controlled; data scenes only animate when visible. Marketing routes logical / /ai /terminal /atlas /helix /technology /labs /next /research /methodology /learn /pricing; actual routes after audit, preserve old /charts aliases; private routes noindex. Semantic SSR/prerender and HTML, performance, EN/RU hreflang/canonical, sitemap, structured data only accurate, OG, original research with dates/author/source/methodology/corrections. No mass AI SEO, no ranking promises. Existing domain stays; no new infrastructure without approval.

## 4. Application and Today
Global desktop nav Today/Terminal/AI/ATLAS/HELIX + Library, search, alerts, account. Mobile global five tabs, Library/account via header/profile and contextual links, terminal/ATLAS/HELIX replace bottom bar with local nav, explicit back/product switch. No double nav. First login Today unless product deep link; continue latest work accessible. Today shows Market Pulse (selected supported markets, freshness), What Changed, Since Last Visit, active decisions, Watch, upcoming events, Continue Research, gated HELIX status, Ask VETO. Desktop market strip + left briefing/right personal work, Fold two panes if readable, phone vertical prioritized. New user empty states and optional watch onboarding; no invented capital or alerts. Today is personalized, not general news dump. Real timestamps, source dates, notification controls.

## 5. Terminal
Desktop top instrument/venue/timeframe/price, type/indicators/profile/layers/layout/replay/undo/focus, left drawing rail, chart canvas, right adjustable contextual Inspector tabs Intel/Decisions/LIVE/CoPilot, status bar data freshness/UTC/Auto/Latest. Mobile compact instrument + tools, chart fills viewport, bottom Chart/Intel/Decisions/LIVE/Tools only, full pages for analytical tabs (no forced peek/half/full for Intel/Decisions). Focus hides global/local nav, resizes canvas, supports browser fullscreen only where available; restore exact state. iPhone/PWA safe-area fallback, Android Back, orientation and Fold continuity.
Existing chart engine retained. Stable candles and volume, precision tick formatting, correct axes/time zone, Auto/Manual/Fit/Latest, reset on double tap axis, overlays excluded from autoscale unless intentional, no stale old 8H route. Asset search desktop modal/mobile screen, favorites/recent/categories, venue/market/entitlement and data status. Single timeframe selector all products, aggregate unsupported intervals only validly. Indicators/settings, accessible keyboard/mouse/touch; no duplicate chart engine.
Price = candles/volume/user drawings and selected indicators; Structure adds levels/confirmed vs provisional HH HL LH LL and evidence; Research adds scenarios/risk/ATLAS/evidence/authorized HELIX layers. Profiles not tariffs. Persist drawings and choices. Layer Manager with source, toggles, ordering, hide all AI layers, label clustering. User drawings grouped cursor/lines/channels/Fibonacci/shapes/measure/positions/text/magnet/lock/hide/Object Manager; touch selection vs pan vs drawing arbitration, hit targets, edit handles, undo/redo, mouse shortcuts. Candle Inspector OHLCV and closed/open, source/time, no overlap.
Multi-chart Desktop single/2H/2V/4, independent pane state and optional sync; phone Chart Spaces (saved charts, full canvas one at time), landscape dual if space, Fold chart+chart/intel/decision/evidence/CoPilot, tablet adaptive. Exact restore on fold/unfold/back. LIVE instrument stream with pause/filter/backpressure/reconnect/last update/real vs delayed vs stale. Tools includes watchlist, time machine, layer/object manager, evidence/library, layouts/settings; Radars go ATLAS, LABS public. Replay historical cursor, no future candles in context, separate live/replay status; point-in-time external data only if supported.
Scenario Map: existing scenario components are candidates, inspect domain chart-scenarios/overlay-layout/watch/comparison first. Render typed actual price/time anchors, A confirmation, B unresolved, C invalidation, horizon/status/conditions; no future candlesticks or made-up probabilities, user toggles and inspect, exact Locate on Chart, no look-ahead. Evidence pins on exact timestamp, Event overlay on time axis, Risk/Memory/HELIX overlays only genuine permitted records. Contextual Inspector defaults overview, reacts to candle/level/range/drawing/indicator/event/decision/strategy; Follow/Pin/Independent; no old response relabeling. Context Lens selection passes structured values, not just screenshot; user confirms chart edits and saved conditions. Intel Overview/Structure/Context/Risk/Evidence/Ask; Decisions Scenarios/Validation/Risk & Invalidation/Observation/Evidence/History; mobile standalone screens and back retains chart.

## 6. Shared intelligence contracts
One account-scoped identity/authorization. Reuse existing domain types first, don't invent parallel storage. Logical context snapshot includes instrument canonical ID, venue/market/source, timeframe, chart pane, time range/selected object, data timestamp/closed status, mode live/replay and as-of cutoff, associated decision/evidence/event/research/strategy version, permissions. Each request freezes snapshot; Follow updates future requests only. Evidence record: claim, source URL/identifier, event time/publication time/retrieval time, data version, calculation, missingness/verification, supported vs contradicted; link chart exact target or honest unavailable. Decision ID shared across products; thesis, conditions as typed predicates, scope, horizon, invalidation, evidence, versions, state ACTIVE WAITING CHALLENGED CONFIRMED INVALIDATED EXPIRED INSUFFICIENT (map existing exact enums), monitor state/last check; append history, not retroactively overwrite. One Decision Center with filters from Terminal; Today updates and Library history. Confirm user-generated predicates and monitoring rights. No background observation claims if worker/permissions unavailable.
VETO AI natural conversational financial intelligence. Ask/Investigate/Challenge auto or explicit, native→hybrid→external routing only supported providers, no model logo clutter. Fact/interpretation/hypothesis separation, sources/limits, concise or deep as asked, followups grounded, calculations deterministic, model outputs validated. Desktop history + conversation + optional inspector/research document; phone history/full dialogue, keyboard-safe composer, draft, stream/stop/retry, attachments/mic only if working, Fold list/chat or chat/research. Research Workspace saves docs, tables, evidence, version/history. CoPilot present Today, Terminal, ATLAS, Decisions, Library, HELIX research: dock desktop, Quick Ask/Inspector/Full Research phone, direct full, Fold split. Never a second AI or authority to place real orders.

## 7. ATLAS Global Observation (no globe)
Desktop left topics/watch, center chronological intelligence stories/priority briefing, right selected event Connections/evidence/CoPilot. Phone Stream/Connections/Watch/Alerts local bar, detail page, ask in event context; Fold stream + detail/graph. Global Relationship Graph replaces old globe: nodes assets/events/entities/metrics, edges type (documented link, observed statistical relation, hypothesis), source, period, freshness, direction only where justified, expand/collapse, accessible list fallback. No fabricated causality. Event fields occurred/published/retrieved/updated, source, importance, related markets, possible mechanism, evidence, uncertainty, follow/alert. Merge EYE/Global/Radars into stories/observations without duplicate feeds; macro, rates, FX, equities, crypto, energy, systemic risk coverage per actual sources. Watch user-selected assets/topics/conditions; Alerts frequency, permission, dedup, read/dismiss, actual monitoring availability. No claim that all 68 historical global sections preserved until mapping complete. SENTINEL risk in context; ATLAS data infrastructure remains internal layer distinct from product brand.

## 8. HELIX Private — strategic algo division
Separate public page: Genesis, Strategy Universe, Regimes, Research Engine, Foundry/Passport, Backtest, Validation, Paper, Risk Firewall, Execution, Ledger, membership. Guest methodology/verified historical/demo, registered Private Preview useful read-only, research/paper/live entitlements distinct, paid membership never grants real execution by itself. No misleading returns. Preserve existing code and access/worker safety. Desktop left nav, top unmistakable Research/Backtest/Paper/Live environment and entitlement, Command Center metrics only real, chart/data grid/risk/ledger. Mobile Overview/Strategy/Execution/Risk/More, monitor/control only permitted, no complex model building forced; Fold chart + risk/research/ledger.
Spaces: Command Center, Strategy Foundry, Strategy Universe, Research Lab, Research Passport, Backtest Studio, Validation Lab, Market Regimes, Paper Trading, Live Execution, Risk Firewall, Capital & Exposure, Positions, Performance Intelligence, Execution Ledger, Exchanges, Settings.
Foundry versioned strategy model, universe, parameters, hypothesis, regime, data, constraints, test references, status. Passport dataset/version/hash where available, model/parameters, sample split, costs/slippage, limitations, robustness, paper, authorization. Backtest real equity vs benchmark, drawdown, net return, Sharpe assumptions, trade count, costs, profit factor, dataset/period/parameters; no fictional metrics. Validation OOS/walk-forward/stress/sensitivity, no leakage or overfit claims without tests; unavailable methods shown honestly. Strategy lifecycle Research→Backtest→Validation→Paper→Readiness→Authorized Live→Review. Separate environments, accounts, ledgers, permissions; independent deterministic risk gate and execution, no LLM direct orders. Order lifecycle Signal→Validation→Intent→Risk→Gateway→Fill/Reconciliation→Ledger; denied/unknown/pending/partial states. Risk limits, exposure, data/venue status, pause new intents vs cancel orders vs close positions distinct. Phase I does not enable real trading, change keys, limits, workers, billing, account balances or execution authorization. New execution requires separately approved audit and operational readiness. Read-only status requires actual authenticated runtime evidence.

## 9. Library, Account, Auth, membership
Library: search, filters, categories Research/Conversations/Decision Journal/Evidence Archive/Chart Spaces/Observation History/Financial Memory/authorized HELIX Research, cross-product links, export/delete/permissions; desktop categories/list/detail, Fold list/detail, phone standalone list/detail. Account: profile, language/theme, sessions, security/privacy, notifications, membership/credits/usage/billing/support/data controls. Existing auth OAuth/email only verified, return to intended route, error/expired state and recovery. Welcome 7 days 100 credits then FREE if existing entitlement rules verified; FREE 50, PLUS 3000 $19, PRO 9000 $49, RESEARCH 35000 $199, HELIX separate. No fake billing, no newly activated payment or real capital. Library and app private data account-scoped.

## 10. Engineering order and acceptance
A audit/reconcile (D001–010), then B design tokens/shell (D011–020), C Genesis/public/SEO (D021–040 plus R119), D terminal desktop/mobile/state/overlays (D041–070 R104–106), E AI/CoPilot/Decision Center/Library continuity (D071–080 R107–108 R117–120), F Today/ATLAS (R101–103, R109–111 D081–086), G HELIX UX and existing safe integration (D087–090 R112–116), H auth/account/membership/freeze and whole product QA (D091–100). Dependencies may implement shared contracts earlier; no stage II until owner approves phase I.
Each tranche: inspect paths and diff, feature branch from reconciled base, small reviewable commits, tests (unit, integration, build, browser), update register and evidence, exact SHA/PR, no fake success. CI failures report independently. Tests: chart OHLCV/axes/scale/timeframe/gestures/undo/resize/fold/restore, scope and stale/replay, scenario conditions and exact links, request snapshots/race, evidence/source timestamps, auth isolation, entitlements, HELIX environment/read-only/no accidental execution, accessibility, localization, SEO, offline cache, screenshot comparisons. Real devices Fold 5 outer+inner, iPhone Safari, Android Chrome, PWA, tablet, laptop desktop, dark and light; simulated browser sizes supplement not substitute. One existing QA deploy after integration approval, no production or paid resource changes. Owner acceptance per actual build and all critical paths. Only after all Phase I scoped items pass and owner accepts write “ЭТАП I ЗАВЕРШЁН. ПРИСТУПАЕМ К ЭТАПУ II” (and release separately authorized). No pretending that code, test, deploy and acceptance are interchangeable.
Statuses per row: PLANNED / PARTIAL / IMPLEMENTED / INTEGRATED / TESTED / QA_DEPLOYED / ACCEPTED / BLOCKED / SUPERSEDED (explicit replacement only). Every report shows all 120 IDs, code/integration/tests/deploy/acceptance, blockers, PR/SHA. Current 0/120 ACCEPTED; D001 partial read-only reconciliation; other phase I tasks planned, existing historical work not reset. D082 replaced by R111, remains traceability row; no double-counting overlapping IDs for engineering. Phase I completion denominator means requirements accepted, not unique new features. If a required new engine is missing, report blocker or get explicit scope decision, do not mark mock as accepted.

## 11. Permanent register (120 requirement IDs)
| ID | Requirement / acceptance intent | Status | Evidence |
|---|---|---|---|
| D001 | Repository Audit: сверить main, production, Genesis, Mobile, CoPilot, AI, EYE, HELIX, QRE; определить интеграционный base через diff и функциональную матрицу. | PARTIAL | Read-only metadata, service SHA, compare; full audit pending |
| D002 | Route Audit: инвентаризация public/app/mobile/legacy маршрутов, redirects, auth guards, deep links. | PLANNED | — |
| D003 | Landing Audit: сохранить оригинальный логотип, approved Genesis, уникальные сцены и реальные функции. | PLANNED | — |
| D004 | Chart Engine Audit: движок, серии OHLCV, источники, оси, autoscale, overlay, drawings, replay, state. | PLANNED | — |
| D005 | Mobile/PWA Audit: отдельная mobile сборка, pinned/copilot/global source, перенос функций без fork UX. | PLANNED | — |
| D006 | AI/CoPilot Audit: маршрутизация, модели, контекст, evidence, память, чаты, права, режимы. | PLANNED | — |
| D007 | EYE/Global/ATLAS Audit: данные, наблюдения, истории, radars, 68 секций/QRE-001–060; сопоставить и не терять возможности. | PLANNED | — |
| D008 | HELIX/Cabinet Audit: Research/Paper/Live, workers, риск, access, платежи, профиль, ledger. | PLANNED | — |
| D009 | Component Audit: карта reuse/refactor/new/freeze с путями, тестами и владельцами. | PLANNED | — |
| D010 | Global Quality Recovery Mapping: все прежние дефекты и acceptance критерии трассируются до задач. | PLANNED | — |
| D011 | Color Tokens: Obsidian #0A0A0C, Carbon #151519, Graphite #29292F, Titanium #8E9098, Platinum #F5F5F6, Burgundy #681A2B; отдельные семантические цвета. | PLANNED | — |
| D012 | Typography: оригинальный wordmark, компактные финансовые числа, табличные цифры, EN/RU. | PLANNED | — |
| D013 | Spacing & Grid: 4/8 px система, плотность terminal vs editorial, responsive containers. | PLANNED | — |
| D014 | Component Library: buttons, inputs, dropdowns, dialogs, drawers, panels, tables, charts, skeletons, empty/error/stale states. | PLANNED | — |
| D015 | Dark Theme: полноценные токены, оси, слои, состояния. | PLANNED | — |
| D016 | Light Theme: самостоятельные контрастные токены, графики, popovers и таблицы. | PLANNED | — |
| D017 | Icon System: единый набор, понятные названия, accessible labels. | PLANNED | — |
| D018 | Animation System: Genesis Field, Pulse, Evidence Focus, Context Attach, Scenario Reveal, Connection Flow, Risk Gate, responsive transitions; reduced-motion, без звуков. | PLANNED | — |
| D019 | Responsive Engine: 320–1920+ CSS px, capability/container based, fold/landscape/tablet/safe areas/keyboard. | PLANNED | — |
| D020 | Global Navigation: Today/Terminal/AI/ATLAS/HELIX; Account/Library/search/alerts; только одна mobile нижняя панель. | PLANNED | — |
| D021 | Genesis Hero: оригинальный logo, monumental typography, Every decision needs evidence, Explore VETO и Launch VETO. | PLANNED | — |
| D022 | Intelligence Field: титановые траектории, burgundy pulse, легкий fallback, без тяжелой заставки. | PLANNED | — |
| D023 | Desktop Navigation: Products, Technology, Research, Pricing, Launch; accessible mega-menu. | PLANNED | — |
| D024 | Mobile Navigation: полноэкранное меню, язык, вход, запуск, Back. | PLANNED | — |
| D025 | Interactive AI: живой composer, bounded guest access или явно обозначенное interactive demo. | PLANNED | — |
| D026 | Interactive Charts: полноценный исторический chart с выбором, осями, pan/zoom. | PLANNED | — |
| D027 | CoPilot & Evidence: range selection→CoPilot→evidence→conditional map→decision→Today; demo не смешивается с live. | PLANNED | — |
| D028 | ATLAS Scene: stream и evidence-backed Connections без глобуса. | PLANNED | — |
| D029 | HELIX Scenes: Algo Trading, Foundry, Passport, backtest, Paper, risk gate, authorized live; без вымышленной доходности. | PLANNED | — |
| D030 | CORE/LABS/NEXT/Mobile/Pricing: сохранить все главы, финальную CTA и адаптивные демонстрации. | PLANNED | — |
| D031 | AI Product Page: value, demo, methodology, CTA. | PLANNED | — |
| D032 | Terminal Product Page: interactive chart, context, decisions, replay, devices. | PLANNED | — |
| D033 | ATLAS Product Page: Global Observation, stream, connections, watch, alerts. | PLANNED | — |
| D034 | HELIX Product Page: public→preview→access; research/algorithmic lifecycle. | PLANNED | — |
| D035 | CORE/LABS/NEXT Pages: реальные capabilities, verified research, frozen future products. | PLANNED | — |
| D036 | Pricing: FREE $0/50, PLUS $19/3000, PRO $49/9000, RESEARCH $199/35000; HELIX separate; claims gated. | PLANNED | — |
| D037 | Research & Methodology: индексируемые оригинальные статьи, authors, source dates, corrections, limitations. | PLANNED | — |
| D038 | Metadata/Canonical/Hreflang: EN/RU, title, description, Open Graph, internal links. | PLANNED | — |
| D039 | Sitemap/Robots/Social Cards: public indexable only; private/QA noindex, real redirects. | PLANNED | — |
| D040 | Performance & SEO: semantic HTML, SSR/prerender per existing stack, lazy load, CWV targets LCP≤2.5s INP≤200ms CLS≤0.1 at p75 when field data exists; no SEO spam. | PLANNED | — |
| D041 | Global Header: compact, product switching, search/alerts/account. | PLANNED | — |
| D042 | Instrument Toolbar: symbol/venue/type, unified timeframe, chart type, indicators, profile/layers/layout/replay/focus. | PLANNED | — |
| D043 | Drawing Toolbar: grouped tools, favorites, object selection, style, lock/hide/delete, undo/redo. | PLANNED | — |
| D044 | Chart Workspace: stable OHLCV, precise axes, autoscale/manual/fit/latest, time zone, crosshair, volume panes, label priority. | PLANNED | — |
| D045 | Resizable Intelligence Workspace: dock/collapse/expand, chart resizes, no overlap; Inspector follows selection or pinned context. | PLANNED | — |
| D046 | Clean/Smart/Pro migration: map to Price/Structure/Research, preserve user drawings and settings. | PLANNED | — |
| D047 | Multi-Chart: 1/2 horizontal/2 vertical/4, active pane, optional sync, independent state. | PLANNED | — |
| D048 | Candle Inspector: OHLCV, closed/open, exact source/time, compact positioning. | PLANNED | — |
| D049 | Focus/Fullscreen: viewport fill, no duplicate nav, exit restores layout, browser fallback. | PLANNED | — |
| D050 | Chart State Preservation: symbol, venue, timeframe, scale, drawings, selected object, replay, pane, settings. | PLANNED | — |
| D051 | Native Mobile Shell: chart fills dynamic viewport, no gray empty areas, real mobile navigation. | PLANNED | — |
| D052 | Single Bottom Navigation: Chart/Intel/Decisions/LIVE/Tools replaces global nav; exit to global. | PLANNED | — |
| D053 | Asset/Timeframe Selectors: full search, favorites/recent, supported intervals, no old 8H UI. | PLANNED | — |
| D054 | Mobile Drawing: hide rail by default; favorites, full picker, hit targets, edit handles, cancel. | PLANNED | — |
| D055 | Touch/Mouse/Keyboard: pan, pinch, long press, scale axes, selection vs drawing arbitration; accessible fallbacks. | PLANNED | — |
| D056 | Adaptive Multi-Chart: phone Chart Spaces, landscape dual if fits, tablet/Fold up to supported layouts. | PLANNED | — |
| D057 | Fold Dual Workspace: chart+chart/Intel/Decisions/CoPilot/Evidence; fold/unfold continuity. | PLANNED | — |
| D058 | PWA Safe Areas: standalone, manifest, icons, install, update, no authenticated stale cache leaks. | PLANNED | — |
| D059 | Keyboard/Orientation: viewport, safe area, browser Back, focus restoration, state persistence. | PLANNED | — |
| D060 | Mobile Focus: maximize chart with correct canvas resize, exit restores exact state. | PLANNED | — |
| D061 | Overview: first conclusion, freshness, missing data, regime, what changed. | PLANNED | — |
| D062 | Market Structure: confirmed vs provisional HH/HL/LH/LL, trend/range, key levels, volume and explainable calculations. | PLANNED | — |
| D063 | Global Context: relevant ATLAS events/related instruments, distinguish correlation and hypothesis. | PLANNED | — |
| D064 | Evidence Inspector: source/time/provenance/claim, Locate on Chart exact target, open source, discuss, missing state. | PLANNED | — |
| D065 | Decisions Overview: shared decision ID, filtered current market view, global center; no duplicate stores. | PLANNED | — |
| D066 | Scenario Map Overlay: real price/time anchored conditional zones, A/B/C toggle, no fabricated future candles, missing levels not invented. | PLANNED | — |
| D067 | Validation & Risk: typed conditions, confirmation/invalidation, unknown data, horizon, history. | PLANNED | — |
| D068 | Observation & Memory: monitoring status/last check/permissions, versioned records, actual notifications only if working. | PLANNED | — |
| D069 | LIVE Workspace: asset-scoped stream, pause/filter/reconnect/delay/last update; replay isolated. | PLANNED | — |
| D070 | Tools/Time Machine/Replay: Watchlist, Layer/Object Manager, Chart Spaces, Library, Settings, historical controls; no look-ahead claims. | PLANNED | — |
| D071 | AI Desktop: history, central conversation, optional research inspector, adjustable split. | PLANNED | — |
| D072 | AI Mobile: full chat, history route, keyboard-safe composer, drafts, deep links. | PLANNED | — |
| D073 | Welcome Experience: own pulse and relevant prompts, first turn transitions to conversation. | PLANNED | — |
| D074 | Composer: attachments/context, stop/retry, input validation, capability-gated mic, no blank areas. | PLANNED | — |
| D075 | Conversation History: account scoped, rename/search/delete, resume context, permission checks. | PLANNED | — |
| D076 | Rich Responses: natural conversation, tables/charts/evidence/decision/research blocks, safe markdown, uncertainty. | PLANNED | — |
| D077 | Intelligence Pulse: idle/thinking/streaming/complete/error with reduced motion, no fake progress. | PLANNED | — |
| D078 | Desktop CoPilot: right dock, collapse/expand/pin, current context chips, independent conversation. | PLANNED | — |
| D079 | Mobile CoPilot: Quick Ask/Inspector/Full Research, direct full button, Fold split, no duplicate nav. | PLANNED | — |
| D080 | Context Lens & Continuity: candle/level/range/object/indicator/event/decision/strategy context, Follow/Pin/Independent, snapshot per request. | PLANNED | — |
| D081 | ATLAS Shell: Stream/Connections/Watch/Alerts, desktop sidebar/context, responsive navigation. | PLANNED | — |
| D082 | Compact Globe (superseded by R111): remove globe publicly; no replacement globe, preserve code only. | SUPERSEDED → R111 | Owner-approved no globe direction |
| D083 | Intelligence Stream: briefing, pinned priority events, developing stories, dedup and timestamps. | PLANNED | — |
| D084 | Event Details: factual event, source, impact as hypothesis, linked assets, history, Discuss/Follow. | PLANNED | — |
| D085 | Watch & Alerts: topic/asset/condition subscriptions, frequency, read/dismiss, real status. | PLANNED | — |
| D086 | ATLAS Responsive: phone one view, Fold/tablet dual, Desktop three regions; no globe. | PLANNED | — |
| D087 | HELIX Public: separate premium algo landing and clear public/preview/paid access. | PLANNED | — |
| D088 | HELIX Preview: useful historical/demo read-only, real capabilities and limitations. | PLANNED | — |
| D089 | HELIX Algo Trading Workspace: Command Center, Foundry, Universe, Research, Backtest, Validation, Paper, Live, Risk, Capital, Performance, Ledger, Exchanges, Settings. | PLANNED | — |
| D090 | HELIX Responsive: desktop research workstation, phone monitoring/control, fold split; visible environment/access. | PLANNED | — |
| D091 | Personal Cabinet: account, profile, preferences, language/theme, credit history, sessions/privacy. | PLANNED | — |
| D092 | Financial Library: research/conversations/decisions/evidence/chart spaces/watch/history/memory/authorized HELIX; export/delete. | PLANNED | — |
| D093 | Authentication: existing verified OAuth/email, no fake success, deep-link return, session safety. | PLANNED | — |
| D094 | Onboarding: Today default, selected product deep link, 7 days/100 credits Welcome then FREE, eligibility verified. | PLANNED | — |
| D095 | Membership & Credits: plan matrix, usage, renewal, errors, paywall; no billing activation without approval. | PLANNED | — |
| D096 | Product Freeze: Invest/Portfolio/Bots/Sculpt/Community and legacy Globe routes hidden, no source/data deletion. | PLANNED | — |
| D097 | Accessibility & Compatibility: keyboard, focus, screen reader labels, contrast, reduced motion, error/loading/offline. | PLANNED | — |
| D098 | Global Regression: unit/integration/build/E2E, screenshot evidence per device, QRE traceability, no hidden failures. | PLANNED | — |
| D099 | Final QA Deployment: one existing QA candidate, exact SHA, health, smoke, no new paid infra/production. | PLANNED | — |
| D100 | Owner Acceptance: all critical paths accepted on actual target devices, no unresolved blocking bugs; separate production approval. | PLANNED | — |
| R101 | Today Desktop: Market Pulse, briefing, since last visit, decisions, research, watch, calendar, gated HELIX status, Ask. | PLANNED | — |
| R102 | Today Mobile/PWA/Fold: one nav, responsive hierarchy, no decorative filler, split where fits. | PLANNED | — |
| R103 | Personal Intelligence Briefing: dedup, timestamps, relevance, available changes, honest empty/error states. | PLANNED | — |
| R104 | Terminal Naming & Navigation: public Terminal, Charts internal, aliases; no broken links. | PLANNED | — |
| R105 | Price/Structure/Research: profiles not subscription tiers, migration with saved drawings. | PLANNED | — |
| R106 | Contextual Inspector: reacts to selection, pin/follow, direct evidence/actions. | PLANNED | — |
| R107 | Global Decision Center: same records from AI/ATLAS/Terminal/HELIX research, filters and version history. | PLANNED | — |
| R108 | Cross-product CoPilot: typed context from each workspace, same identity, context continuity, no unauthorized execution. | PLANNED | — |
| R109 | ATLAS Global Observation: independent product, no globe; EYE/Global/Radars capabilities migrated. | PLANNED | — |
| R110 | Global Relationship Graph: labeled nodes/edges, source and relationship type/period, observed vs inferred, no fabricated causality. | PLANNED | — |
| R111 | Old Globe Freeze: hide routes/nav/scenes, preserve source and historical research. | PLANNED | — |
| R112 | HELIX Strategy Foundry: versioned strategy identity, logic/parameters/data/risk/test references, research-only creation. | PLANNED | — |
| R113 | HELIX Research Passport: hypothesis, dataset/version, parameters, costs, validation, paper and live authorization, reproducibility. | PLANNED | — |
| R114 | HELIX Backtest Studio: equity/benchmark/drawdown, real metrics, fees/slippage, dataset and split; honest unavailable. | PLANNED | — |
| R115 | HELIX Validation Lab: OOS/walk-forward/stress/sensitivity UX; actual calculations require validated engines. | PLANNED | — |
| R116 | HELIX Execution Experience: Research/Backtest/Paper/Live isolated; risk gate, order intent→execution→reconciliation, no activation. | PLANNED | — |
| R117 | Intelligence Library: shared user intellectual asset, search/filter, access scoping, export/delete controls. | PLANNED | — |
| R118 | Library Responsive Architecture: desktop categories/list/detail, Fold split, mobile list/detail and back. | PLANNED | — |
| R119 | Genesis Interactive Terminal Scene: second chapter, exact 16 chapter order, demo starts/stops and real UI actions. | PLANNED | — |
| R120 | Global Intelligence Continuity: stable instrument/selection/decision/research links across products and replay context; no fabricated monitoring. | PLANNED | — |
