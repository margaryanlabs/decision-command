# VETO Telegram Mini App — Signal Noir visual readiness

**Scope:** `/command-mini` on PR #689. The original `/command-web`, Decision Engine, Supabase, Railway and production settings are unchanged.

## Design contract

- An obsidian / warm-copper system, no outside font or image service required.
- Home: static navigation hub. The opening animation/technical ornament is decorative and does not simulate prices or LIVE connectivity.
- LIVE: only verified completed-bar market observations; independent original VETO worker health is explicitly read-only.
- Chart: dynamic Hyperliquid closed candles, point-in-time overlays, accessible OHLCV candle inspector; horizontal scrolling must not move the inspector.
- Eye: preserve the original VETO globe and provenance, readable source details on small screens.
- AI: separate the public-world and VETO-read-model evidence routes, show missing/expired status, do not invent entry levels.
- Agent: visually intentional locked execution state. No active orders, deposits or API-key collection.
- Navigation: six bottom targets in Telegram; 44px+ reachable controls; responsive at 320 / 360 / 390 / 430 / 768px.
- Reduced-motion users get no unnecessary animated UI.

## Source / verification boundary

The UI can render without Supabase. The VETO Core data panels will explicitly report the read model unavailable until original worker publications are fresh. A GREEN-looking cosmetic display is not proof of worker operation. Never show missing/stale data as LIVE.

The `veto-visual-2026.css` file is imported by the Telegram route **after** the base component stylesheet. It is scoped to `[data-veto-surface="TELEGRAM"]` and must not change the original web client.

## Release checklist after Supabase is restored

1. Run `npm run typecheck` and `npm run test:command-mini` locally or in a working CI environment. Confirm a successful build. Source-string checks alone are insufficient.
2. Inspect the six screens at widths **320, 360, 390, 430 and 768px**, including Android WebView, iOS Telegram and a folded/unfolded viewport.
3. Open Chart with 1m, 15m, 1h and 1d bars. Change asset, toggle overlays, inspect an individual candle by tap and next/previous buttons, scroll the plot horizontally, and verify the OHLCV tray remains stationary.
4. With all public APIs offline, confirm the main screen and navigation still work, Chart says observations unavailable, VETO AI abstains, and Core Status never shows a fabricated admission.
5. With the original Supabase online, confirm a current worker heartbeat, independently fresh state/safety, bounded read-model polling, correct `INSUFFICIENT` multimodel fallback and conflict rejection.
6. Open VETO AI with a market question, a no-asset finance question and a NASA/USGS question; verify provenance and refresh/expiration.
7. Test reduced-motion, focus rings, screen reader section names and the on-screen keyboard not covering the AI input.
8. Release a reviewed preview first; only merge/promote production after functionality and mobile QA pass.

## Known current blockers

- GitHub Actions jobs are returning `startup_failure`, before test execution.
- Supabase project `iabqsmenoiksrnyoxabz` last returned a pausing/unavailable state.
- Existing READY Vercel preview predates the Signal Noir revision, so it is **not** a verified visual test of the current PR head.

This is a working implementation branch with outstanding QA, not a certified production release.

## Native navigation and continuity pass

- On the Telegram Mini App route, `Telegram.WebApp.BackButton` is attached after SDK readiness and removed on effect cleanup. Back mirrors the in-app breadcrumb button; no user identity is taken from `initDataUnsafe`.
- Navigating among Chart, LIVE, EYE, AI and Agent maintains a bounded stack. Choosing Home clears it. On first deep entry, Back always returns Home, never attempts an unintended order or exits through a custom action.
- Telegram AI stays mounted after its first visit to preserve the last question and draft. Engine/world polling is paused while its tab is hidden, and source freshness is reevaluated on return.
- Chart inspection is keyed by symbol/timeframe, so the prior asset's candle highlight does not spill onto another asset. The Q&A component stays mounted when a new verified candle arrives and recomputes the answer from the current selected analysis. Unavailable EMA values display a dash, not an implied zero.
- Verify on Android Telegram native Back, the web fallback Back button, Home reset, switching Chart to LIVE and back, AI draft preservation, and browser background/foreground refresh behavior.

## Chart inspection and research-link polishing

- Chart `ArrowLeft` / `ArrowRight` moves between actual source candles while focused. `Home` / `End` jump to first/last candle. The horizontal plot follows the selected OHLCV timestamp; this must not scroll the stationary inspector itself.
- Chart's VETO AI button sends the **currently selected market symbol** into the evidence assistant. Returning with the in-app or Telegram BackButton should restore Chart and its controls. An unanswered question is not translated into a trade prediction.
- In the absence of Supabase/worker heartbeat, the VETO CORE diagnostic panel shows a designed, explicit `Waiting for verified connection` standby card, not four rows of fake or missing worker numbers.
- The top brand now uses a locally rendered inline vector VETO-V glyph (no downloaded brand art or external imagery).
- Confirm in native Telegram: chart-to-AI-to-back flow, AI question hydration on a newly selected asset, no-data fallback, keyboard accessibility at desktop width, the official source notice and no orders.

## 28 October 2026 — source expiry and latest-publication hardening

- Foreground-only public evidence clock ticks every 5 seconds. Chart and LIVE stop showing observations once their response `expiresAt` passes, even when a network request is stuck, delayed or its timer was throttled in mobile WebView. The Core panel also expires its published status after 25 seconds independently of fetching.
- The read-model projector selects the **latest observation for each direction** before applying admission trust. A later WAIT, VETO or malformed observation cannot silently expose an earlier ENTER for the same side. Opposing fresh entries remain blocked.
- The Multimodel presenter sorts publications by observed timestamp and must not revive an older READY when a newer row reports INSUFFICIENT.
- New regression fixtures cover an older ENTER superseded by WAIT, invalid latest admission, newer INSUFFICIENT consensus, foreground clock wiring and expiry paths.
- Historical Vercel ERROR previews showed test assertion mismatch and TS4111 index-access errors; these involved previous commits, not the current HEAD. A later old preview succeeded, but **no current build is certified**.
- Device verification: foreground / background transitions, stalled server, stale cached candles, engine heartbeat recovery, contradictory admission publications, and chart questions must all fail closed.

## 28 October — repeated handoff and brand isolation regression review

- Chart selection is keyed by both asset and an explicit LIVE navigation revision. A user may manually select ETH on Chart and later return from LIVE with BTC even when BTC was also the previous handoff; the selection now resets correctly on **every** explicit LIVE tap, never on unrelated rerenders.
- Chart → AI now passes an explicit question revision. A second request about the same asset reselects it even if a different question was typed in between; the persistent chat draft remains preserved during ordinary tab switches.
- The hero label is evergreen `VETO 2026`; it no longer displays a stale hard-coded 26 October date.
- **Shared-component scope:** inline V logo and read-only badge render only on the TELEGRAM surface. The original WEB header keeps the shield and is not incorrectly labeled READ ONLY.
- Run smoke scenarios: LIVE(BTC) → Chart → manual Chart(ETH) → LIVE(BTC) → Chart(BTC); Chart(BTC) → AI → user types unrelated question → Chart(BTC) → AI(BTC); navigate original /command-web and check its untouched identity.
- Static GitHub source checks are not a full test run, TypeScript compilation, rendered screenshot or mobile user acceptance.

