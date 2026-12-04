# Mobile commercial acceptance — P0.25

## Current status: HOLD

Observed revision before this gate: `48d205595567564ab253c5528cb4047fb9276c02` (PR #1018).
GitHub Actions run [47127405470](https://github.com/margaryanlabs/decision-command/actions/runs/47127405470): startup_failure, no jobs returned. Root cause not available in job logs. PR reported mergeable, not accepted. No merge or deployment.

Exact local copies of the comparison render policy, performance metrics, interaction plan and document workspace test pairs matched the eight Git blobs at that revision. Node v22.16.0 ran 12/12 isolated tests successfully. This runtime is older than the declared >=22.21.1 requirement. The environment could not resolve GitHub/npm; no complete checkout, dependency installation, generated chart source, Vite build or browser acceptance was performed.

## Single machine gate
From a clean checkout of the intended commit, with the declared Node version and existing mobile dependencies/browser already installed:

```sh
cd mobile
npm run qa:acceptance
```

Runs registered unit tests, staged-source compile, static HTTP smoke, existing browser matrix plus live chart geometry, performance and CDP interaction, and strict canonical read-only API preflight. Stops on first blocked stage. Creates an isolated JSON report directory per invocation. Does not install dependencies, create paid infrastructure, activate feature flags at build time, or deploy. The three live QA flags only activate test scenarios. Machine PASS is not commercial acceptance; performance receipts contain measurements, not an approved device SLA. Manual tests remain NOT_TESTED.

## Release matrix
| Area | Current disposition |
| --- | --- |
| Charts rendering, AutoScale, multi-chart, gestures | Changes committed; full build and live device QA pending |
| AI & CoPilot context, Composer, evidence | Changes committed; integrated authenticated flow pending |
| Invest, Portfolio, EYE | Existing navigation and workspaces; full route/financial acceptance pending |
| Voice, CSV, PNG/PDF | Local inspection and gated private components; semantic document/voice acceptance pending |
| Auth, entitlements, two-user isolation | Authenticated acceptance required; anonymous preflight insufficient |
| PWA, Android, iOS, Fold | Existing build paths; actual physical-device checks required |
| Production | HOLD until machine checks, manual acceptance and owner review |


## R19C7 — Master Plan reconciliation (2026-12-04)

Reviewed development revision: `7e21ccf577ac2c91aa59fc73d23a9b204ae0c941`. Source and tracked-file audit only; not a release sign-off. Earlier isolated test reports remain scoped to their individual revisions.

| Requirement group | Source disposition | Remaining acceptance or development |
| --- | --- | --- |
| PWA / install / offline / updates / icons | Candidate shell and existing checks | Combined build, real installation, update, offline and recovery |
| Native Android / iOS | Build adapters present | Signed APK/IPA and physical devices; no app-store acceptance |
| Signature UI / RU-EN / Dark-Light | Partial source integration | Full screen matrix, contrast, touch, original chart and keyboard checks |
| Charts / candles / AutoScale / timeframe | Pinned original engine + mobile recovery | Real market, full-height geometry, scale, axes, independent viewports |
| Drawings / Multi-Chart / Replay / AutoCharts | Partial staged integration | Native gesture and original rendering/math regression |
| AI dialogue / Evidence / reasoning | Client candidate; native server candidate | Authenticated actual replies, evidence, routing, ordinary-user contract |
| Hybrid / models / depth / credits | Preview controls gated | Latest Hybrid contract, streaming/edit/retry, server wallet, ledger, payments and entitlements |
| CoPilot / Point & Ask / adaptive panes | Local context and return-layout candidate | Exact-object server action, live cross-device scope and physical Fold |
| Observer / Risk Guardian / Watch | Local foreground projections | Server watch admission, background alerts, authoritative outcomes and risk review |
| Financial Memory / Time Machine | Checkpoint and loaded-dialogue projection | Owner memory synchronization and independent archive validation |
| EYE / Global Markets | Partial pinned data and explicit source requests | Live source/CORS/rights, latest EYE, event map/impact/calendar gaps |
| Invest | Manual DCF and sensitivity | Verified SEC fundamentals and current multi-asset source acceptance |
| Portfolio | Hypothetical What-If and local drafts | Actual ledger, benchmark, drawdown, exposures, stress and cross-device history |
| Activity / You / Identity | Local and gated account views | Real two-account isolation, RLS, subscription rights, session expiry |
| Voice / attachments / private documents | Local intake and private seam | Authorized voice/document gateway, consent, retention, device camera/mic |
| Native lifecycle / push / haptics | Partial or gated | Actual native Back/Escape, lifecycle, consent and notification delivery |
| Performance / resources | Local bounded controls | Measured browser/device memory, frames, battery and network |
| Release / commercial acceptance | HOLD | Supported Node, dependencies/lock, full suite, compile, HTTP, browser, API, owner approval |

108 test files registered; 109 tracked. The only unregistered original is the pinned Global stream-pool upstream test, with its registered mobile adaptation. No missing or duplicate registrations. Registered integration source hashes match the reviewed Git tree; corrected one outdated AI visual adapter hash in upstream-inventory.json, preserving previous hash and original upstream pin. Added regression guards to existing integration-registry.test.mjs. Static checks used GitHub tracked-tree metadata; new Node tests and full suite not executed. Parallel PR heads observed individually and stored in upstream-inventory.json: #1044 247d67e20bb2 (open, draft=true); #1045 82cc3222d08c (open, draft=true); #1038 b9a7ec0f5cbb (open, draft=true); #1018 23eaebb2e16b (open, draft=true). These are observations, not admission or automatic merges.

No mobile/package-lock.json in the reviewed tree (root lock exists); no verified supported-runner build. No latest upstream runtime acceptance, no changed flags, no deployments. This matrix covers the repository addendum and existing registries, not a claim to have recovered every historical chat-only requirement. Commercial HOLD.

## R20A — Hybrid Native First contract candidate
Reviewed PR #1044 at 964f826755ce3d1e297a9a1aab3929e475482b03 (draft, not an admitted release). The stateless unified_turn contract is distinct from current contextual_ask/dialogue_ask; general questions may return GENERAL_ENGINE_REQUIRED, not a conversational answer. Copied exact canonical request validator. New pure adapter strips chart scope for auto/general, keeps exact pilot scope for explicit financial, disallows storage/history/provider fields, distinguishes BLOCKED/gap and validated NATIVE_RESPONSE, rejects external calls/execution authority and delegates inner evidence validation. Deliberately narrower than server: no persistent requests, context reuse, or external response. Existing reply verifier is an injected dependency; tests use a synthetic verifier, not live financial evidence. Six actual Node v22.16.0 tests passed with exact blob hashes f4b72579df53975615b444b166119137fab55cbc and 88ac3d9cfbe4c43e0b18abd874c1175c120e5d5b, canonical validator a0190caeb6122c31d6004c9f7b99e767f2eb247e. Registered tests; no UI or transport activation, server flags, merges, wallet changes or deploy. Live unified-turn gateway, recovery and general engine admission pending. Commercial HOLD.

## R20B — Current-turn scope hardening
Reviewed Hybrid #1044 at `952887275b907cb75a134b022cc98656d1aeea90`; canonical request validator unchanged. Stateless mobile adapter rejects unexpected instrument replies to auto/unscoped financial commands, conflicting explicit instruments, concept/followup replies without admitted context, and general-mode financial routing gaps. Unicode question limit counts code points. Nine isolated JavaScript test groups passed using adapted TypeScript validator and assertion runner, not native Node or live gateway. Existing suite registration retained. Adapter remains inactive; no live API, model activation, credits, wallet, deployment or owner acceptance. Next: verified transport and authenticated evidence integration after upstream admission. Commercial HOLD.

## MFE-001–022 — CEO First Experience addendum (2026-12-04)
Source audit at 38529b8914870da648b88e6b67a47fbc831ceb3e; new section mobileFirstExperience in integration-registry.json maps all 22 directive sections and server dependencies. Preserve R18/R19/R20 and existing acceptance gates. First candidate implements one-time bilingual three-scene modal, explicit guest/skip, enabled existing sign-in route and existing website registration link, original VETO mark and theme tokens, reduced motion, no timed delay or account/credit grant. Only device-level completion marker is persisted; storage denial remains nonblocking. Existing in-memory auth deliberately unchanged; no session restoration claimed. Public naming already correct in manifest and HTML; EYE unchanged. Nine prior R20B JS checks remain distinct. Five new isolated simulated JS test groups passed; browser regression extended but not executed. Full compile, browser, security and physical/owner acceptance pending. No production or preview deployment, paid resources, auth flags, wallet or server changes. Next MFE: initial bootstrap splash and capability-aware activation, then owner-scoped preferences and Hybrid server admission. Commercial HOLD.

## MFE-004 — Signature bootstrap splash
Static HTML shell uses exact original SVG geometry, Obsidian/Platinum, Burgundy glow and reduced motion. Same-origin external launch.js keeps script CSP unchanged, uses only existing visual preferences, removes the shell at first React layout commit without a minimum duration, and offers retry on startup script failure or 15-second recovery deadline. Existing static-only service worker manifest includes launch.js. Added three injected DOM/timer test groups to existing first-experience suite; those and five previous groups passed in isolated JS simulation, not native Node/browser. Added unexecuted browser/HTTP smoke assertions. Cold/offline full app startup, native splash, session restoration and physical acceptance remain open. No deployment, identity or commercial activation. Next: capability-aware activation and R20C. Commercial HOLD.

## MFE-007 / MFE-010A — Optional session preferences and first observed research
Added strict optional interests, experience and goals with save/skip/edit/delete in existing verified You workspace. Session-epoch scoped, no localStorage, server writes, access restrictions or telemetry. Existing eligible BTC/ETH/SOL prompts can only be reordered by goal; explicit chart context takes precedence. Non-crypto interests point to existing Markets navigation, no unsupported research promises. Monotonic in-memory elapsed time from verified identity render to first existing validated observed research receipt; archived/unavailable data not counted, no fake success, not a server analytics metric or measurement of subjective usefulness. Five isolated JS test groups passed with adapted assertion runner; full Node, browser, physical and two-account acceptance pending. Native registration, durable personalization, first-value analytics and general Hybrid remain open. No flags, deployments, new paid resources or server mutation. Commercial HOLD.

## R20C — protected stateless Hybrid native transport candidate
Reviewed Hybrid #1044 head 713ad54380b0c0e839827d83197ceb83c15c92c7; exact canonical validator unchanged. Existing authenticated consumer gateway admits unified_turn only under server flag VETO_UHI_NATIVE_GATEWAY_ENABLED. Added default-off mobile VITE_MOBILE_UHI_NATIVE_ENABLED, strict stateless envelope, existing bearer/CORS/abort/identity controller reuse, dedicated verified identity method and receipt decoding, no implicit fallback, 404 classified as closed, and pre/post session checks. Legacy dialogue and wallet routes unchanged. 14/14 isolated JS groups (9 previous, 5 new) passed with adapted TS and assertion runner, not actual Node or hosted API. No UI activation, persisted turns, external models, credits, flag change, deploy or paid resources. Current Hybrid commercial SQL/entitlement remains RELEASE HOLD. Next R20D: controlled AI Home UI admission and real gateway acceptance before activation.

## R20D / MFE-009A — independent Native First home admission
Added explicit default-off entry in existing authorized AI toolbar, excluded when CoPilot, selected symbol, seed, history, attachment, voice or legacy request is active. Separate modal uses exact auto intent/no scope, three supported localized commands, existing identity unifiedRequest and existing validated Answer renderer. No auto-send, implicit fallback, shared archive, chart snapshot, first-value event or provider mode activation. Blocked/unavailable/partial results remain distinct; close/unmount aborts waiting, session/locale key prevents reuse. 17/17 isolated JS groups (14 earlier + 3 new) passed using adapted TS/assertions; JSX build, hosted gateway, authenticated browser and physical QA not executed. No server flags, deploy, new resources or wallet change. Next: browser/contract QA and return experience; external models/credits remain gated. Commercial HOLD.

## MFE-013A — public workspace return and private session continuity
Restore last explicitly selected public top-level AI/Markets/Charts tab only after onboarding. User can disable resume in Settings. Private tabs reset stored route to AI; no account/session IDs, ticker, query, chart object, split context or research persisted. Existing scoped activity provides small authorized AI welcome summary and explicit saved conversation history action; no fake watchlist, personal brief, notification or auto server read. Existing workspace scope and auth gates unchanged. Added three regression groups to existing continuity suite; 8/8 isolated JS groups passed using adapted assertions (not Node/browser). Browser smoke now covers public tab reload and opt-out but not executed. Durable authenticated sessions, private cross-device state, real server personalization and physical acceptance pending. No deploy, commercial activation or new resources. Next MFE-014 notification admission and R19/R20 integration review. Commercial HOLD.

## MFE-014A — Unified Activity and notification admission
Added four actual session category counts/filters, explicit account notification availability, page-scoped unread summary, cancellable read, distinct read failures and exact known Hyperliquid Observer market handoff. No guessed venue/timeframe for other events; existing Decision history stays separate. Existing owner-verified price alert RPC remains read-only and default-off as before. No mark-read, frequency mutation, push permission, background monitor, hypothesis lifecycle or commercial/security event claim. 11/11 isolated JS groups (7 existing activity + 4 new) passed with adapted assertions, not native Node/browser. Browser/real account validation remains pending. No server mutation, deploy, flag change or new expense. Commercial HOLD.

## MFE-015A — premium comparison and honest wallet state
Reviewed Hybrid #1044 at 713ad54380b0c0e839827d83197ceb83c15c92c7. Added default-off verified-account comparison of CEO proposal (FREE/PLUS/PRO/RESEARCH, seven-day 100-credit welcome) explicitly not for sale; no inference of AI entitlement from Charts and no trial/upgrade/credit mutation. Existing wallet v1 only reports available and held, so percentage, 80% notice, renewal and reset remain unknown; no fabricated denominator or consumption. Existing read-only balance remains, including true server zero. Six isolated JS groups passed using adapted assertions, not Node/browser. MFE-008 stays BLOCKED_HYBRID. No real purchase, server flags, new resource or deployment. Next MFE-016 account/privacy and integration QA. Commercial HOLD.

## MFE-016A — account privacy and local data controls
Added explicit preferences-only JSON preview/copy, optional verified current-session research profile, confirmed interface reset (EN, dark, 50% split preference, no public resume), and links to existing Privacy and Support routes verified in route tree. No account identifier, token, email, financial record, selected ticker or draft in export. Full account export/deletion, biometric and remote session management not connected; support link does not submit requests. Existing auth and account isolation unchanged. 11/11 isolated JS groups (8 existing + 3 new) passed with adapted assertions, not Node/browser. Clipboard and native acceptance not run. No server mutation, flags, deployment or new expense. Commercial HOLD.

## MFE-017A — native interaction details
Added contextual header back/keyboard dismissal and scoped Escape hierarchy (modal owns its own handling; no composition, repeats or modifiers intercepted). Existing nested room and CoPilot returns reused; optional close secondary preserves active workspace. Existing PWA settings exposes user-invoked Web Share only where supported, canonical public URL only, no private route, no automatic sharing or new plugin dependency. Existing keyboard/Fold layout retained. 15/15 isolated JS groups (12 existing + 3 new) passed with adapted assertion runner, not native Node/browser. No Android system back bridge, native haptic/share fallback, new deep links or device acceptance. No new resources, deploy, server flag changes. Commercial HOLD.

## MFE-018/019A — unified public naming and observed journey diagnostics
Introduced frozen public brand/display names consumed by Mobile header, welcome, market links, research room headings, Charts link and public share. Original EYE and HELIX names retained; no route or product ID rename, static manifest and HTML already match. Added default-off local-only diagnostics for app mount, previously completed welcome marker, welcome completion, browser appinstalled event, current verified session, first validated observed receipt latency and opening validated saved history. Private diagnostics clear on identity change and view excludes epoch. No user IDs, assets, prompt, provider, telemetry, persistent tracking, conversion or retention claim; existing analytics transport not confirmed. 8/8 isolated JS test groups (5 prior + 3 new) passed adapted assertions, not Node/browser. Full integrated acceptance pending. No server flags, deploy, or expenses. Next MFE-021 integrated QA and blocker remediation before consolidated preview. Commercial HOLD.

## MFE-021A — integrated source review and CI blocker
Reviewed head 0e39eab06cdd7799e52ce2d6049c1c6bf652c293; push workflow run 47314177011 returned startup_failure with zero jobs; pull_request run absent. Do not infer build/test success or cause. Fixed index-based header selectors in Chromium smoke after contextual back introduction, explicit keyboard dismissal pointer focus retention, cold-start JS resource filter and modal reload wait, cancel of editing a saved profile (no accidental deletion), and stale settings export preview invalidation. Re-ran 15 native and 9 personalization/brand/journey isolated test groups with adapted JS assertions; checked header selector source consistency. Full Node, Vite, Chromium, authenticated and physical QA not executed. Existing registry test suite 111 registered/112 tracked unchanged. Commercial HOLD; no deployment or resource changes.

## MFE-021B — Charts / AI / CoPilot / Fusion isolation review
Push workflow run 47316466690 on 8a4e4b4159fbe0ad45c643bb9f5cf389637801da again startup_failure with no jobs. Scoped selected AI snapshot instrument and evidence together under the existing workspace owner/admission key (default BTC on new scope, no prior snapshot); foreground gate applied to local Watch receipt callbacks as well as Observer. Strict instrument, nonnegative integer epoch and bounded id for session drafts. Point/EYE navigation only after draft admission; EYE receipt appended after successful handoff preparation. 5 bridge + 12 workspace/return/privacy + 7 Observer isolated JS groups passed using adapted assertions and extracted source functions (not full Node or runtime build). No new flags, deployments, resources or costs. Commercial HOLD; actual chart geometry, real gateway and physical checks remain not tested.

## MFE-021C — selective Global renderer recovery
Compared draft Global 79f3ea74baca4b8ace1d8d93c1d6dd58a7be1fe1 to Mobile. Gesture frames and mini plot range unchanged. Exact new price viewport and visual priority blobs pinned; stage adapter uses canonical resolveLivePlotFrame and retains Mobile positive manual-scale guard. Unrepresentable live expansion withheld instead of blanking closed history. Mobile height budget clamps transient offsets and invalid geometry. Nine isolated groups passed extracted/type-adapted source kernels (7 AutoScale + 2 new recovery/priority), not full Node, stage or browser. Prior preview verification historical only. Commercial HOLD, no deploy or new expense.
