# VETO ONE — Master Execution Plan / Engineering Charter

**Established:** 2026-11-05 · Asia/Tbilisi  
**Owner intent:** advance the real VETO ONE / VETO Charts product, not generate new detached mockups.  
**Repository:** `margaryanlabs/decision-command` (private)  
**Review branch:** `feature/veto-one-precision-ui-v25-20261105`  
**Tracked review:** draft PR #718  
**Reference checkpoint:** `docs/charts-v28/RELEASE_CHECKPOINT.md`  
**Initial V28 app snapshot:** `488170ab7fd6171aaebc07f025bac9bf23f2ba21`. This document itself will be a later docs-only commit.  
**Deployment:** latest V28 is *not* confirmed deployed. Old Render V23 URL is not V28.

## 0. Non-negotiable contract

1. Build **one market, one workspace**: a true chart-first research and decision environment where source evidence, hypotheses, historical context and explanations attach to the observed market chart. No fabricated live candles, simulated causal precision or fake AI certainty.
2. The user has delegated product taste, architecture and implementation sequencing; ordinary design changes and drafts need no repeated approval. Never touch production/main, billing, auth secrets, Supabase databases, trading orders, or a production domain without specific explicit approval.
3. **No version-number theater.** A new version label is not progress. Prefer fixing 1 important defect with an executable test over adding 10 unfinished modules.
4. Read the current GitHub branch/PR *before* each run. Never overwrite a newer commit. Respect unrelated maintainers; use a feature branch/draft PR for breaking or extensive changes.
5. Each scheduled execution is a bounded pass; it must finish in its actual run. GitHub is the durable memory between runs. No claim of work continuing inside a closed chat unless a scheduled automation actually executes.
6. Always separate **implemented**, **tested**, **deployed**, **reviewed**, and **ready for market**. A source file, a test definition and a published URL are different kinds of evidence.
7. "The only/best in the market" is an ambition, not a fact. No defensible exclusivity claim until measured competitor and customer validation.
8. Respect real exchange ToS, market attribution, privacy, accessibility, least privilege and deployment cost. A preview must not leak application credentials.
9. Full accuracy for a trading signal is not achievable; VETO must express uncertainty, source provenance and abstention. Never introduce automated real-money trade execution by default.

## 1. Starting position (verified GitHub; QA still unknown)

### Present in the repository, not independently release-verified
- Production React/SVG `VetoChartsExperience` re-used by an isolated Vite review entrypoint; Hyperliquid `candleSnapshot` retrieval and explicit closed OHLCV semantics.
- Chart exploration, manual levels/lines, contextual Candle X-Ray, evidence drilldown/Inspector/LENS, scenario workflows, Time Machine and retrospective event comparisons.
- V24 A/B candle measurement; V25 black/white terminal typography and chart/mobile tuning; V26 bilingual Quick Command; V27 source receipt; V28 compact mobile receipt.
- A range of Node and Playwright test sources exist; **do not assume they pass on the current head**.

### Observed blockers (2026-11-05)
- GitHub Actions `startup_failure`: CI not a verdict on code.
- Vercel creation for V25 preview returned HTTP 402, suspended subscription/payment requirement.
- Render My Workspace cannot add a static service (Hobby maximum 25).
- Existing Render V23 public preview and production must remain unchanged.
- No current verified V28 interactive public URL, exact-build Chromium screenshots or physical Android QA.

### Snapshot source of truth
- Exact application SHA for initial audit: `488170ab7fd6171aaebc07f025bac9bf23f2ba21`.
- All subsequent updates must record `head_before`, `head_after`, paths changed, commands actually executed, outcome, failures and next task.
- Existing checkpoint file is the primary baseline; this plan supersedes its order, not its factual deployment state.

## 2. The product we are trying to ship

### Product promise
**VETO ONE: Evidence-Native Market Workspace.**
Instead of "the AI says buy", show **what market evidence is observed, why VETO drew each line, which conditional scenarios follow, what would falsify them, how similar historical conditions behaved, and what is unknowable**. Human remains in control.