## 28 October — correct packet validity independent of HTTP refresh
- `projectEngineReadOnly` now calculates a hard `validUntil` timestamp from the EARLIEST of worker heartbeat +45s, market-state publication +15s, safety publication +15s, or checkedAt +25s. Do not use HTTP fetch time as a surrogate for the age of upstream evidence.
- The same pure `freshEnginePacket` guard is applied in **both** VETO Core Status and VETO AI. The latest HTTP call can be successful while market-safety observations inside it are already expired: in that case both screens stop claiming verified data.
- `READ_MODEL_UNREACHABLE` takes priority when the runtime view itself cannot be read; an accessible but old/unhealthy worker reports `WORKER_HEARTBEAT_MISSING_OR_STALE`. These causes are now distinct in the disconnected state.
- Added boundary tests: newest required state aged 13s remains valid for only 2s, expires exactly at its deadline, malformed or future timestamps are rejected, and a missing database differs from a stale heartbeat.
- After a real successful preview build, test at exact source expiry boundaries, resume after backgrounding, and verify AI text and Core panel go unavailable simultaneously.

## 28 October — public AI world-source freshness
- VETO AI's separate NASA/USGS answer path now uses its own 15-second active-only observation clock. Previously `answerWorldQuestion(...,Date.now())` was memoized without time as a dependency, so a stale event could remain in the answer as long as no source state changed.
- The world answer now recalculates when the clock moves and drops observations older than the source's verified seven-day window, without triggering extra fetches or requiring Supabase.
- The world-event fallback no longer claims the VETO Core gateway is categorically absent; it correctly identifies it as a separate publication-only read model whose health is not proved by NASA/USGS evidence.
- New regression fixture covers a real event on the seven-day expiry boundary, plus UI timer wiring. This is a source/regression coverage addition; Node runner and Telegram visual QA still need a successful build.

## 28 October — real isolated chart hit testing (no paid preview)

- Fixed a real touch-coordinate mismatch: `getBoundingClientRect` does not invert SVG viewBox / CSS scaling / horizontal scroll. Chart tap inspection now uses `svg.getScreenCTM().inverse()` and `SVGPoint.matrixTransform` to recover actual SVG coordinates.
- Extracted bounds/index calculation to **`src/domain/veto-chart-hit-test.ts`**; its output is limited to verified `visible` closed-bar indices, never an interpolated price or fictitious candle.
- Ran **three real local Node 22 `--experimental-strip-types --test` cases, all passed**: 100 actual candle centers, rejection of non-finite/outside/invalid-count taps, and edge/1-bar/250-bar clamping. A separate strict TypeScript check of the helper passed (`tsc --strict --target ES2022 --noEmit --skipLibCheck`). The local helper's Git blob SHA `67ae53b04680f2bf60cbdf31e6686be73e09284d` exactly matches the GitHub branch file.
- Full browser rendering was attempted in headless Chromium but did not complete within the time limit. This is NOT proof of actual Telegram touch/visual QA.
- The server-read-model packet now also expires when its displayed Trade Admission (`expires_at` / max age) or fresh Multimodel Consensus ages out, not just heartbeat and safety. Tests cover both deadlines.
- 277 source assertion patterns match current branch content. This is not the full application Node test suite, TS project build or deployed preview.

## 28 October — actionable expired states / preview link truth

- Chart and LIVE now distinguish evidence `expired` from an actual loading state. A stale packet never continues to show a price; the user instead sees an explicitly expired state and a real retry action.
- LIVE has a minimum 44px high-contrast retry button when offline, unavailable, or expired. Chart has a retry action wired to a new source-fetch revision and disabled during refresh.
- Confirm expiration while a screen remains open with no network connection, then retry, then change timeframe; the previously observed value must never reappear as live unless a new source packet passes validation.
- **Most recent READY Vercel build remains older commit `27f557e8ec33919736fc00788cfc0e22d02885d`**, via `https://veto-command-preview-po49uglpc-labsmargaryan-5386.vercel.app/command-mini`. It is not a preview of this PR HEAD; public page access is not independently verified. Link is for viewing the earlier real build only, not the Signal Noir revision.
- Current PR HEAD has no build/preview because GitHub Actions repeatedly returns `startup_failure` before jobs execute; deploying the new version would require an intentional hosting action and resource usage.

## 28 October — screenshot-driven identity / homepage correction

User screenshots of `https://veto-command-preview-po49uglpc-labsmargaryan-5386.vercel.app/command-mini` show **old build SHA 27f557e8**: shield masthead reading `VETO COMMAND`, EYE-centered `NOW` content with a separate EYE tab, and the former 6-tab navigation. This is **not** the Signal Noir branch. Do not send or describe that URL as proof of the new design.

Corrective code in PR #689:
- Replaced both Mini header icons (Telegram and companion Web surface) and the Telegram hero's fabricated letter V with the repo's existing, canonical `/veto-mark.svg` asset. This asset has the same two-opposing-vector V design as `src/components/shared/logo.tsx`; no new made-up brand glyph.
- Removed promotional EYE entry from the **Telegram NOW** hub. Its functional standalone EYE tab remains available; the NOW CTA hierarchy is Auto Chart → LIVE → VETO AI / Agent, with no duplicated World Intelligence panel or globe.
- Homepage copy now emphasizes **markets, evidence, control**, while keeping missing Core/Trade signals fail-closed. Telegram page metadata identifies the VETO Intelligence Mini App, not EYE-only COMMAND.
- Check via future *matching-SHA* fresh preview (not yet available): header actual mark, no `VETO COMMAND` in Telegram, exactly one EYE tab, no EYE-centric main, Chart/LIVE/AI/Agent tap targets, and same brand mark in companion Web header.
- Static source contracts match, but this is NOT visual QA. Before sharing an up-to-date viewable link, independently confirm Vercel READY deployment git SHA equals PR HEAD and mobile browser works.

## 28 October — VETO ATLAS visual-system uplift and independently tested HTML

**In GitHub PR #689**: the Telegram opening screen now has an evidence-first Source Intelligence passport (explicit Hyperliquid on-demand, original VETO Core unverified), a market/source check shortcut to LIVE, revised product copy, and a responsive premium ATLAS visual layer. EYE remains a separate tab; this home does not become another EYE landing. Mobile adaptation at <=355px, <=520px, and desktop/Fold split >=700px is encoded in CSS. Source badges are intentionally static **policies**, not live telemetry; market health requires an actual network read. No order endpoint or authorization changed.

**Standalone design/interaction artifact, separate from production build**:
- `veto_intelligence_atlas_preview.html` is shared as a conversation HTML file, **not** deployed to Vercel or compiled from PR #689. It uses the exact canonical published VETO brand vectors.
- Its optional user-initiated read-only browser data loaders use official Hyperliquid `candleSnapshot` (fully completed/validated OHLCV only), NASA EONET and USGS, explicitly failing closed on network/CORS denial. AI in this file is transparent local source-bound logic, **not** the original LLM or private VETO worker; Agent remains locked.
- **Actually browser-tested** using Chromium at widths 320, 390, 768 and 1440 px: all six navigation tabs work, no horizontal overflow or page JS errors. API responses were mocked with deterministic test fixtures in a separate test browser to verify verified-bar chart rendering, OHLC candle inspector and source-grounded AI explanation, and separately NASA/USGS source links and event Q&A. These are **UI smoke tests**, not live network/API success claims.
- Follow-up production QA still requires a current SHA Vercel preview, a complete TypeScript/Vite build and testing inside Android/iOS Telegram WebViews.

Do not conflate an independent HTML visual prototype with original server-rendered Mini App. Do not send old Vercel SHA `27f557e8` as though it contained ATLAS.

