# VETO Design System 2.0 — Unified Terminal Contract

**Status:** P0 foundation implemented on a separate branch. The broader
visual migration is NOT finished and has not been visually verified in a
browser. This is VETO Intelligence / Decision Command, NOT VETO Sport.

## Source-of-truth audit (October 9, 2026)

The main frontend is one TanStack Router/React app, NOT disconnected apps.
Its shared routes use `src/components/shell/app-shell.tsx`; public pages use
`src/components/public/public-nav.tsx`. The authenticated five-stop journey
is Decision / Markets / Portfolio / Agent / Research, with specialist surfaces
behind one disclosure. Real data hooks feed Markets, Decision, Research and
risk UI; design must not reinterpret risk/execution authority.

The visual architecture has accumulated ten independently loaded global CSS
files, including `veto-command-polish.css` (about 5.6k lines and more than
1,100 `!important` declarations) and `institutional-workstation.css`
(about 1.7k lines and 400+ `!important` declarations). These are the
principal maintainability blockers. Their style overrides must be retired
incrementally and visual-regression-tested, not deleted wholesale.

**Observed code bug:** four command-family stylesheets combined `hsl(var(--x))`
with HEX-valued CSS variables such as `--primary: #ff553d`. 110 syntactically
incompatible declarations across command cockpit, decision replay, live theatre
and intelligence show have been converted to standards-compliant `var(--x)`
and `color-mix(in srgb, var(--x) N%, transparent)`. Check supported browser
targets before adopting any further advanced CSS functions.

**Observed order bug:** `responsive-safety.css` declared that it must load
last, but previously several overriding presentation layers followed it.
The root head stylesheet order is now base -> client/portfolio/ops ->
decision/red/institutional/polish -> design system -> responsive safety.

**Existing behavior verified in code:** `I18nProvider` already synchronizes
`document.documentElement.lang` and `dir` with the locale (including Arabic
RTL). Do NOT duplicate these effects. Public navigation offered 14 language
choices, but authenticated shell offered only EN/RU buttons; both now expose
the same options. Many individual views still contain only EN/RU prose, so
other locales correctly fall back to English. This is not full 14-language
translation and should not be marketed as such.

## Visual direction

VETO is a risk-first institutional terminal, not a crypto casino.
Deep black / white hierarchy / restrained VETO red / restrained information
motion. Brand red signals action and authority; evidence semantics must be
legible by TEXT and shape as well as positive/warning/negative tone.