### Target primary user journeys
1. In under 15 seconds, choose BTC/ETH/SOL + interval, read latest **closed** quote timestamp/source status, and see the large usable price chart.
2. Click/tap a structure level, trend line, Fibonacci anchor or event: the precise origin candles, validation rule, invalidation condition, provenance and timestamp are available without moving to an unrelated screen.
3. Select any two observed candles A/B to measure actual close/volume/range differences. No future-bar leakage.
4. Open a scenario and immediately locate its trigger/invalidating level on the chart. Distinguish observed, pending, invalidated and not-supported outcomes.
5. Enter Replay, freeze the source prefix and scrub historical checkpoints; every explanation uses only data known then. Exit and return to the live workspace safely.
6. Ask VETO a narrowly scoped question about **this market slice**; answers cite visible evidence and explain abstention. Avoid magical probabilities and unsourced macro news.
7. Use the exact same workflows on a 360px Android touchscreen, keyboard-equipped desktop and in light/true-black theme.

### Definition of "WOW"
- Not gratuitous 3D, glows or floating cards. It is smooth, instant, precise interaction that makes market *causality legible*.
- A line "reveals its evidence": highlight anchors and timestamp, show compact receipt, let user inspect historical validity.
- Scenario paths are drawn only as explicitly labeled conditional hypotheses, with visible invalidation and non-executable status.
- Replay allows unambiguous comparison *what was visible then* versus *what happened later* without retrospective backfill presented as foresight.
- Typography stays exceptionally legible during 30–60 minute analytical sessions, not merely in a hero screenshot.

## 3. Mandatory cycle for every hourly automation run

### Before code (read-only)
1. Read current PR #718 state + head commit, recent commits, checkpoint and `VETO_ONE_MASTER_EXECUTION_PLAN.md`; if another actor advanced the branch, analyze their changes first.
2. Read `VETO_ONE_WORK_QUEUE.json` for task order / previous evidence. If its state and actual GitHub history differ, **trust GitHub code** and reconcile.
3. Pick **one atomic, meaningful issue** from the highest-priority unblocked gate. No broad aesthetic rewrite based on taste alone.
4. Read exact source, usages, existing tests and release blockers. If the code is already fixed, mark it with evidence and move on.

### Implement and verify
5. Make minimal coherent code changes in the **real component**; preserve market integrity/replay/source boundaries. Use an existing draft PR or stacked draft.
6. Add or strengthen a **test that could fail on the old bug**: pure domain test, chart rendering regression, accessibility, data-integrity invariant or Playwright.
7. Execute available tests. Start with fast targeted checks then full suites when the runtime supports them. Record exact command/exit status. **Do not say PASS without execution.**
8. Review source diff manually for accidental production change, secret exposure, look-ahead, undefined UI states and regressions in RU/EN + dark/light/mobile.
9. Commit with descriptive message; confirm new remote branch SHA and PR status; update work queue/checkpoint with real evidence if practical.

### Finish and chain
10. Append an entry to the durable run ledger, including task ID, before/after SHA, tests run, screenshots or links, blocker, confidence and next recommended task. If no code commit, record only a meaningful blocker; never manufacture progress.
11. Decide the next task from **gate priorities**, not from arbitrary version numbering. The next scheduled hourly run resumes here. A task may span several runs if real testing demonstrates it is unfinished.
12. Pause/refrain from deployment if authentication, payment, CI infrastructure, production approval or a missing environment blocks the action. Continue offline code audit in the next run.

### Failure protocol
- Missing tool or internet, 402/400, Git ref conflict or build failure: preserve all existing services. Do not delete or repoint a preview to hide a blocker.
- Unclear data provenance or future information leakage: fail closed / abstain.
- Tests are red: prioritize fixing red tests before building the next feature. Keep the PR draft.
- No improvement worth making? Stop that iteration and report truthful status rather than generating placeholder commits.

## 4. Delivery roadmap in strict gate order