## 28 Oct — ATLAS v2 request-race and exchange identity hardening
- Standalone conversation artifact `veto_intelligence_atlas_preview.html` v2 now discards responses from superseded chart/LIVE/EYE requests. An older cancelled or delayed BTC/NASA response cannot overwrite a newer ETH/world result, or incorrectly clear it in a catch branch.
- The preview's top `ИСТОЧНИКИ` badge is now deliberately neutral. Success/failure is shown per source; homepage market verification expires automatically after 90 seconds even if user stays on Home. No false global green `SOURCES READY`.
- Browser-tested at 320/390/768/1440px, all six tabs and no horizontal overflow or JS errors, 100%-mocked Hyperliquid chart OHLC and AI explanation; NASA/USGS evidence + link safety; **rapid BTC→ETH racing requests**, rapid EYE refresh, and **503 offline failures** where neither chart nor world event invents verified data.
- The original PR server gateway now requires EACH Hyperliquid candle to match requested `s` symbol and `i` timeframe. Implemented in separately testable `src/domain/veto-chart-source-identity.ts`. Verified its GitHub blob SHA `c4b6ae314ac53d93a22bc34e7876523b19894bde` matches the local file; isolated Node 22 unit test passed **1/1**, and `tsc --strict` typecheck passed.
- Real GitHub source-level static pattern checks: 300/300. This remains distinct from full npm/test suite, TypeScript application build, Vercel preview or actual Telegram WebView acceptance.

## 28 October — ATLAS v3: bidirectional market continuity and strict history verification

- **React PR #689:** Auto Chart has an explicit `LIVE · [symbol]` control. The user can move LIVE(BTC) → Chart(BTC), manually select ETH, then go Chart(ETH) → LIVE(ETH) and back without a surprising reset. Explicit selection revisions are used in both persistent workspaces. The LIVE shortcut is **Telegram-only** so the full WEB surface cannot navigate into a nonexistent LIVE page.
- The chart now has separate, accessible side-by-side actions for LIVE and evidence-only VETO AI. Telegram still permits no trade execution. Full original Web interface retains its own navigation.
- **Independent standalone `veto_intelligence_atlas_preview.html` v3:** added two-way contextual asset handoffs and a source validator that requires exact symbol and timeframe, required numeric OHLCV fields, aligned candle windows, sensible prices and volumes, unique timestamps, at least 55 strictly contiguous completed bars, and fresh most-recent evidence. A gap is never bridged with invented candles.
- Executed real Chromium browser QA at 320, 390, 768, and 1440 px: all 6 tabs, no horizontal overflow and no page JS exceptions; confirmed ETH LIVE→Chart, SOL Chart→LIVE using isolated deterministic HTTP mock records.
- Independently tested rejection of three corrupted API cases: a wrong symbol, broken timestamp continuity and duplicate bars. A correct set of 75 closed BTC/1h candles renders as verified. All these are **mocked public HTTP fixtures**, not claims of live API access.
- GitHub source-contract scan 312/312 matched; this is not an npm test runner, TypeScript application compilation or Telegram WebView test. Current PR remains DRAFT until actual build and preview work.

## 28 Oct — Evidence Pack / source CSV with actual executed tests

- **React Auto Chart now offers `Evidence CSV`** in its verified-source strip. The browser download includes one row per closed candle and the exact fields `source,symbol,interval,checked_at_utc,opened_at_utc,closed_at_utc,open,high,low,close,volume`. This is a reproducible observation record, not a model signal or executable quote.
- Pure export gate `src/domain/veto-chart-evidence-export.ts` checks original Hyperliquid closed-source identity, allowed symbols and interval, unexpired packet, point-in-time source timestamps, OHLCV sanity, strict candle continuity, and a minimum 55 bars. A historical replay only exports candles **up to the selected visible cutoff**. Stale, gapped, damaged or future-dependent requests return null.
- **Executed local Node 22 tests** of the exact GitHub source blob SHA `517a00d34b51b5085065a1e68ef4206ace8d3e52`: 3/3 passed (90-bar provenance, 61-bar replay cutoff, stale/forged/gap/NaN rejection). Standalone strict TypeScript compilation passed with a minimal analysis-module type stub. Neither result is a full project build.
- **ATLAS v4 standalone HTML** adds the same download workflow. Real Chromium browser with controlled Hyperliquid 75-bar fixture and a click-triggered CSV download passed at widths 320, 390, 768 and 1440. Verified exactly 76 CSV rows (header + 75 candles), correct source ID and symbol, zero JavaScript errors, zero horizontal overflow. These are controlled mock-source results and do not confirm a live API connection.
- New regression coverage added to `tests/veto-command-mini.test.mjs`; static source-pattern scan 316/316 matches. The npm full-suite, application TypeScript build, live preview and real Telegram WebView remain NOT confirmed.

## 28 October — VETO ATLAS v5: Chart → VETO AI with real source context

- The React Auto Chart's "Explain in VETO AI" button now carries the actual point-in-time `TechnicalReadout` (symbol, interval, readout, original source checkedAt and expiry), not merely the selected symbol and an uninformed demand for an Engine decision. The handoff is NOT an executable quote or Regime/Trade Admission opinion.
- New pure guard `src/domain/veto-chart-ai-handoff.ts` rejects wrong assets, bad/unsupported intervals, fabricated source tags, invalid EMA-readout metadata, future check times, time-to-live extensions, and expired evidence. In the Telegram AI panel the chart research is visually **separate** from original VETO Core publication status and auto-removes after expiry. Manual unrelated questions do not inherit Chart research.
- Actual local Node 22 **3/3 unit tests pass**, plus stand-alone strict TS compilation, on a byte-identical GitHub blob SHA `2439a97ee94359ad248df82d3b987c652079c3dc`. The TypeScript compile uses a minimal stub for the public analysis module; it is NOT a full Vite/React build.
- The independent downloadable ATLAS v5 HTML now opens AI from Chart, automatically asks about the selected asset and presents the verified closed-bar provenance, EMA20/50 and RSI14 as a source card. Its local evidence disappears on expiry. This AI is **transparent local code, not the original VETO engine or an LLM**.
- Executed real Chromium tests using controlled (not live) 85-bar ETH Hyperliquid mock data at widths 320,390,768,1440. Chart → AI source card and answer, no page JavaScript exceptions and zero horizontal overflow passed. Controlled browser clock +95 seconds proved chart context is replaced by unavailable rather than continuing to show stale technical metrics.
- Full project build, npm suite and production Android/iOS Telegram WebView acceptance remain NOT performed; GitHub Actions previously recorded `startup_failure`. Do not call VETO ATLAS v5 production deployed or original VETO Core-connected.

## 28 October — ATLAS v6: stop redundant Core traffic on Chart-only questions

- **Real React bug fixed:** asking VETO AI to explain a verified Auto Chart handoff previously still polled the unrelated original Core gateway every 20s. A `chartQuestionActive` gate now bypasses that network call. Explicit Core/status questions still use the Core gateway; no private credentials or execution routes were introduced.
- Importantly, the Chart evidence clock is now **independent of Core polling** via `usePublicEvidenceClock(active && Boolean(symbol))`. Without this separate clock the Chart card could remain stale indefinitely after skipping Core reads. Evidence is removed automatically on TTL expiry, including after foreground resume.
- The pure `freshVetoChartAiHandoff` gate also rejects invalid EMA20/EMA50 arrays, RSI outside 0..100, negative ATR, unsupported trend, misaligned or not-yet-closed candle timestamps, and abnormal TTL extension. No calculation result is silently accepted just because the source name is present.
- After expiry the Telegram AI panel offers a touch-accessible 44px **Refresh Chart** action, carrying the correct asset back to Auto Chart and invoking its source refresh without trading.
- Executed local Node 22 isolated tests **3/3 passed** on exact GitHub blob SHA `ea4aa123c2fcfeff73c8ffada24743fbc875a69e`; strict standalone TypeScript with `allowImportingTsExtensions` passed. These are genuine pure-module tests but **not** a complete Vite/React build.
- Standalone HTML **ATLAS v6** has the same expired-source return action. Browser smoke tested at 390px and 1440px with controlled 85 ETH bars, simulated clock +95 seconds, and a working Chart return. No JS exceptions or horizontal overflow; these were mocked source responses, not evidence of live API access.
- 342 GitHub source-pattern assertions matched. Full npm suite, app TypeScript compile, new-SHA Vercel build and native Telegram device QA still remain unverified.