Preserve:
- Public: entry / transparency / education / pricing.
- Authenticated: five-stop persistent desktop+mobile journey.
- Institutional: permission-gated operational workspace; keep its controls.
- Dense specialized views (God's Eye / execution / model governance): retain
  their distinct information architecture, share the same shell and tokens.

## Implemented P0

- `src/veto-design-system.css`: non-destructive semantic brand, positive,
  negative, warning, evidence, unavailable, text, border, radius, typographic,
  focus-ring and evidence-status CSS contracts.
- `Panel`, `Stat`, and `Tag` in `shared/primitives.tsx` are connected to
  these contracts, propagating readable labels across existing feature views
  without changing data hooks or order controls.
- An accessible select in BOTH private sidebar and topbar uses the existing
  `LOCALE_OPTIONS` array. On mobile the same choices appear in the drawer.
- `src/domain/evidence-presentation.ts` maps data to LIVE/DELAYED/STALE/
  UNAVAILABLE conservatively. `MarketStateStrip` reuses the existing
  `SAFETY_MAX_AGE_MS` and trusted state; no market truth is manufactured.
- Tiny 7px bottom-navigation labels on narrow phones increased to 10px.
- `tests/design-system-contract.test.mjs` and
  `tests/evidence-presentation.test.mjs` enforce critical invariants.
  `npm run test:design-system` is now part of `prebuild`.

## Invariants / user safety

1. Presentation may never promote STALE/UNAVAILABLE to LIVE.
2. `runtime === LIVE` by itself is not proof each market dataset is fresh.
3. Aesthetic decisions may not alter `WAIT/ENTER/VETO`, pretrade authority,
   source provenance, risk admission, positions or live execution.
4. Public and private routes may look different but must share color roles,
   typography, focus accessibility, motion safety and navigation vocabulary.
5. Keep server-side auth and operator access checks; CSS cannot grant access.
6. Preserve RTL and locale fallback; never promise complete translations where
   only EN/RU strings are implemented.
7. Fix contrast/font sizes at 320px, 375px, 768px, 1024px, desktop and Fold
   widths based on rendered screenshots, not code inspection alone.
8. Never use `!important` as the default solution for design regressions.
9. Preserve dark-theme accessibility in keyboard focus, icon-only controls,
   reduced-motion preference and touch targets.

## Next visual migration in feature-scoped PRs

1. **P1:** Render/screenshots audit for public home, Live, Markets, Decision,
   Portfolio, Agent, Research, God's Eye, Academy, Model Governance, and
   Operator at desktop/iPhone/Fold/landscape and RTL; check both loading
   and no-data states. A code-only audit cannot certify visual outcomes.
2. **P1:** Replace duplicate CSS selector families with a typed shared Panel,
   Header, Tabs, Badge, DataQualityClock and Drawer variants; remove isolated
   hardcoded color/spacing values only with before/after references.
3. **P1:** Fix semantic type hierarchy: main action, economic PnL loss,
   risk VETO, source degradation and decorative red need distinct visual codes.
4. **P2:** Migrate CSS architecture to cascade layers and eliminate legacy
   important overrides with route-based screenshot diffs.
5. **P2:** Replace remaining 8/9px financial annotations with readable font
   tokens; validate overflow and keyboard tab order in all core flows.
6. **P2:** Complete translations for advertised locales or explicitly mark
   English fallback in each incomplete workspace.

## Verification and release

Run:
```
npm run test:design-system
npm run typecheck
npm run build
```

The repository's original GitHub Actions workflows have historically ended
in `startup_failure` before test jobs begin. A code-level contract check
cannot substitute a real browser screenshot comparison. No browser QA or
end-user acceptance is claimed in this change. Production activation requires
a successful frontend build and navigation smoke check; do not merge the
large unrelated mathematical research PR #423 as part of this design work.


## P1 navigation and truthfulness hardening — October 9

The Decision Command is intentionally a long operational page, not an array
of disconnected dashboards. It now includes a compact, non-sticky, anchored
journey map (Decision / AI & Live / Decision Loop / System). Every tab targets
a rendered section rather than changing routes or trading controls. The
secondary InstitutionalCommand and DecisionEntry remain behind the existing
advanced-capital disclosure. On narrow/mobile widths the map scrolls
horizontally with visible text labels and snap-safe anchor offsets.

The global private sidebar now automatically opens **Tools & system** when a
user deep-links to a secondary tool, including Risk, God's Eye, Flow, Models,
and System Health. The sidebar's 76px collapsed rail exposes an accessible
expansion control for tool discovery instead of hiding everything outside
the five primary destinations. The mobile drawer reuses the same hierarchy.

An earlier **static** sidebar claim, "Verified evidence / live sources · no
simulation", was dangerously misleading during the actual October 7
market-feed stall. This footer now shows the *observed runtime state* from
the existing `useRuntimeHealth` model and explicitly directs users to check
individual market freshness. `RUNTIME LIVE` alone is **not proof** any
particular dataset is current: the Markets page has its own stricter
evidence-freshness badges. The sidebar is linked to live System Health or
Markets, depending on authentication. No market feeds, AI probabilities,
decision admission or execution conditions changed.

Added four regression checks to the design contract suite, covering internal
navigation anchors, deep-link disclosure, absent unconditional live claims,
and responsive section scrolling.

**These are interface improvements only.** Avoid treating a successful build
as screenshot QA on iPhone, Fold, 320px and RTL; those still require visual
inspection. Work must remain feature-scoped and safe for production.


## P1 source-specific freshness correction

The initial Markets evidence badge was accidentally using the **newest
timestamp across ALL symbols** while rendering the **first (alphabetical)
symbol's market-state row**. This could produce a misleading clock or
status when users switched to BTC, ETH, or another instrument.

MarketStateStrip now binds to the **same active asset** as Markets/Decision:
`useActiveAsset().symbol`, picks exactly that symbol's row, uses that
row's `event_ts` and its own trust flag, and fails closed when a selected
macro asset has no compatible crypto market-state snapshot. The global
`state.trusted` is not a valid statement about one selected instrument.

The existing Decision Cockpit now uses the same
`EvidenceStatusBadge` UI and the existing **ADMISSION_MAX_AGE_MS**
freshness bound for its own live decision snapshot. This unifies clock/state
language across Market and Decision while preserving the different
market-safety and admission TTLs and leaving decision semantics untouched.

Regression tests prevent using `state.rows[0]` or a global age for the
selected-instrument card. Browsers still require visual QA.


## P2 unified workspaces — Portfolio, Agent, Research and God’s Eye

These four existing specialist screens now expose one compact design-system
wayfinder (`components/shared/workspace-wayfinder.tsx`) for relevant,
real, permission-controlled routes. The global AppShell's primary navigation
is unchanged; this wayfinder is a lightweight "next best workspace" map.
Research replaces three independently styled journey cards with the shared
three-target version; Portfolio keeps its separate My VETO account/navigation
because exchange connections and security are a distinct concern.

Shared `veto-ds-workspace-hero` applies typographic hierarchy and wrapping
without collapsing specialized background art, actions, data grids or
God’s Eye's cockpit. Portfolio keeps separate OBSERVED and UNOBSERVED
compositions; both inherit the same title readability. My VETO's account
navigation now uses legible 11–12px labels rather than 8px abbreviations.

**Cross-screen correctness finding:** God’s Eye previously held a separate
local `useState("BTC")`, so after viewing ETH on Markets or Decision the
research room switched back to BTC, potentially leading users to compare
decisions and evidence for different assets. It now uses the existing
`useActiveAsset` shared provider. If a broader asset lacks a supported
production-model universe entry, this room displays its supported default
**without altering the global selection** for other screens. Selecting
a valid model-room asset does update the shared selection.

**Second truthfulness finding:** God’s Eye's decision strip displayed
"fresh" solely from `snapshot.isLive`. This has been replaced by the same
`EvidenceStatusBadge` used in Markets and Decision with the established
`ADMISSION_MAX_AGE_MS` threshold. Even if a React screen is open or its
transport responds, aged and unsupported evidence may not be called LIVE.
No risk, model or execution decision is modified by this display-only badge.

Three new contract tests cover the shared navigator, selection synchronization,
freshness truth and hero typography. Run `npm run build` for TypeScript +
all frontend tests + production SSR, then verify Railway health. These
static tests are not a substitute for rendered iPhone/Fold screenshot checks.


## P3 Cascade cleanup, legibility and chart geometry (October 9)

Production CSS audit found a real *priority inversion*: earlier presentation
files forced 82px / 64px header heights, 10px horizontal padding and 8–9px
bottom-navigation labels with `!important`. Although `responsive-safety.css`
was already loaded last, its dynamic safe-area height and horizontal notched-
screen padding were ineffective against those important declarations.

Targeted repair:
- Remove **only** the obsolete high-priority commandbar height and horizontal
  padding declarations from `veto-command-polish.css` and
  `institutional-workstation.css`. Keep unrelated sidebar branding sizing
  intact.
- Keep `responsive-safety.css` the final layout authority for header
  breakpoints: tablet/Fold **72px**, portrait phone **66px**, small landscape
  **56px**, each plus actual OS top safe-area. Align the sticky market-state
  strip offset to the same breakpoint token.
- Stop earlier 8–9px important bottom-nav labels from overriding 11px mobile
  labels. Minimum touch target sizes are still controlled by the existing
  responsive layer.
- Raise **27** very small font declarations in Decision Command/Cockpit and
  God's Eye from 6.5–10px into legible 11–12px sizes. Increase compact card
  heights and keep space for card actions; widen mobile asset selector tiles.
- Make chart axis/legend typography consistent and readable without altering
  chart series, loss/profit or probability semantics.
- Fix `Sparkline` invalid geometry when a one-point or nonfinite data series
  was supplied. One sample is shown as a **dot**, not a made-up trend; flat
  histories remain flat and invalid observations render no chart. Drop unused
  duplicate SVG gradient IDs.
- Fix `Meter` percent math for missing, nonfinite and nonpositive maxima.
  The fill is **absent**, not 0% evidence, if a value cannot be calculated;
  include an accessible indeterminate/unavailable state. No authority changes.
- Add deterministic geometry tests to `test:design-system` / `prebuild`,
  plus source-level regression guards against restoring CSS overrides.

Intentional remaining debt: `veto-command-polish.css` and
`institutional-workstation.css` still contain over 1,500 unrelated important
declarations. Removing them without targeted cross-route visual regression
snapshots would be unsafe. Continue *measured* cascade cleanup in later
feature-scoped PRs, not mass selector deletion.

Verification: full frontend TS/test/SSR via Railway after merging; screenshot
comparison (iPhone/Fold/desktop; empty, loading, degraded, RTL) is still an
independent release requirement and must never be implied by a green build.