Priority classes: **P0** = safety/release blocker, **P1** = critical core flow, **P2** = product quality, **P3** = differentiation. A later gate can be explored while an external-hosting gate is blocked, but cannot be declared complete.

### GATE A — Reproducible environment and public review [P0]
A1. Verify the exact branch head, dependency lockfile and Node/npm requirements; create deterministic build instructions with no unreviewed secrets.  
A2. Run `npm ci --no-audit --no-fund`, `npm run typecheck:charts`, `npm run test:auto-charts`, `npm run test:charts-security`, `npm run build:charts-review` and archive command+status. Use a safe isolated runtime; a GitHub workflow with `startup_failure` does not substitute.  
A3. Run `node scripts/prepare-charts-render-preview.mjs` and verify actual browser JS asset and exact React component markers; no screenshot-only index.  
A4. Get a **new separately-addressed V28+ interactive preview**: use an approved disposable old Render service only if a service-update method and identity exist; or clear a Render slot with explicit target selection; or restore an owner-approved Vercel subscription; or use another no-cost host if supported. Preserve V23 and production; autoDeploy off; pin commit.  
A5. Open public HTTPS preview on desktop and Android; verify URL, reachable route, rendered component, source warnings and SHA with observable evidence.  
**Gate proof:** exact revision, successful build/test output, valid public URL, screenshot, no runtime uncaught exceptions.  
**Current:** BLOCKED by hosting + missing execution environment.

### GATE B — Broken flows & integrity before aesthetics [P0/P1]
B1. Full TypeScript JSX/React props, route contracts and import resolution.  
B2. State invariants across market + timeframe switching: no stale cross-market selection, drawings, replay, scenarios or A/B anchors.  
B3. Source polling: no overlapping fetch races/ghost updates, cancellation handled, explicit last successful receipt, errors and recovery.  
B4. Historical causality: Replay freezes incoming data, scenario/Ask and object cards are evaluated at the frozen time; no future candles in A/B, insights, labels or comparison.  
B5. Quick Command accessibility: focus restore, dialog trap, keyboard action semantics, mobile More navigation, screen-reader discoverability.  
B6. Prove mobile Source Receipt never hides intervals, clips or pretends a price is live.  
B7. Ensure drawing Undo/Redo, pan/zoom, chart focus and controls survive view changes.  
**Gate proof:** failing-before/passing-after tests, no critical error cases, fixed diffs, no data mutation from navigation.

### GATE C — Chart-first interaction engine [P1]
C1. Large price canvas dominates viewport at 360/390/768/1440/1920; OHLCV header and axes remain clear.  
C2. Pan/pinch/zoom performance and anchored coordinates: no jumps, stale hover, accidental button taps or missed pointer cancel.  
C3. Candle selection: low-latency crosshair, tap/hover states, visible timestamps and exact source OHLCV.  
C4. Drawing tools: dedicated editing affordances, anchor snapping, accessible deletion, Undo/Redo, no hidden edit state.  
C5. Object density management: labels never overlap each other or candle bodies so aggressively that analysis becomes unreadable.  
C6. Scenarios/levels future-space visuals cannot be mistaken for generated future candles.  
C7. Object navigation: chart→evidence→chart preserves context; eliminate needless nested panels.  
**Gate proof:** gesture tests, profiler trace/budget, viewport screenshots and task completion.

### GATE D — VETO visual design system [P1/P2]
D1. Formal typography scale: brand, market quote, axis numerals, panel headings, prose, microcopy; consider tabular number alignment.  
D2. Only true-black and neutral-white backgrounds with carefully constrained semantic accents. Audit every legacy CSS layer for old cyan/blue/gradient spill.  
D3. Normalize spacing, density, corners, dividers, shadows and icon weights; no inconsistent card systems.  
D4. Refine market hero/asset switcher, tool rail, chart status, source chip, timeframe buttons and command palette.  
D5. Inspector/evidence layout: calm hierarchy and compact details, one clear primary action, no redundant badges.  
D6. Empty/loading/error/replay/partial data states deserve equal aesthetic quality.  
D7. Interaction animation is purposeful, no flashy 3D / blur cost on lower-end Android; respect reduced motion.  
D8. Pixel-precise, reviewed before/after screenshots for RU/EN × dark/light × 360/390/768/1440/1920.  
**Gate proof:** screenshot diff, manual review notes, contrast checks, zero horizontal overflow.