## 28 October — ATLAS v7 research interactions, evidence expiry and CI diagnosis

- React `SourceAI` now has actual chart-context questions for EMA trend, RSI/ATR, pivot-supported zones, Fibonacci and source provenance. Chart follow-ups use the same short-lived source snapshot and `explainVetoChart` rather than requesting new original-engine data. Users must explicitly select `Separately check original VETO Core` to switch from technical source research to Core publication lookup.
- The formerly inert `Recheck Core` control is no longer displayed in the chart-only context. Generic AI suggestions clear the chart context to prevent old source evidence contaminating unrelated responses. Chart snapshot remains subject to `usePublicEvidenceClock`; when expired, no follow-up reuses stale figures and an actionable return-to-chart control remains.
- ATLAS v7 standalone HTML adds source-bound follow-up chips for EMA/RSI/source-status and a clearly unavailable original-Core button. Real Chromium browser QA using mocked 85 completed ETH candles passed at 320/390/768/1440 px, with all three questions operational, no Core API requests, no JS errors or horizontal overflow. 95-second controlled-clock expiry correctly replaced the stale evidence panel; the return-to-chart button worked.
- 357/357 direct source-assertion patterns matched the GitHub branch at the initial audit; new follow-up regression contract assertions were then added. These are source-text contracts, not the full Node test suite.
- Investigated current Actions run `40636802446`: the reported workflow path is `BuildFailed`, conclusion `startup_failure`, and GitHub returns an **empty jobs array**. The failure occurred before any test job launched. Do not describe CI as code tests failing or passing. No Vercel deploy or payment action taken.

## 28 October — AI navigation and hydration quality audit (ATLAS v7)

- Fixed invalid paragraph markup wrapping an interactive **Refresh chart** button. The expired-source message is now a semantic status `div` containing a proper accessible button; invalid nested `button` inside `p` could cause SSR/browser DOM repair or hydration mismatch.
- Added `src/domain/veto-chart-ai-intent.ts`. The AI can now answer technical follow-up questions such as `RSI?`, `EMA`, `Fibonacci`, `поддержка` and `источники` from the selected, unexpired candle snapshot **without repeating BTC/ETH**. These requests do not poll original Core. A request for **another asset**, unrelated Core state or world news exits the Chart context and follows its corresponding source route.
- Explicit original VETO Core verification still requires the user to press the separate Core button. Chart source context continues to expire on an independent foreground timer; no price prediction or trade execution is added.
- Executed **3/3 local Node 22 unit tests** of the exact current helper Git blob SHA `1950142937bef7f32860081ae21739eaccb6d6ea`, covering technical questions, cross-asset rejection and unrelated/Core/world questions; isolated strict `tsc` check passed. This does not validate the full React/Vite build.
- Re-ran the **standalone ATLAS v7 HTML** Chromium smoke tests at 320,390,768,1440 px. Three source follow-up controls per width, explicit Core boundary, no page exceptions, no horizontal overflow. Existing standalone HTML still differs from current React PR and is not a current-SHA preview.
- GitHub source-contract checks after updates: **363/363 matches**. A full app test runner/TypeScript build and actual native Telegram QA remain unverified.

## 28 October — audit: no world-feed contamination in Chart AI

- Short Chart follow-ups such as `EMA?` or `А RSI?` are interpreted against the selected Chart symbol and should **not** fetch unrelated NASA/USGS world observations when the Chart source context is active. The World hook, foreground clock and answer memo now all require `!chartQuestionActive`.
- Explicit `Проверить VETO Core` now leaves the chart-only source mode **and asks for original Core on the selected symbol**. Previously, a short `EMA?` question could fall through into World mode when chart context closed. The original Core still fails closed without fresh Supabase publications.
- Added a regression guard covering World hook, memoization, the help/status banner and the asset-specific Core button. Existing source-contract checks: 371/371 matched code at review. This is **not** a full application Node run.
- **Real isolated Node execution:** 3/3 chart intent tests passed on GitHub blob `1950142937bef7f32860081ae21739eaccb6d6ea`, plus strict TypeScript compilation with explicit TS extension support. No application modules or third-party services were mocked as live in this run.
- Standalone downloadable `veto_intelligence_atlas_preview.html` had a separate bug: an indicator question without an explicit asset defaulted to BTC even after ETH Chart. Corrected to preserve the currently selected asset and to reject ambiguous requests listing multiple tickers. Real Chromium smoke tests with controlled 85-bar ETH API fixtures passed at 320/390/768/1440px; all four confirmed ETH follow-up, rejection of dual-symbol query, zero page JS errors and no horizontal overflow.
- GitHub Actions remains `startup_failure` with **zero started jobs**. Current-HEAD TS/Vite build and Telegram WebView QA remain unverified; no production/Supabase changes or paid deployment.

## 31 October 2026 — Telegram keyboard and Fold navigation review

**Scope:** UX-only changes on `feat/veto-command-telegram-mini-v1`, never the original
`/command-web` surface. No new API requests, trading authority, Supabase dependency,
deployment, Telegram identity or billing.

### Responsive acceptance matrix (requires actual device/compiled PR QA)
- Android Telegram narrow 320–390px: Home, LIVE, Chart and Source AI fit without
  horizontal overflow. Focus the AI input: when the software keyboard genuinely
  obstructs the viewport, the 6-tab bottom dock disappears and the input remains
  reachable. Close the keyboard: tabs return. Do not treat a browser address bar
  height change as keyboard activation.
- iPhone Telegram WebKit: repeat input focus/blur with `visualViewport` shrinking
  while the layout viewport may stay constant; test notch safe areas and the send
  button on the keyboard edge.
- Android hardware keyboard and desktop: an editable input that merely has focus
  MUST NOT hide navigation without measured occlusion.
- Fold open / tablet >=700px: confirm six navigation buttons appear as a vertical
  left rail, with readable labels, keyboard navigation and no overlap with Chart
  SVG, EYE or Source AI. Rotate with keyboard open and test the new baseline.
- Tablet landscape height <=550px: the rail can scroll vertically, and top/bottom
  buttons remain reachable; no fixed 6-button strip covers content.
- 699px vs 700px: confirm a clean bottom-dock to left-rail change. The original
  `/command-web` must retain its existing layout at every viewport.
- Reduced-motion, stale data and disconnected Core behaviour MUST remain unchanged.

### Verification boundaries
- Pure keyboard occlusion logic has Node regression cases for iOS/Android layouts,
  focus, small browser-chrome changes, invalid geometry and landscape.
- New CSS is imported only by `src/routes/command-mini.tsx` after Signal Noir.
- GitHub Actions / full typecheck / build and physical-device acceptance remain
  required before release. Do not claim this branch is deployed or production-ready.

### Unified market symbol continuity (31 October)
- On Telegram LIVE select ETH, then use the bottom Chart tab: ETH should remain
  selected even without using the special LIVE → Chart button.
- On Chart select SOL, then use the bottom LIVE tab: SOL should remain selected.
  Neither manual selection should write backend state or start hidden-screen polling.
- Use Chart historical Replay, manually select another asset, and verify Replay
  clears instead of applying the old symbol's cutoff to the new symbol.
