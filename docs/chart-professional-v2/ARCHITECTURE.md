# Chart Professional V2 architecture

## Stage 02 comparison

`review/charts/engine-comparison-model.ts` feeds the existing settled-candle analyzer and VETO object registry. Each engine receives the same closed BTC/USD perpetual candles and the same selected set of source-backed support/resistance levels and trendlines. The browser acquires one Hyperliquid snapshot on entering the comparison. Selecting a renderer or an object does not open another connection.

The reference mounts the actual batched `VetoChartsCanvas` through its existing props. Lightweight Charts and KLineChart are independently lazy-loaded Canvas adapters. Selection is shared by object ID in the review evidence controls. The reference SVG also retains its native plot selection. The Canvas adapters implement basic levels and segments. The follow-up adds Canvas hit testing for levels and trendlines, viewport transfer by observed timestamps, and step-by-step Replay from the original snapshot. Full zone bands, drawing tools, scenario focus and linked panes require additional parity work.

The production route and the regular review Chart continue using their existing renderer. The comparison route exists under the standalone review entry. The benchmark deliberately works within the current analyzer's 240 contiguous bars, with an initial target of 120 visible bars. High-volume tests will need a separate historical plot window so the analyzer's fixed-size working set can stay bounded.

| Candidate | Available in comparison | Further evidence required |
|---|---|---|
| VETO batched SVG | Existing plot, axes, zoom, pan, volume, drawing and evidence coordinate system | CPU and geometry costs under large history and multiple active overlays |
| Lightweight Charts 5.3.0 | OHLC, volume overlay, native axes and basic lines | Canvas primitives for selectable zones, label placement, scenario focus and editing. Export, linked panels and package attribution review |
| KLineChart 10.1.1 | OHLC, volume pane and native overlays | Geometry and lifecycle parity, touch selection and edit guards, time-scale parity, library footprint |

Lightweight Charts uses Apache 2.0 with its documented TradingView attribution. The review enables its attribution logo. KLineChart publishes under Apache 2.0. Review the packaged notices and redistribution requirements before adopting either for the product. [Lightweight Charts licensing and attribution](https://github.com/tradingview/lightweight-charts#license). [KLineChart licensing](https://github.com/klinecharts/KLineChart#%EF%B8%8F-license).

## Migration contract

1. Market Data owns instrument, venue, interval, ordered observations, candle status and source receipt.
2. VETO Intelligence consumes verified raw slices. It publishes deterministic objects, stable IDs, provenance and confirmation timestamps.
3. The renderer owns coordinates, marks, viewport and pointer events. User actions reference stable IDs and original timestamps. Display-only transformations stay downstream of analysis.
4. The workspace owns cross-panel selection, drawings, layouts and restoration. Server-backed flows remain subject to their current ownership and access checks.

Selecting an engine for the terminal requires parity on object selection and evidence, existing storage compatibility, historical non-look-ahead, credible performance at multiple history sizes and actual device controls. The first 240-bar comparison alone is insufficient to choose.
