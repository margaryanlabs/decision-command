# VETO EYE / Market Pulse P0 delivery record — 2026-11-23

## Branch and isolation
- Base: release/veto-charts-v134-production-candidate-20261111 @ d5e913c51a98c9bd3901a87b02c5815a849174d9
- Branch: feat/veto-eye-market-pulse-evidence-20261123
- PR: #910 (Draft)
- Target: existing /eye-lite. No copy/replacement of the institutional terminal.
- No deployment, billing, auth, trading, Exchange Command, HELIX order policy or Supabase changes.

## Implemented source paths
| Area | Files | Operational contract |
| --- | --- | --- |
| Market Pulse engine | src/domain/eye-market-pulse.ts | Source-time and URL gating, explicit asset title mention vs macro-context distinction, research-only pathways, same-venue 24h peer snapshot |
| Market Pulse UI | src/components/charts/veto-eye-market-pulse.tsx and .css | Live-selected instrument, observed mark/volume/OI/funding, source URLs, evidence exploration, peer context, 1H/4H/24H closed-candle panel, responsive |
| Existing page integration | src/components/charts/veto-eye-lite.tsx | Mount within existing Eye Lite flow, navigation anchor, share active market and context |
| Multi-horizon domain | src/domain/eye-market-autopsy.ts | Validate continuous closed Hyperliquid 1h candles, strict 1h/4h/24h close-to-close deltas, bounded source timestamps, reject duplicates/gaps/future or malformed data |
| Read-only server adapter | src/lib/eye-market-autopsy.server.ts | Bounded candleSnapshot with timeout, payload limit, observed instrument gate, cache and request de-duplication |
| Read-only API | src/routes/api.eye-market-autopsy.tsx | Validated symbol, no credentials or execution |
| Regression tests | tests/veto-eye-market-pulse.test.mjs; tests/veto-eye-market-autopsy.test.mjs | Source, time, semantics, candle continuity, stale/failure states, component and route presence |
| Test gate | package.json | Both cases included in test:design-system |

## Explicit semantic distinctions
- **Market observation**: last received Hyperliquid perpetual metadata snapshot; not spot or TradFi.
- **Closed-candle movement**: a separate verified series of consecutive 1h exchange candles, not a live mark quote. 24h close-to-close can differ from the mark/previous-day movement.
- **Publisher context**: original article headline and available source record timestamp; GDELT's first-seen time is not necessarily the author's publication time.
- **Explicit mention**: literal named asset in headline, not a generic keyword-generated asset association.
- **Pathway**: a research hypothesis derived from event category, not proof of impact.
- **Cross-market peers**: same-venue 24h observations; opposite directions do not imply de-correlation.
- **Action**: no trading signal; HELIX is unaffected.

## Acceptance still required
1. Regenerate TanStack routeTree via npm prebuild.
2. Run npm typecheck and full relevant tests.
3. Validate GET /api/eye-market-autopsy?symbol=BTC against actual Hyperliquid market data, plus provider failure.
4. Confirm source timestamps in GDELT/RSS are visibly not overstated.
5. Conduct Playwright layout QA at 320/360/375/390/430/600/700/820/1024/1440 and Galaxy Z Fold 5.
6. Check keyboard, touch, focus, reduced motion, empty and loading states.
7. Review current release branch diff and outstanding parallel PRs before merge.
8. Obtain separate release authorization; PR is NOT production-ready.

## Remaining from the full VETO EYE master mission
**Not implemented by this PR:** global impact graph with validated relationship edges, event-time attribution and expectation baseline, an actual causal identification engine, shock propagation simulation, historical point-in-time analogues, counterfactual research, advanced cross-asset licensed data, AI-grounded daily briefing, alerts, authorization-aware HELIX context transport, production monitoring and empirical model calibration.

These should proceed in future scoped pull requests only when their data contracts and validation methods are determined. Never label a hypothetical event graph as a verified causal model.


## P0 follow-up — source-clock event response research

### Shipped as source code in this Draft branch

| Part | Implementation | Behavior |
| --- | --- | --- |
| Source clock lineage | src/domain/eye-lite-context.ts, src/domain/eye-lite-rss.ts, src/lib/eye-lite-context.server.ts | Publisher RSS: PUBLISHER_PUBLISHED. GDELT: INDEX_FIRST_SEEN. Same-URL dedupe prioritizes publisher timestamp so index-first-seen is not called a publication time. Older unknown records: UNSPECIFIED. |
| Event study domain | src/domain/eye-event-reaction.ts | Observed close-to-close 1m changes 15 and 60 minutes before and after the last completed minute preceding a source record. Validates contiguous OHLC windows and source-clock metadata. |
| Research adapter | src/lib/eye-event-reaction.server.ts | On-demand Hyperliquid 1m closed bars, 48h event age gate, venue instrument verification, bounded fetch, cache and in-flight deduplication. Event IDs must match retrieved source records; arbitrary client times not accepted. |
| Research API | src/routes/api.eye-event-reaction.tsx | GET symbol + eventId, read-only, unknown events return 404 rather than invented results. |
| Event response UI | src/components/charts/veto-eye-event-response.tsx | Only fetched when the user selects Measure reaction; shows before/after 15m and 60m, publisher-vs-index time type, error and insufficient data. |
| Regression tests | tests/veto-eye-event-reaction.test.mjs | Complete/partial/gapped windows, open candles, malformed data, mismatched venue/source IDs, clock drift, RSS timing, injection-free read-only contract. |

### Research interpretation and limitations
- The event clock is **a source record timestamp**, not necessarily the first time markets learned the underlying information.
- Especially for GDELT INDEX_FIRST_SEEN, a calculated after-return is not an event impact estimate or causal attribution.
- The 1m sample anchored immediately before the source timestamp and every +/- window contains only consecutive, fully closed exchange bars; missing data means NOT_MEASURED, never interpolated.
- Only the Hyperliquid perpetual instrument universe is covered by this feature. No spot, stocks, bond data or globally licensed macro release consensus is claimed.
- Reactions are measurements to investigate, not an AI decision, confidence score, forecast, correlation or HELIX trading signal.
- Automated tests added to test:design-system, but GitHub Actions startup_failure prevents claiming CI green or TypeScript/browser certification. Real provider and mobile QA remain release gates.

### Current release policy
No merge/deploy to vetointelligence.com, no change to Render LABS production, no live HELIX orders. Complete full test and live-source QA before seeking deployment approval.