- Confirm a repeated explicit LIVE → Chart or Chart → LIVE handoff still wins
  over stale tab state. No URL, account profile, Supabase write or trade authority.
- Original `/command-web` has no new cross-tab propagation and is unchanged.

## 31 October — precise touch inspection (no runtime infrastructure)

- Chart defaults to normal touch scrolling; a single tap still selects an
  existing, source-verified closed candle and updates the stationary OHLCV tray.
- **Mode: inspect** is an explicit, accessible toggle. While active, drag a
  finger/stylus along the visible candle plot to move the crosshair through
  actual bars. Pointer cancellation or release ends the drag. A second tap on
  the toggle returns normal horizontal/vertical scrolling.
- **Latest candle** means the last verified *completed* bar in the current
  historical/window context. It is not an exchange execution price.
- Swipes in ordinary mode must never trap vertical page scrolling. In inspect
  mode pointer mapping uses the current SVG screen matrix and verified source
  indexes. Out-of-plot hits never fabricate bars.
- Real-device checks required: Android Telegram (320/390px), iOS Telegram,
  Fold folded/unfolded, rotate while touching, reduced motion, source timeout,
  switching symbol/timeframe/replay, software keyboard and external keyboard.
- Previous `:has(input:focus)` navigation-hiding CSS was removed: focus
  alone is not evidence that the software keyboard overlaps content.
  The measured keyboard gate remains limited to narrow Telegram screens.

This is branch-only source work. No deployment, Supabase reconnect, Railway
action, production merge, or live-trade authorization. Full TypeScript/build,
automated browser checks and actual Telegram touch QA remain mandatory.

### Source AI question workflow (31 October)
- After answering, **New question** clears the local active question and
  chart context only. It must not write user data, reset Supabase, call a
  trading engine, or falsely present the previous answer as fresh.
- The native keyboard action advertises **Send**. Pressing it uses the
  existing evidence-grounded submit flow (no new LLM or trading permissions).
- A financial question lacking an asset gets the **ASSET NEEDED** response
  label, never a WORLD classification label on the visible answer.
- Existing Chart → AI handoffs still select the exact observed snapshot,
  and old chart evidence still expires instead of becoming a forecast.
- Manually verify focus, blur, tap target, empty question and Russian/English
  text in Telegram Android/iOS. App build/device validation is pending.

## 31 October — Research Notebook / Paper Scenario Lab (branch-only)

### Telegram `/command-mini` — research notebook, NOT trading
- AGENT workspace opens the local **Research Notebook** before the compact
  execution-locked notice. Chart is contextual asset text, not a verified
  evidence link or claim that the VETO engine approved a hypothesis.
- User writes up to 300 characters per manual note, chooses Chart/EYE/Manual,
  and may keep 12 entries in the React session. Each item clearly indicates
  it is a user note; deletion and clear-all are available. Refresh loses
  everything. No network request, Supabase write, user account, local storage
  or invented performance metrics.
- Switching tabs preserves the notebook during the SPA session (lazy mount
  after first open). Reloading does not preserve it. Notes must never be
  promoted to verified candle research or signals.
- Telegram remains excluded from `PAPER_AGENT`, `TRADE_PLAN` and
  `LIVE_ORDERS` by the existing feature policy.

### WEB `/command-web` — Paper Scenario Lab, not full Paper Trading
- Reuses `sizeCommandManualTrade` and thus VETO's existing original
  public risk-desk math for hypothetical equity, entry, stop, target,
  risk-budget, fees and permitted leverage-cap scenarios.
- NO market quote is auto-filled. All scenario values are user inputs,
  with no default fee, return, stop price or target price.
- Calculates hypothetical notional, stop+cost loss, target-after-cost
  gain, modeled R/R and indicative margin; only a modeled warning,
  never execution admission. Wrong-sided stops/targets or missing
  assumptions show the empty form state.
- Supports up to eight in-memory paper hypotheses with per-item delete
  and clear-all. These are **not** trades or realized results.
- Explicitly does NOT model liquidation, funding, gaps, guaranteed
  stop execution or backtest performance. Original `/paper-trading`
  remains a separate link; its backend and trading policies are unchanged.

### Release gates
- Inspect 320, 390, 699, 700 and 768 px viewports, Android/iPhone/Fold.
  Verify 16px textarea/input sizing avoids unexpected iOS zoom, soft
  keyboard hides bottom dock only when occluded, and navigation history
  retains both notebooks without hidden polling.
- Full Node suite, TypeScript typecheck, app build and Telegram device QA
  still required. Existing CI startup failure is not repaired by these
  branch-only features. Supabase, Railway, Vercel and `main` untouched.

### Final UI reliability addendum — VETO AI and AGENT ordering
- AGENT presents the useful local notebook / web paper calculator first.
  `EXECUTION AUTHORITY: LOCKED` is now a smaller, secondary notice,
  never an implication that an auto-trading agent has started working.
- VETO AI source-state display is strictly derived from actual fresh
  `chartEvidence`, `currentPacket` or published world-evidence count.
  Expired snapshots, unavailable Core, missing required asset and empty
  NASA/USGS results have distinct explanations; the UI adds no network
  requests or fabricated availability labels.
- Manual notebook text must stay visibly unverified and client-memory-only.
  No actual signal, return, predictive win rate, order, broker API, auth
  or database write may be inferred from saved paper hypotheses.
- Continue to require full TS/test/build and real Telegram device QA.

## 31 October — Paper Scenario comparison and reproducible CSV

- Web-only Paper Scenario Lab compares 2–8 **locally created** hypotheses
  using the previously calculated net stop risk, modeled target net P&L,
  modeled risk/equity and risk/reward. Rows never represent filled orders.
- Users may download an explicitly named `VETO_PAPER_hypothetical_scenarios.csv`
  with `record_type=HYPOTHETICAL_NOT_EXECUTED` on every row. Exports include
  user assumptions, cost assumptions and already-modeled results, but no
  synthetic win rates, realized P&L, backtested dates or trade IDs.
- The independent CSV serializer rejects malformed/non-finite input,
  identity mismatches, duplicate IDs, invalid stop/target direction,
  unsupported leverage and CSV formula-like symbols. Empty export refuses.
- Comparison table is horizontally scrollable and keyboard focusable on a
  narrow device. Users must explicitly tap Export; no automatic download.
- New executable regression fixtures are included in the existing
  `test:command-mini` npm script, which is already part of `prebuild`.
- Isolated source verification ran 4 committed test cases successfully in
  an equivalent JS V8 harness (plus 10 supplementary checks). **This is
  not** proof that the entire project passes Node/npm, TypeScript, Vite,
  or Android/iOS/Fold/browser QA.
- No paid CI run, deployment, Supabase/Railway write or main merge.

### Required manual release checks
1. Web: input all mandatory values and deliberately reverse stop/target,
   enter NaN/large numbers, use zero or high assumed fees, and switch LONG/SHORT.
   The UI must not provide simulated risk without valid inputs.
2. Save two to eight independent hypotheticals; verify comparison uses
   immutable snapshots even after changing the active form.
3. Export CSV from a browser, inspect UTF-8 BOM, header count, CRLF and
   `HYPOTHETICAL_NOT_EXECUTED` in every data row.
4. Delete one row and clear all: comparison/export must match the updated
   journal. Refresh the page: all journal data must disappear.
5. Confirm Telegram excludes all scenario export and retains its separate
   notes-only research journal and locked execution authority.

## 31 October — scenario-integrity hardening and CI blocker diagnosis