### GATE E — Source-backed explainable intelligence [P1/P2]
E1. Every displayed auto level, trendline, Fibonacci, structure/event has evidence ID, algorithm/version, anchor close-times, as-of slice, status and invalidation.  
E2. "Why this line?" selects/illuminates actual anchors on chart, not another unrelated card.  
E3. Evidence hierarchy: observed market input → detected feature → rule/inference → conditional implication → limitation. No inverted causality.  
E4. A/B measurements use observed historical data, handle zero denominator and disclose units/timeframe.  
E5. AI Ask grounds every meaningful conclusion in exact slice; if sources missing, abstain rather than hallucinate.  
E6. Distinguish "structure was observed" from "trade will succeed". No invented win-rate, 95% confidence or institutional endorsement.  
**Gate proof:** deterministic fixtures + source pointers + adversarial no-data tests + UI audit.

### GATE F — Scenarios, hypotheses and decision research [P2]
F1. Scenario contains condition, trigger, invalidation, as-of time, source evidence and status.  
F2. Chart attaches scenario pathways only as visual hypotheses, not forecast OHLCV.  
F3. When levels break, state transitions must be source-backed and update or retire previous hypotheses.  
F4. Explain whether and why no scenario can be issued.  
F5. Compare two alternative scenarios fairly with symmetric evidence and explicit uncertainty.  
F6. Record reproducible "what would change VETO's mind" rather than just BUY/SELL slogans.  
**Gate proof:** forward-only scenario lifecycle tests and meaningful user task results.

### GATE G — Time Machine / market memory [P2]
G1. Replay controls show frozen timestamp, prefix, data period and no live execution confusion.  
G2. Fast rewind/scrub and stable viewport; candle count and evidence respond correctly to checkpoints.  
G3. Time Capsule snapshots store provenance, no contaminated "future" labels.  
G4. Before/after event analyses separate retrospective outcomes from ex-ante available evidence.  
G5. Export a reproducible research receipt (symbol, timeframe, timestamp, configuration, source, checks) without secrets or investment advice.  
G6. Memory/replay state reset is deterministic when switching markets or live mode.  
**Gate proof:** replay invariants at every checkpoint plus browser/video audit.

### GATE H — Mobile, accessibility, performance [P0/P1]
H1. Test Android 360px and 390px first-fold, large zoom/keyboard, safe areas and bottom dock.  
H2. Touch target minimum ~40–44px for important controls where possible, no accidental double tap or click-through.  
H3. Virtual keyboard does not cover Ask input or remove a close/return path; fixed panels adapt via viewport.  
H4. Dark/light contrast, keyboard-only operation, semantics/aria-live announcements, focus trap/return, screen-reader labels, locale.  
H5. Long sessions: no memory leak, costly rerender on pointermove, stalled scroll or janky gestures.  
H6. Load and stale-refresh feedback; error recovery never fabricates a cached "current" price.  
H7. Responsive review at 360/390/768/900/1024/1440/1920; physical mid-range Android is required for final certification.  
**Gate proof:** browser metrics/screenshots, accessibility report, real-device recording.

### GATE I — Security, operational trust and launch [P0/P2]
I1. Check build output for secrets, unsafe routes, test fixture injection and unauthorized network calls.  
I2. Provenance and version badges do not claim a provider-certified live market. Document provider rates/outages.  
I3. Segregate public preview from authenticated VETO and Supabase; never connect production keys for visual testing.  
I4. Add/repair CI checks when account runner resumes; protect reviewed drafts and avoid untested merge.  
I5. Nonfatal error recovery, useful support diagnostics and observability, privacy and data retention reviewed.  
I6. Separate legal/product suitability review of trading-related text from UI evaluation.  
I7. Decision to release requires exact commit + QA signoff + owner explicit approval.  
**Gate proof:** release packet with dated test logs, reviewed screenshot set, security signoff and known limitations.

