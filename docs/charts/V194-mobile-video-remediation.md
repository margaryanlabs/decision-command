# VETO Charts V194 — Mobile video audit remediation / staging-only

Date: 2026-11-15. Base: integration/veto-charts-v177-work-research-paper-20261114 @ 8a2b6cb5b689013b6e6fafe3c1849a30768e28b6.
Branch: feat/veto-charts-v194-mobile-review-fixes-20261115.

## Coordination: strict separation

- This is a reviewed UI patch, not a production candidate.
- Do not overwrite the shared chart, risk, bot, auth, exchange execution, market source or database work from parallel threads/PRs.
- In particular, keep HELIX Private Bot collection and V193 Exchange Command / live-execution sandbox (LIVE OFF) independent.
- Do not run SQL, pay for or mutate Supabase, modify Render production, change DNS, enable billing or enable exchange live orders.
- Revalidate current integration HEAD and perform three-way conflict review before integration. Changes are carried as a small independent diff, not a forced branch reset.
- No real-trading activation is implied by the appearance of Paper Bot statistics.

## First implemented slice — V194 (code, pending browser QA)

1. Server Paper ledger: preserve the original six-column table on desktop; add six bilingual data-label cells so narrow screens show discrete transaction cards without 720px horizontal panning.
2. Server decision log: preserve forward-only source and raw reason, but show the timestamp, price, state and reason in legible multi-line cards on mobile instead of clipped mini-columns.
3. Mobile chart: reserve a safe end-of-scroll region for the fixed bottom dock; keep focus mode free from this padding; increase contextual chart-tool touch targets and caption legibility.
4. Scope: no change to financial calculations, fill mechanics, generated decisions, risk settings, exchange adapters or data-source freshness verdicts.

## Work backlog from 64-second mobile walkthrough (NOT implemented by V194)

| Priority | Workstream | Acceptance gate |
| --- | --- | --- |
| P0 | Market values | Live indicative MID, last closed candle, quote age and provider are distinct in the visual first fold; no implied execution quotes |
| P0 | Plot overlays | Tooltip/menu/inspector never obscures essential candles or controls on 320/360/390/430px viewports, browser zoom and Fold layouts |
| P0 | Bottom navigation | One coherent Charts action dock, no inaccessible action below browser safe area, no duplicate global/local destinations |
| P0 | Paper risk | Independent forward P&L reconciliation, fee/slippage accounting, drawdown analysis and fail-closed stop states |
| P0 | Source integrity | Stale, missing, unavailable and healthy feeds have explicit independent states; no synthetic success |
| P0 | Eye Lite feeds | Unsupported X/Bluesky/news source branches display an honest disabled state; live source connectors need their own staging validation |
| P1 | Decision Center | Primary WAIT/NO TRADE reason, exact timeframes, verifiable evidence, invalidation conditions, market-data status and Risk Budget |
| P1 | Evidence receipts | Source provenance, last observation UTC, execution modeling and decision ID link cleanly to forward outcome |
| P1 | Paper portfolio | Equity curve, drawdown, meaningful strategy names, strategy metrics with sample counts, owner/public distinction |
| P1 | Product shell | Landing to chart to decision to Paper to outcome: one information architecture, standard hierarchy and muted burgundy accents |
| P1 | Eye Lite globe | Source and event markers have provenance, timestamps and neutral macro/market link explanations |
| P1 | Authentication | Member dashboard, clear new-user/returning-user paths, price plan capabilities and mobile states |
| P2 | Community | Clip-free filters, verified hypotheses tied to charts, honest empty states and interactive research exercises |
| P2 | Design system | Consistent typography, grid, radius, icon weight, tokens, reduced-motion and light appearance |

## Manual QA gates (must pass before any merge)

- Run node --test tests/veto-charts-v194-mobile-review.test.mjs.
- Run npm run typecheck:charts, the Charts validation suite, and the relevant build. Capture actual logs and SHA; do not infer success from code presence.
- Chrome Android emulation at 320x568, 360x800, 390x844, 430x932, large-screen Fold and 200% zoom; check dark and light.
- Verify the six ledger cells remain accessible and preserve raw price/reason/P&L; select row by tap and by keyboard Enter/Space.
- Check no horizontal page overflow, hidden dock controls, obscured modal, chart gesture regressions or lost screen-reader headers.
- Confirm public observer and private owner Paper runs remain distinct, no auth leaks and no backend mutations.
- QA/staging only. Production remains BLOCKED until integration/release owner explicitly approves a specific commit, CI is green, and rollback is tested.

## Rollback

Revert V194 commits or omit its dedicated CSS imports and restored ledger data-label attributes.
Do not reset or force-push integration or any parallel branch.