- CSV export now **recomputes every snapshot** with the existing
  `sizeCommandManualTrade` / `veto-public-risk-desk` functions. A mismatch in
  modeled size, loss, target P&L, quantity, margin, budget, risk percentages,
  risk-budget flag or sizing constraint blocks the complete export.
  Plausible but edited numbers are not accepted as evidence.
- The exporter remains an offline, manual browser action. Temporary blob
  links are removed on success or error. Never export real exchange trade IDs.
- Paper Scenario and Telegram Research Notebook use a monotonic in-memory ID
  counter and functional, hard-capped state updates to avoid duplicate IDs
  during rapid interactions. No new persistence or network access.
- Original Risk Desk's `SHORT_LOSSES_CAN_EXCEED_STOP_ESTIMATE` warning is
  presented directly in the paper form for short scenarios.
- Export regression fixtures now derive model outputs from the canonical
  sizing function rather than handcrafting expected financial estimates;
  tampering with otherwise plausible results must fail closed.
- All four committed exporter regression tests were executed against the
  committed underlying function bodies (type syntax stripped) in an isolated
  V8 harness and passed. This is a targeted functionality check, **not** a
  full Node/npm execution, TypeScript typecheck or browser screenshot.
- GitHub Actions run associated with commit `dfe48bf` finished with
  `startup_failure` and returned **zero jobs**. No user-code test or
  build step began. The exact platform/account/workflow reason is not
  available from the returned metadata. Do not assert a TypeScript failure
  or mark the CI blocker resolved.
- Full test suite, typecheck, build, on-device Telegram keyboard/touch UX,
  CSV download in Safari and folded/unfolded layouts remain release gates.
- Supabase, Vercel, Railway, live trading, `main` and deployment untouched.

## 31 October — offline CSV restore (browser-only)

- Paper Scenario Lab on `/command-web` can **manually import** one locally
  saved VETO CSV. No user account, database read/write, exchange connection,
  server upload, auth token or automatic save is introduced.
- Import requires the exact 17-column `VETO_PAPER` export header and the
  `HYPOTHETICAL_NOT_EXECUTED` marker on **every** row. Up to eight scenarios
  and 32 KiB max file; optional UTF-8 BOM and LF line endings accepted.
- Every imported financial result is recomputed against the original VETO
  `sizeCommandManualTrade` Risk Desk. Unknown columns, malformed amounts,
  duplicate IDs, CSV injection, wrong side/stop, mismatched reward/risk,
  forged target P&L and incorrect budget flags fail closed.
- A failed import leaves the current in-memory journal untouched. A valid
  import asks for explicit confirmation before replacing an existing journal.
  Newly entered scenarios receive IDs above imported IDs.
- Neither importing nor exporting constitutes a backtest, fills, a market
  prediction, user holdings or a valid execution signal.
- Seven committed CSV import/export tests passed in an isolated JS V8 run
  using source-compatible TypeScript-stripped Risk Desk, sizing and CSV
  module functions. Full TypeScript, complete npm suite, production build
  and browser/Telegram visual checks remain **unverified**.
- Acceptance on browsers: export 2 scenarios, reload, import the same CSV,
  confirm exact replay; modify one number in CSV, ensure refusal with
  original journal unchanged; cancel overwrite, verify no data loss.
- GitHub Actions still reports `startup_failure` and zero jobs for the
  previously checked PR run. Official action checkout/setup-node pins
  resolve to released versions; this does not explain the startup failure.
  Do not merge or deploy until CI and device QA pass.

## 1 November — Paper Lab integrity and edit/review UX

- A saved WEB paper hypothesis can be loaded back into the manual form
  for changes; this never edits the original saved journal entry, places
  an order, requests a quote, or changes the evidence sources.
- CSV scenario IDs now have a bounded range (1–1,000,000) so importing
  an otherwise JavaScript-safe but enormous ID cannot overflow the next
  client-generated scenario ID. A bounded free-ID allocator safely wraps to
  the next unused ID, so Save stays available while the journal has room.
- Repeated rapid file selections have a monotonic import-request gate:
  an older file read cannot replace the more recent selection. Existing
  journal presence is checked against the latest committed React state
  before asking to overwrite. Saving/deleting/clearing during an import
  invalidates the older asynchronous file read.
- The 8 committed pure CSV regression tests (using the original VETO Risk
  Desk arithmetic after removing TypeScript syntax) passed in an
  **isolated V8 harness**, not in a full build. Two new UI-only
  static-contract tests also matched the current live source. This is
  not browser QA, React integration testing, TypeScript typechecking,
  or a verified GitHub Actions build.
- Local environment includes Node 22 and tsc, but the connected
  repository could not be cloned from that environment (DNS unavailable).
  Do not claim a complete local build based on isolated tests.
- Keep the original restrictions: no deployment, main merge, Supabase
  mutation, paid CI retry, exchange order, broker connectivity, or
  fabricated model-based trade recommendation.

### Acceptance tests when runnable CI/preview becomes available

1. Import file A, immediately select file B while A is still reading;
   only B can be committed. Trigger a local edit/clear during file read;
   the stale import must be ignored.
2. Save a hypothesis, load it into the form, edit the price inputs,
   and save another record. The first record must not mutate.
3. Save eight scenarios and verify the cap, delete one and save a
   replacement with a different ID, import a bounded high-ID record.
4. On Android Chrome, iOS Safari and folded/unfolded displays, inspect
   narrow buttons, safe areas, scrolling and browser download behavior.
5. Full `npm run test:command-mini`, `npm run typecheck`, and app build
   must run successfully before release. GitHub Actions remains a
   `startup_failure` that occurs before jobs begin.

## 1 November — high-ID collision and import lifecycle regression

- Confirmed bug: importing a scenario whose ID equals the allowed maximum
  could permanently disable Save despite available journal slots. Added
  `allocatePaperScenarioId` in the original client-only CSV domain,
  selecting an unused in-range ID in at most nine probes (maximum eight
  live hypotheses); it fails closed for malformed or duplicate records.
- The React lab now uses the allocator for both Save and disabled state,
  rotates after the maximum ID, and preserves original scenario IDs for
  export/review. Existing snapshots are not silently mutated.
- Pending async CSV imports are invalidated on component unmount and after
  local writes, preventing delayed confirmation dialogs and stale imports.
- Ten committed pure-domain regression tests passed in a source-equivalent
  JS harness (TypeScript annotations removed); two new allocator tests cover
  maximum ID, wraparound, duplicates and exhausted record capacity.
- Full Node suite, TypeScript typecheck, Vite build and Android/iOS/Fold
  browser/device validation remain release blockers. Local GitHub clone
  is blocked by unavailable DNS; GitHub Actions still starts zero jobs.

## 1 November — repo-wide GitHub Actions startup failure triage

Evidence from the GitHub Actions REST API (read-only):

- Current PR #689 head `268be133b508f7663463fea95c7c9f13781ef0fc`,
  run `41259987830`: `startup_failure`, empty workflow name,
  `path: BuildFailed`, **zero jobs**.
- The same empty-name `BuildFailed` startup failure appears on the
  **main branch's scheduled runs**, including `41255511487`
  (2026-11-01 00:09:45 UTC), not just on VETO Mini App changes.
- The most recent successful workflow runs returned by the status-filtered
  Actions endpoint were on 2026-09-07: `34143508188` (VETO Build) and
  `34143508242` (VETO Intelligence). This is not a complete audit
  of every run in the interval.
- Latest PR check still returns `startup_failure` before runner,
  checkout, typecheck, test or build. A branch-only code fix cannot be
  counted as a successful CI run.
- Identical `BuildFailed` + 0-job cases have been described in GitHub's
  public community discussions. Reported root causes include account
  billing locks **or** backend workflow registration / dispatch faults.
  These reports are not proof of this repository's root cause.