### GATE J — Competitive differentiation and real market validation [P3]
J1. Evaluate real target jobs against current category alternatives (charting, auto-analysis, market analytics, AI copilots) using verifiable, dated user-test evidence. No unsubstantiated "we win".  
J2. Demonstrate a unique **Evidence Trace**: object-to-anchors-to-rules-to-historical replay, one gesture at a time.  
J3. Demonstrate **Scenario Lab with falsifiable hypotheses**, not cosmetic arrows.  
J4. Demonstrate **time-causal replay** and why an earlier verdict was or was not justified, measured over held-out data.  
J5. Interview and observe real traders/researchers, measure completion, confusion, repeat usage and willingness to pay.  
J6. Trim weak modules until the core workflow is unmistakably excellent.  
**Gate proof:** measured improvements and a precise defensible positioning statement, not merely internal enthusiasm.

## 5. Work queue: first 15 concrete atomic tasks

| Rank | ID | Objective | Proof / acceptance | Dependency |
| --- | --- | --- | --- | --- |
| 01 | QA-01 | Verify V28 head, package and build prerequisites | exact commands, exit outcomes, logs | none |
| 02 | QA-02 | Run chart TypeScript, fix first real compiler defect | actual successful typecheck | QA-01 |
| 03 | QA-03 | Run auto-chart + security tests, fix highest-risk failing invariant | actual Node test output and diff | QA-01 |
| 04 | QA-04 | Produce isolated Vite artifact with exact SHA | manifest, bundle markers, artifacts | QA-02 |
| 05 | QA-05 | Enable preview without replacing V23/main | verified HTTPS review URL; no new billing | hosting access |
| 06 | QA-06 | Run real Chromium 5-width smoke test | logs, screenshots, no JS exceptions | QA-04 |
| 07 | UI-01 | Audit viewport clipping, overflow and dock obstruction | 360–1920px before/after | QA-06 |
| 08 | UI-02 | Repair mobile source receipt and timeframe layout if regression proven | mobile geometry test | QA-06 |
| 09 | UI-03 | Repair Quick Command focus/keyboard/selection issues | browser interaction proof | QA-06 |
| 10 | CHART-01 | Audit pin/zoom/pan and no crosshair jump on Android | gesture tests and screen capture | QA-06 |
| 11 | DATA-01 | Guard stale/replay/refresh source transitions | fake-503/retry and no future leak tests | QA-03 |
| 12 | EVID-01 | Make one chart object explain its anchors in place | source receipt + UI clickthrough | CHART-01 |
| 13 | REP-01 | Verify Time Machine freeze and historical Ask | bounded tests/checkpoint evidence | QA-03 |
| 14 | PERF-01 | Profile chart pointer render and chart memory | measurable before/after trace | QA-06 |
| 15 | RELEASE-01 | Build release scorecard and decision packet | no unsupported PASS claims | prior gates |

Order is dynamic only when an objective is blocked or already verified. Update it with concrete evidence, not by ticking rows after writing a plan.

## 6. Objective scorecard (100 maximum; **not currently assessed**)

| Category | Weight | What earns points |
| --- | ---: | --- |
| Evidence/data integrity | 20 | source receipt, no look-ahead, errors/abstentions, reproducibility |
| Chart interactions and precision | 20 | performant pan/zoom/draw/inspect, stable A/B/replay |
| UX task success | 15 | user completes workflows quickly without confusing menus |
| Visual craft | 15 | cohesive black/white, hierarchy, density, states, responsive |
| Explainability/decision value | 15 | traceable evidence, falsifiable scenarios, honest uncertainty |
| Mobile/accessibility | 10 | Android interaction, 360px, keyboard, semantics, contrast |
| Operational readiness | 5 | exact build, security, reproducible preview, rollback |

