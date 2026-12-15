# VETO Renaissance · QA handoff

[#1081](https://github.com/margaryanlabs/decision-command/pull/1081) reached the QA branch on 2026-12-15 at 09:11 UTC. Render deployment `dep-dcgg8m5bedkc73fes9ng` served `599739ea1a67db0803894abb3db8c50f74fe8037` at the subsequent check. Changes in the geometry follow-up require a separate review. Base `b158fc9921d6f7b2472f195b7392741a435b8b8b`. See [source inventory](RECOVERY.md) for reviewed PRs and deployment identity. Each feature here is a client change unless marked as existing.

| Area | Available path | Coverage and open work |
|---|---|---|
| Foundation | Genesis III, shared Manrope tokens, dark/light/system, navigation, install control | Integrated. Today opens the account overview. ATLAS reuses Eye. HELIX keeps its entitlement gates. A complete UI component migration and full EN/RU audit remain open. |
| Genesis | Archived BTC 4H commands, method details, linked ATLAS paths, Evidence, shared Pulse and candle inspector, PWA instructions | The exchange archive is independent of current data. Everywhere still uses the Genesis plot. Full embedding of signed-in workspaces is pending. |
| Market data | Verified exchange catalog, source receipts and existing fixed intervals | Existing venue rules still apply. 5m, 15m, 1H, 4H and 1D have full analysis. 1m, 3m, 30m, 2H, 8H and 12H use the same SVG engine and presentation controls in restricted research. 6H depends on venue. No synthetic 3D, 1W or 1M. |
| Geometry | Desktop wheel anchored at pointer, pan, price scale and reset, range selection, separate study panes, focus and responsive dock | SVG product path. Native Canvas retains independent review flags. Further work on full parity, manual pane heights, log/percentage coverage and low-end devices. |
| Studies and drawings | 17 studies including fast Stochastic. Existing manual drawing tools, magnet, edit and undo. Local templates under settings | Signed-in templates stored per owner on the device. Guest templates live while settings are mounted. Full styles, additional drawing classes, persistent AI manager and unified category operations remain open. |
| Workspace | Existing 1, 2 and 4 spaces, shared chart state and Fold layout, exact replay close selector | Replay freezes closed data. Research returns to the saved prefix only. Arbitrary split directions, independent CoPilot per comparison pane and complete touch parity remain open. |
| Chart Control | Primary, single, verified Hyperliquid SVG chart. Local EN/RU commands below | Integrated. Temporary AI marks use AutoCharts IDs and evidence. Two pivots per zone minimum. Stale, incomplete, mismatched and ambiguous inputs fail closed. Revision changes retire ephemeral objects. |
| AI | /veto-ai opens local research. Connected services opens the original authenticated dialogue. Explicit asset handoffs keep their original gateway path. | Local mode supports evidence, OHLCV, selected ranges, last 20 bars, indicators, level lookup, simple percentages, rates/bonds and spot/perpetual explanations. A request for company research requires a connected source. No live generative, streaming or budget assertion. |
| Evidence, Library, Decisions | Session-level snapshots, source bars, retrieval/cutoff, local hypotheses, search, rename, reopen, JSON export, delete | Up to 30 explicit records per tab. Reload or account change clears them. No server write, continuous monitoring, cloud sync or automatic evaluation. Existing account journal and authenticated history remain separate. |
| PWA | /veto.webmanifest and /veto-sw.js. Install via Chrome/Edge or Safari share menu. | Navigation fallback only. No private cache. Waiting worker activates after old clients close. Browser offline test is distinct from installed OS lifecycle and real keyboard tests. |

## Reproduce the connected journey

1. Use a QA build with `VITE_VETO_CHARTS_PRODUCT_SITE=true` and `VITE_VETO_GENESIS_PREVIEW=true`. Open `/veto-charts?market=BTC&interval=4h&at=1797220799999&lang=ru`. Confirm Hyperliquid perpetual and 2026-12-14 03:59:59.999 UTC. The link requires this exact exchange bar in the rolling response. An expired or unreachable sample is unavailable.
2. Select Range, then two visible bars, then Ask VETO. Submit «Проанализируй выбранный диапазон» and «Покажи мне зону поддержки непосредственно на графике». The observed example had two witnesses at 45,652 and 46,184. These are historical observations. The command computes eligible clusters again at each cutoff.
3. Expand the evidence, use «В VETO AI · срез графика», select Анализ and ask about the selected range. Open the source bars and save a study. Return to the chart using the evidence panel. Save a hypothesis with a condition, confirmation, invalidation and horizon. Open Library. Export JSON before reloading.
4. Exit Replay before changing the interval or adding ETH. A current window with isolated lows correctly refuses to draw a support zone. Manual drawings are hidden during replay and preserved when the AI layer is cleared.

## Command coverage

| English | Русский | Effect |
|---|---|---|
| Show support zones / Now resistance | Покажи мне зону поддержки непосредственно на графике / Теперь сопротивление | Closest eligible band by near edge against the last close |
| Highlight key levels | Покажи сильные уровни | Existing key-level preview and confirmation path retained |
| Draw a trendline / Show Fibonacci / Show latest BOS | Нарисуй трендовую линию / Нанеси Fibonacci / Покажи последний BOS | Active confirmed pair, unique swing or latest confirmed BOS |
| Add EMA 200 / Show RSI / Remove SMA 20 / Hide indicators | Добавь EMA 200 / Покажи RSI / Убери SMA 20 / Спрячь индикаторы | EMA, SMA, RSI and MACD with existing periods and study limit |
| Explain this candle / Analyze selected range / Zoom to selected range | Объясни эту свечу / Проанализируй выбранный диапазон / Приблизь выбранную область | Exact pinned bar or selected closed interval |
| Switch to 8H / Open Bitcoin / Open Ethereum alongside Bitcoin | Переключи на 8H / Открой Bitcoin / Открой второй график ETH | Verified transition. Pair command requires BTC primary and an available ETH catalog entry |
| Enable Structure Mode / Hide AI drawings / Undo | Включи Structure Mode / Убери свои рисунки / Отмени последнее действие | Price, Structure, Research. Undo within an unchanged scope protects subsequent manual edits |

No fuzzy execution. Unsupported combinations, arbitrary prices, trading commands and unaudited indicator calculations are excluded. Scope-changing navigation retires local undo. Drawing removal is independent of manual history. The local inspector does not stream or send chart content to the gateway.

## QA and next work

- Build with Node 22. Run `npm run build:charts-server-v124:bundle`. Set `GENESIS_URL`, `CHROME`, `OUT` and `VITE_GIT_SHA` for `scripts/veto-terminal-browser.mjs`, `scripts/genesis-iii-interactions.mjs`, `scripts/genesis-iii-browser.mjs` and `scripts/genesis-iii-lab.mjs`. Run the lab alone. `scripts/veto-terminal-engines.mjs` uses Playwright Firefox and WebKit, with optional WEBKIT_PATH. Only use public exchange access. Results depend on source availability.
- The browser suite checks the specified historical prefix. Once it leaves the public window, choose a documented eligible close via REPLAY_CLOSE. Test a changed cutoff separately. Never substitute the live close.
- Regression contracts updated against the recovered source. The vertical tool accepts one anchor and rejects two. Normalized weighted means can differ by a final binary rounding bit from direct division. The tests bound weighted values at relative machine epsilon and check warm-up gaps exactly. The study parity test now exercises 17 entries. Canvas is switched explicitly to SVG. A review-only native point additionally needs cursor, verified slice and freshness. Synapse tests now use the real bounded reader and distinguish unsupported handoff from absent symbol. The pricing and Eye tests protect the five approved destinations and assert frozen products stay absent.
- Next P0 work should extend verified scope through the secondary/extended panes, finish the AI object manager and viewport controls, and add signed-in cross-device storage only after isolation and entitlement checks. Validate the existing Native and Hybrid gateways against approved QA credentials, test accounts, budgets and cancellation before widening access. Follow with provider-backed research, source rights, financial memory, rich streaming, monitoring and full physical device acceptance.
- Confirm with two real QA accounts that logout, owner replacement, RLS and delayed provider responses cannot reveal another user's records. Exercise folded and unfolded Z Fold 5, physical iPhone Safari, standalone install/update, keyboard and offline recovery. Simulators do not close these gates.

## First price drag after horizontal pan

On 599739e the current-snapshot notice inserted a 40px row as soon as the view stopped following the last bar. A later focus transition updated the SVG height during the first price-axis drag. The resize guard correctly cancelled the obsolete gesture. Reproduced locally and on Render QA.

In the single SVG workspace the notice now shares the existing scale row. Its clock button explains that analysis includes later candles. Use Replay for a historical cutoff. The adjacent return button keeps the zoom. The geometry test asserts unchanged SVG bounds and checks the very first drag. It captures the latest closed time before wheel zoom because pointer-anchored zoom can itself pan away from that time. The touch test measures the gap between return and zoom controls across the narrowest widths.

## Rollback

To discard the separate geometry follow-up before merge, close that draft. For the original QA deployment, the seven commits form a linear history with no merge commit. At the exact QA tip 599739e first create a rollback branch, then run

```sh
git revert --no-commit b158fc9921d6f7b2472f195b7392741a435b8b8b..599739ea1a67db0803894abb3db8c50f74fe8037
git diff --cached --quiet b158fc9921d6f7b2472f195b7392741a435b8b8b
git write-tree
```

A disposable local clone returned the original Genesis III tree `e411a38df6505d45870ff07144e7b2249ac221f2`. If QA has advanced, preserve later work and review the reversal against the new tip. Review and test before committing and opening a rollback PR. The QA branch auto-deploys. There is no database rollback. The worker stores no response cache. If retiring it after deployment, serve a replacement at the same URL that unregisters its own registration and allow existing windows to close. Preserve user exports and pre-existing workspaces.