Safe next diagnostics for someone with account admin access, **without
updating workflow files or merging code**:

1. Review the GitHub account Billing & Licensing page for unpaid invoices,
   payment-method verification, Actions spending budgets or restrictions.
2. Review repository **Settings → Actions → General** for enabled and
   permitted workflows. Check whether settings changed after the last
   successful run.
3. If account and repo billing/policies are healthy, open a GitHub Support
   case with repo `margaryanlabs/decision-command`, the two run IDs above,
   the empty `BuildFailed` record, workflow ID `352925983`, and the fact
   that `main` scheduled workflows also fail with 0 jobs. Ask Support to
   inspect the Actions dispatch/workflow registry. Do not delete workflows
   or rotate secrets merely to test a speculative fix.

Reference incidents:
- https://github.com/orgs/community/discussions/208287
- https://github.com/orgs/community/discussions/206103

This report does not assert that billing is broken or that the backend
registry is corrupted; administrator checks and/or GitHub Support are
required to distinguish them.

## 1 November — VETO Command Desk homepage (original WebGL edition)

Continuation of the existing `feat/veto-command-telegram-mini-v1` /
PR #689. **Do not replace this branch with an isolated HTML clone.**

- Replaced the oversized Telegram Home marketing pitch with a compact
  `VETO / COMMAND DESK` header, direct original Chart, LIVE and Eye
  navigation, and separate AI + Agent workspace links.
- Integrated a lazily loaded `VetoHomeSnapshot` that reuses the exact
  `getVetoAutoChart` public server reader. The latest **verified closed
  candle** provides the observed close, completed-bar change, technical
  trend, RSI(14), number of confirmed zones, and last closed time UTC.
  It explicitly does **not** claim a live executable price, current
  VETO Core status, a prediction, or trading permission.
- The snapshot validates instrument, timeframe, source marker, closed-bar
  provenance, minimum verified bars, and a **35-second expiry**. Expired
  readings disappear immediately on the foreground evidence clock.
  It refreshes every 35 seconds while visible and rechecks on returning
  to the app. Pending requests are ignored after unmount or symbol change.
- Symbol selection carries into the existing AUTO CHART and LIVE screens.
- **Original VETO EYE stays in one dedicated workspace** with the lazy
  `VetoWorldEye` WebGL component, event modules and real globe renderer.
  The Home button opens it; there is no second mocked globe.
- Source-specific component tests and UI contract checks were updated to
  assert the original Eye, freshness handling and responsive styles.
- **Deployment not yet published:** GitHub Actions still fails at startup
  with 0 jobs; the attempted Vercel preview deployment API returned HTTP
  402 `api-deployments-free-per-day` (free API deployment quota over 100,
  reported retry-after 86400 seconds). The previously deployed
  `veto-command-preview` URL therefore remains an **older build**.
  Do not say the homepage is visible at that URL until a new deployment
  is confirmed READY and its app is actually inspected.

Follow-up release gates: typecheck / build / complete tests / Android +
Fold + iPhone navigation and EYE/WebGL checks / source-freshness QA.

### 1 November — Source-first Home, persist selection, explainable default Chart

This change continues the **same original Command Mini App**. There is
no new Render clone, no mock globe and no new core deployment.

- **Market first:** the verified `VetoHomeSnapshot` renders before the
  secondary Command Desk hero on phones and on desktop/fold layouts. The
  existing header, original logo, six-tab navigation and real Eye remain.
- **Shared selection:** Home, Chart and LIVE reuse the parent's currently
  selected asset. BTC / ETH / SOL quick filters are merely on-demand
  selectors; they do not show fabricated watchlist prices. XAU is not
  advertised as a live source because this public Hyperliquid reader's
  allowlist does not include it.
- **Still-fresh continuity:** background/foreground and periodic
  recalculation retain only same-symbol, unexpired completed-candle
  packets while fetching. Failed requests preserve only still-valid
  results. Wrong-asset and expired packets immediately disappear.
- **Explainability:** Fibonacci overlay is enabled by default alongside
  EMA, zones, trendlines and RSI. A visible "Why did VETO draw these
  lines?" button scrolls to the already implemented candle/pivot proof
  inspector; it does not create invented rationales.
- **Contract QA:** 13 targeted tests from the committed test file were
  executed against live GitHub file contents with an isolated JavaScript
  source-contract harness. 13/13 passed. This **is not** a full
  `npm test`, TypeScript compile, Playwright/device test, or
  server-backed integration check.
- **Preview gate remains closed:** attempted deploy on existing Vercel
  `veto-command-preview` via the same branch, preview-only, received
  HTTP 402 `api-deployments-free-per-day` and `retryAfter: 86400`.
  The old READY Vercel preview remains an *older* build. Never claim
  this new Home appears there without a newly READY deployment and
  browser inspection. GitHub Actions runs also have repository-level
  `startup_failure` before jobs are created.
- **Production safety:** no main merge, no Railway/Supabase writes,
  no actual trade orders, and no changes to the original
  `VetoWorldEye` WebGL implementation.

Before release: full test/typecheck/build gate, mobile visual/browser QA,
source-unavailable/stale test, Eye WebGL canvas on Android, and six-tab
navigation on mobile and fold.

### 1 November — Original Eye mobile lifecycle and Source AI resilience

This is a **continuation of PR #689** in the existing
`margaryanlabs/decision-command` codebase, not an HTML/SVG clone.

#### Eye lifecycle
- Original `VetoWorldEye` and `createEyeWebGlobe` are retained.
- User-initiated auto-rotation schedules requestAnimationFrame only while
  the document is foreground-visible; background resumes reset the motion
  delta so a long sleep does not jump the longitude.
- On backgrounding, inertia and pending touch gesture state are cleared;
  cleanup removes visibility/focus listeners and cancels animation frames.
- `webglcontextlost` prevents default discard, removes the lost renderer
  from the paint path and reveals the **existing 2D globe fallback**;
  `webglcontextrestored` increments the renderer epoch to recreate
  GL resources and redisplay the GPU surface.
- CPU fallback globe updates are capped to approximately 25 fps *during
  inertia or auto-spin*, while static and manual interactions still paint.
  The original event pins remain source-bound; no fabricated events.

#### AI source continuity
- The existing read-only VETO Engine publication reader is unchanged.
- A failed refresh keeps only an unexpired **same question+symbol** packet;
  fresh `OFFLINE` or `DEGRADED` server verdicts supersede earlier
  `OBSERVED` packets. No client assertion of trading readiness.
- Engine freshness still expires on `usePublicEvidenceClock` even when a
  request stalls or the Telegram view resumes.

#### Checks and release boundary
- New source-contract tests cover WebGL context loss/restoration, proper
  pause/resume and listener cleanup, CPU fallback, and AI fail-closed
  response selection.
- The two new test bodies and six previously committed navigation/source
  contracts were evaluated against the latest GitHub branch: **8/8 passed**
  in the isolated contract harness. This does NOT replace Node tests,
  compilation or a real mobile browser session.
- Latest observed GitHub Actions run `41299616353`:
  `startup_failure` and **zero jobs**, so no build or tests ran in CI.
- Vercel's prior preview-deployment requests returned
  `api-deployments-free-per-day` HTTP 402. No fresh preview was
  successfully published during this change. The existing public
  Vercel/Render links are still based on an **older commit**.
- No production deploy, branch merge, credential action, database
  mutation or real trades.

Remaining release gates: actual TypeScript build + full tests, browser
`webglcontextlost/restored` simulation, Android canvas behavior, iOS
WebGL fallback, background/resume performance measurements, and real
Source AI fetch-resilience checks.