A score of **90+/100** is a *target for review*, **not an automatically inferred grade**. A single severe P0 data-integrity/security issue means **NO-GO regardless of total**. Any score must cite screenshot, test, trace or user-task evidence.

## 7. Quality bars: concrete and falsifiable

- No horizontal page overflow at 360/390/768/1440/1920.
- On widths <=900, actual observed chart begins close to first fold and remains at least 400px high in standard browser QA, unless the test and design are intentionally updated with equivalent or better usability evidence.
- UI has fully working RU and EN labels for primary user paths, not mixed strings beyond intentional brand terms.
- Closed candles always have real market timestamps. Invalid/stale sources cannot be rendered as current verified actionable evidence.
- "A/B" only compares two actual closed candles in the known prefix, rejects reversed or unavailable timestamps.
- Charts remain interactive after switching market, timeframe, theme, replay and panel modes.
- Every modal/tray can be closed with pointer and keyboard; focus is not stranded.
- No visible fabricated prices, fabricated AI confidence or fictional provider availability.
- No production domain, secrets or real orders affected during development.

## 8. Design rules for future autonomous decisions

- Main chart gets >50% of attention/space; overlays are contextual and temporary. Data ≫ decoration.
- Accent color has explicit meaning; do not use orange/red/green for meaningless chrome.
- Use well-spaced, aligned tabular numerals for price and time; avoid ultrathin type on mobile.
- Charts should feel like a research instrument: consistent rulers, precise annotations, proportional hierarchy.
- Avoid large blocking modals over time-critical chart information unless explicitly requested.
- Every beautiful surface must show meaningful content, a source limitation or an honest empty state.
- Effects: optical transitions, anchor illumination and historical scrubbing are useful; gratuitous glows, tilt, parallax/3D that hides evidence are not.
- Build error states with the same care as the happy path.

## 9. Runtime and infrastructure rules

- Prefer `npm ci` pinned to the actual `package-lock.json`; no dependency upgrades merely to chase aesthetics.
- Existing `build:charts-render` runs source/security/build and probe checks. **Inspect its actual output before trusting its name.**
- Maintain one immutable preview per release checkpoint where possible. Never overwrite existing historical V23 without explicit direction.
- Render Hobby is full; prior request to use an **unneeded** preview is authorized in principle, but actual service identity and safe update mechanism must be verified. Do not delete an actively used service or assume its name proves it disposable.
- Vercel 402 requires account owner intervention; do not work around payment limits.
- If cloud execution is unavailable, GitHub source/test improvements may proceed, but final QA stays unverified.
- Single independent automation has at most an **hourly** cadence. No false claim of continuous overnight CPU work. If scheduled tasks fail, stop promises and surface blocker.

## 10. Persistent run log format

Append a compact entry in `docs/charts-v28/RUN_LEDGER.md` when an actual code/test or blocker result occurs:

```text
Date (UTC + Asia/Tbilisi):
Task ID and gate:
GitHub base SHA → new SHA:
Files changed / PR:
Before defect:
Change:
Commands executed + exit status (or explicitly NOT RUN):
Evidence artifacts (URL, screenshot, test log, exact ref):
Regression / risk reviewed:
Remaining blocker:
Next task:
```

Never transform test **source code** into a claim the test **ran**. Never treat `startup_failure` as a passing build.

## 11. Milestones and stop/go decisions

**M0 · Audit ready:** exact current SHA, changelog, plan, available build environment, runnable test commands.  
**M1 · Review ready:** isolated live exact-source URL, clean typecheck/tests, five-width screenshots and proven chart interactions.  
**M2 · Experience ready:** source/evidence/AI/replay and all core mobile tasks validated in real browser and on phone.  
**M3 · Market beta ready:** risk/security checklist, trustworthy provenance, real user-task feedback and deliberate scope reduction.  
**M4 · Launch decision:** owner approves merge/deployment after all critical gates; never autonomous live trading.

**Every automation run should maximize verifiable progress against these milestones. Do the work, test, commit, record, choose next.**
