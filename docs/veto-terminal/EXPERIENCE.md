# Terminal experience review

This is a review branch based on #1082 at `cbf6cb97543bd80bc8958819d564055ad1d43272`. #1080 and #1081 were integrated in the QA lineage. Do not merge into an auto-deploy branch for this review. No storage migration is needed. Keep the base unchanged by closing the draft, or revert the review commits newest first on an isolated branch after an integration.

## Review matrix

| Area | Interaction | Invariant |
|---|---|---|
| Plot | Pan from a level or blank space, cancel the touch, use the price axis, resize the dock, enter focus | The SVG accepts capture from its own child. A cancelled local time pan is discarded. A completed pan publishes once. Existing linked panes continue to publish linked changes. |
| Layout | Switch between one, side by side, stacked and four panes, resize to phone and back | Narrow devices show one chart space. Choose an active pane before reading its market and evidence. A full research overlay blocks the plot. A split dock leaves it interactive. |
| Analytics | Inspect the trace, pivot or closed bar, then open evidence, Decisions, LIVE or CoPilot | Trace and pivots derive from admitted data. The 24-hour readout requires a contiguous verified window. Pausing the tape does not pause the market. A saved condition does not imply monitoring. |
| Replay | Select an exact closed bar, step, inspect, go back, exit | The selected cutoff applies to the primary study. Newer observations are withheld. Simultaneous independent replay in secondary charts is still pending. |
| CoPilot | Follow, pin a closed observation, inspect sources, use the existing research handoff | A pinned observation is read-only. A public asset link shares only the allowed asset and locale. An evidence handoff is a separate explicit action. |
| Comparison | Select a secondary chart, then open the dock | Secondary analysis uses the selected pane's admitted snapshot. Evidence questions are read-only on supported intervals. Full action execution is still restricted to the eligible primary chart. |
| Interval | Switch to 8H from the terminal | The research renderer shares the shell and measured canvas. Extended feeds retain their existing restrictions. |
| Fold | Enter a draft on the cover, expand to split view and refold | Preserve the draft, logical chart window and selected bar. Real hinge, keyboard, standalone and device gestures remain hardware checks. |

## Reproduction

Use the existing QA build flags `VITE_VETO_CHARTS_PRODUCT_SITE=true` and `VITE_VETO_GENESIS_PREVIEW=true`. Set `VITE_GIT_SHA` to the full SHA. Build with `npm run build:charts-server-v124:bundle` and run the generated server locally. Set `GENESIS_URL` to its origin, `CHROME` to the Chromium executable and use a separate `OUT` directory for each run.

- Run `node scripts/veto-terminal-experience.mjs` for the experience matrix. The available groups are desktop, spaces, widths, phone, inspector and extended. Use `SUITE` for a comma-separated subset.
- Run `node scripts/veto-terminal-browser.mjs` for the connected journey, interactions, AI and service worker. Run `node scripts/veto-terminal-engines.mjs` with installed Playwright Firefox and WebKit for additional browser coverage.
- These checks request public venue data. If a fixed timestamp falls outside the rolling feed, choose a real closed 4H bar with a subsequent bar via `REPLAY_CLOSE`. Unavailable samples must remain unavailable. Use the existing [handoff](HANDOFF.md) for provider and action restrictions.
- Frame intervals are observed in headless Chromium. The scripted drag duration includes browser automation overhead. Heap samples around one interaction cannot establish absence of leaks.

## Regression contracts

The old directory check already failed on #1082. It required static AI and EYE paths and a link to the frozen Portfolio product. The updated test checks the actual gated asset links to VETO AI and ATLAS, registered routes, account admission and absence of a Portfolio link.

The old layout checks only recognized explicit heights for expanded and comparison panes and treated every open dock as blocking. The tests now exercise all combinations of pane, expanded and measured height and distinguish a split dock from a full overlay. The original frame disposal, pointer interruption, fullscreen identity and account checks remain in force.