### 1 November — Source AI identity gate and runtime checks

The existing Source AI component now reuses a deterministic
`selectFreshEnginePublication` gate from
`src/domain/veto-engine-readonly.ts`:

- A received read-model packet must match the **exact requested asset**
  (`symbol`), must be sourced from `VETO_PUBLIC_READ_MODEL`, must have
  `executionEnabled:false` and must pass the established timestamp
  and validity deadline rules.
- A new response is authoritative. OFFLINE and DEGRADED can replace
  OBSERVED, while stale, cross-symbol and malformed responses clear
  previous data instead of resurrecting an earlier positive status.
- Transient **transport failures only** may temporarily preserve the
  last same-symbol still-fresh packet.
- The displayed packet is revalidated on the foreground evidence clock.
  No client-only market or trade-ready state is constructed.

**Executed checks:** nine behavioral cases were exercised with the
actual selector/function bodies extracted from this PR's TypeScript
source (type syntax removed by the isolated harness), including
cross-asset rejection, spoofed source rejection, disabled execution,
expiry boundary and authoritative OFFLINE. **9/9 passed**. Fourteen
existing targeted source-contract test bodies were also evaluated
against the updated GitHub files: **14/14 passed**. These do **not**
constitute a full TypeScript build or an on-device WebGL test.

**Publish gate:** The original Vercel preview's last known READY
revision is still commit `27f557e` (October 27). The PR's newer
source is not deployed. GitHub Actions latest run observed was
`41299616353`, `startup_failure` with zero jobs: no test command
or compiler executed. Prior attempted Vercel preview calls returned
HTTP 402 `api-deployments-free-per-day` and retry-after 86400.
Do not bypass these checks with a static clone.

### 1 November — Eye foreground and renderer diagnostics; CI blocker clarified

Original `VetoWorldEye` incremental fixes in PR #689:

- `paint()` now skips hidden frames. Hiding the document cancels an
  already queued paint; foreground re-entry requests a redraw and
  resets the CPU fallback frame clock.
- The view-size observer has a resize-event fallback for embedded
  browsers without `ResizeObserver`, instead of throwing at mount.
- The **actual globe** now reports `3D / WEBGL` or `2D / SAFE`
  based on the renderer successfully created, including context loss
  and restoration. The status is about rendering technology only,
  **not** source readiness or trading approval.
- The top source chip now distinguishes official NASA/USGS event
  observations from published policy references and from zero
  events in the selected replay/filter window.
- Fifteen original committed source-contract tests were run against
  the latest connected GitHub files in an isolated JavaScript test
  harness: **15/15 passed**. Separately, nine actual Source AI
  selector function scenarios were exercised: **9/9 passed**.
  None of this proves full app integration, TypeScript compilation
  or Android GPU compatibility.

**CI diagnosis:** `.github/workflows/ci.yml` exists on main and
the feature branch and has build, typecheck and test job definitions,
but inspected GitHub Actions run `41300848160` concluded
`startup_failure` with **zero jobs**. No checkout, compiler,
build or tests began. This does not identify a TypeScript failure
and cannot safely be solved by changing test assertions or making
up a new workflow. Review repository Actions availability, private
repository billing/usage, organization policy and workflow run
message in GitHub settings as possible account-level causes.
**Do not assert any one cause without evidence.**

Vercel project `veto-command-preview` last confirmed READY commit
remains `27f557e`; new builds previously failed with HTTP 402
`api-deployments-free-per-day`. No replacement HTML site and no
release deployment were made.

Release gates still open: full `npm ci`, `npm run typecheck`,
`npm run test:command-mini`, full build, then real Android/iPhone
WebGL loss/restoration and multi-tab source recheck.

### 1 November — Authoritative Home evidence + WebGL reveal gate

**Existing PR #689 only. No clone, no production promotion.**

- Added `src/domain/veto-home-market-evidence.ts`: the Home
  public completed-candle display gate checks exact
  `HYPERLIQUID_PUBLIC_CLOSED` provenance, selected symbol/timeframe,
  finite observation/expiry/computation times, >=55 observed bars,
  last-bar close >0, last close timestamp, and matching analysis.
- A **received** invalid/null response clears prior readings,
  even when the previous reading was unexpired. Only a genuine thrown
  transport error can preserve the same-symbol/timeframe,
  still-valid reading. Existing market/Chart/LIVE handoff remains.
- The evidence gate was exercised with 15 behavior cases using the
  current GitHub TypeScript implementation's executable function
  bodies (type syntax removed for the isolated JS harness):
  **15/15 passed** — including wrong-asset, wrong-timeframe, stale,
  missing, spoofed-source, mismatched-analysis and error fallback.
- The isolated `veto-home-market-evidence` TypeScript module was
  also checked with `tsc 5.8.3 --noEmit --strict --target es2022`
  using a source-equivalent local copy. This is **not** a project
  typecheck.
- The original WebGL Eye now waits for a **successfully recreated**
  renderer before revealing its GPU canvas after a lost context.
  If WebGL recreation fails, the source-bound 2D view remains visible.
- Fifteen existing source-contract tests including Home/Chart,
  Eye/WebGL, navigation, mobile styling and renderer lifecycle
  were evaluated against the latest feature branch:
  **15/15 passed** in the isolated structural harness.

**Open release blockers:** GitHub Actions continues to report
`startup_failure` with 0 jobs (not a TypeScript or build result).
Vercel preview remains at its older READY build; the last checked
new-deploy attempt failed with API HTTP 402
`api-deployments-free-per-day`. No new public preview has been
published. For release, require actual `npm ci`, full
`npm run typecheck`, `npm run test:command-mini`,
`npm run build`, mobile Eye WebGL context-restoration test, and
six-workspace browser verification.

Do not report those gates as passed while service CI is unavailable.

### 1 November — One OHLCV verifier + resilient official world polling

- `src/domain/veto-home-market-evidence.ts` now **reuses** the
  original `verifyAutoChartBars` validator and rejects invalid,
  duplicate, missing, out-of-order, incomplete or inconsistent OHLCV
  histories. It requires the confirmed close to agree with the
  analysis's latest and time. Home no longer maintains a weaker
  independent candle-verification interpretation.
- The current validator and display gate were exercised together using
  their real function bodies from GitHub (only TypeScript annotations
  stripped in the isolated JS harness): **21/21 scenarios passed**.
  This is not the full repository build, compile or end-to-end QA.
- `src/components/world/use-world-events.ts` now allocates a new
  AbortController for every public NASA/USGS poll, avoids overlapping
  requests, pauses polling while hidden, cancels pending browser fetches
  upon backgrounding/unmount and rechecks upon returning to foreground.
  This fixes the previous single-controller lifetime: a timeout used
  to abort all later polls until the component was remounted.
- Two committed source-contract tests were executed against current
  original Eye, CSS, Source AI and official source hook: **2/2 passed**.
- Inspected earlier Vercel failed deployment logs: an October 27
  revision had TS4111 unsafe index accesses and TS2322 Fibonacci
  direction typing; another had a stale `verifyAutoChartBars` test
  assertion. Those old mismatches differ from the current source,
  and do not prove the latest branch compiles.
- GitHub Actions currently ends at `startup_failure` with **zero
  jobs**. Workflow `.github/workflows/ci.yml` exists and defines
  jobs; the exact account/policy admission failure is unconfirmed.
  Owner should inspect repository Actions settings and GitHub Billing
  > Actions spending/usage before attempting further workflow changes.
- The authenticated Vercel workspace's plan is **Hobby** and previous
  API attempts hit `api-deployments-free-per-day`. Its published
  Command Preview remains the older READY commit `27f557e`; this
  change is **not deployed**.
