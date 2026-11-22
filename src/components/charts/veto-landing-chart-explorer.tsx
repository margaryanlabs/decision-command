import { useEffect, useState, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import {
  LANDING_INTERVALS, LANDING_MARKETS, landingSnapshotIsDelayed, prepareLandingSnapshot,
  type LandingChartMode, type LandingMarket, type LandingSnapshot,
} from "@/domain/veto-landing-market";
import { LANDING_BTC_ARCHIVE } from "@/domain/veto-landing-btc-archive";
import type { Frame } from "@/domain/veto-charts-v87-demo-candles";
import { VetoV87MotionChart } from "./veto-charts-v87-motion-chart";

const modes = ["clean", "smart", "pro"] as const;
type Load = { key: string; snapshot: LandingSnapshot | null };

export function VetoLandingChartExplorer({ ru }: { ru: boolean }) {
  const [source, chooseSource] = useState<"market" | "archive">("archive");
  const [market, chooseMarket] = useState<LandingMarket>("BTC");
  const [frame, chooseFrame] = useState<Frame>("4H");
  const [mode, chooseMode] = useState<LandingChartMode>("smart");
  const [attempt, retry] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const key = [market, frame, attempt].join(":");
  const current = load?.key === key ? load : null;
  const snapshot = source === "archive" ? LANDING_BTC_ARCHIVE : current?.snapshot;
  const chartMarket = source === "archive" ? "BTC" : market;
  const chartFrame = source === "archive" ? "4H" : frame;
  const terminal = localizedPublicHref(chartLinkForMarketContext(chartMarket, LANDING_INTERVALS[chartFrame]) ?? "/veto-charts", ru ? "ru" : "en");

  useEffect(() => {
    if (source !== "market") return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9_000);
    let active = true;
    void (async () => {
      try {
        const { fetchCandles } = await import("@/data/market/market-intelligence");
        const rows = await fetchCandles(market, LANDING_INTERVALS[frame], 100, controller.signal);
        const snapshot = prepareLandingSnapshot(market, frame, rows, Date.now());
        if (active) setLoad({ key, snapshot });
      } catch {
        if (active) setLoad({ key, snapshot: null });
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [source, market, frame, key]);

  const delayed = snapshot?.kind === "recent" && landingSnapshotIsDelayed(snapshot, Date.now());
  const direction = snapshot?.analysis.direction;
  const supports = snapshot?.analysis.supports ?? [];
  const resistances = snapshot?.analysis.resistances ?? [];
  const last = snapshot?.analysis.latestPrice;
  const support = last == null ? undefined : supports.find(level => level.price < last);
  const resistance = last == null ? undefined : resistances.find(level => level.price > last);
  const evidenceHref = localizedPublicHref(chartLinkForMarketContext(chartMarket, LANDING_INTERVALS[chartFrame], "changes") ?? terminal, ru ? "ru" : "en");
  const directionLabel = direction === "UP" ? (ru ? "Восходящий" : "Uptrend")
    : direction === "DOWN" ? (ru ? "Нисходящий" : "Downtrend")
    : direction === "RANGE" ? (ru ? "Диапазон" : "Range") : "—";

  return <div className="vl-chart-explorer" data-landing-chart-source={source}>
    <div className="vl-toolbar">
      <div className="vl-controls" role="group" aria-label={ru ? "Источник графика" : "Chart source"}>
        <button type="button" aria-pressed={source === "archive"} onClick={() => chooseSource("archive")}>
          {ru ? "Повтор BTC 4H" : "BTC 4H replay"}
        </button>
        <button type="button" aria-pressed={source === "market"} onClick={() => {
          if (source !== "market") retry(value => value + 1);
          chooseSource("market");
        }}>
          {ru ? "Рыночные свечи" : "Market candles"}
        </button>
      </div>
      <div className="vl-controls" role="group" aria-label={ru ? "Режим графика" : "Chart mode"}>
        {modes.map(item => <button type="button" key={item} aria-pressed={mode === item} onClick={() => chooseMode(item)}>
          {item === "clean" ? "Clean" : item === "smart" ? "Smart" : "Pro"}
        </button>)}
      </div>
    </div>
    <div className="vl-market-mode-readout" key={mode} data-mode={mode} role="status">
      <strong>{mode === "clean" ? "CLEAN / PRICE" : mode === "smart" ? "SMART / STRUCTURE" : "PRO / STUDIES"}</strong>
      <span>{mode === "clean"
        ? (ru ? "Чистые свечи без аналитических слоёв." : "Uncluttered price candles without study overlays.")
        : mode === "smart"
          ? (ru ? "Уровни и подтверждённые локальные экстремумы." : "Source-linked levels and confirmed market swings.")
          : (ru ? "EMA 8/21, объём и линии подтверждённых экстремумов." : "EMA 8/21, volume and confirmed swing trendlines.")}</span>
    </div>
    {source === "market" && <div className="vl-market-filters">
        <label>{ru ? "Инструмент" : "Instrument"}
          <select value={market} onChange={event => chooseMarket(event.target.value as LandingMarket)}>
            {LANDING_MARKETS.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>{ru ? "Таймфрейм" : "Timeframe"}
          <select value={frame} onChange={event => chooseFrame(event.target.value as Frame)}>
            {Object.keys(LANDING_INTERVALS).map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        <button type="button" className="vl-outline" onClick={() => retry(value => value + 1)} disabled={!current}>
          {ru ? "Обновить" : "Refresh"}
        </button>
    </div>}
    <div className="vl-chart-stage">
      {snapshot
        ? <VetoV87MotionChart key={source + ":" + (source === "market" ? key : "")}
            ru={ru} snapshot={snapshot} mode={mode} terminalHref={terminal}/>
        : <div className="vl-chart-empty" role="status" data-loading={source === "market" && !current}>
          <strong>{chartMarket} · {chartFrame} · Hyperliquid</strong>
          {source === "market" && !current && <>
            <div className="vl-chart-placeholder-graphic" aria-hidden="true">
              {Array.from({ length: 18 }, (_, i) => <span key={i}
                style={{ "--vl-skeleton-rank": i % 7 } as CSSProperties}/>)}
            </div>
            <span className="vl-chart-placeholder-caption">{ru ? "ИНТЕРФЕЙС ЗАГРУЗКИ · НЕ РЫНОЧНЫЕ ДАННЫЕ" : "LOADING INTERFACE · NOT MARKET DATA"}</span>
          </>}
          <p>{source === "market" && !current ? (ru ? "Запрашиваем закрытые свечи…" : "Loading closed candles…")
            : (ru ? "Свечи источника недоступны. Можно открыть учебный повтор или повторить запрос."
              : "Source candles unavailable. You can open the guided replay or retry the request.")}</p>
          {current && source === "market" && <button type="button" className="vl-outline" onClick={() => chooseSource("archive")}>
            {ru ? "Открыть архив BTC 4H" : "Open BTC 4H archive"}
          </button>}
        </div>}
    </div>
      {delayed && <p className="vl-note" role="status">{ru
        ? "Свечи поступили с задержкой. Сверьте время закрытия перед анализом."
        : "The candle snapshot is delayed. Check the closing time before using it."}</p>}
      {snapshot?.kind === "recent" && <details className="vl-chart-context">
        <summary>{ru ? "Карточка решения · доказательства и условия" : "Decision Card · evidence and conditions"}</summary>
        <dl className="vl-facts">
          <div><dt>{ru ? "Данные" : "Data"}</dt><dd>{chartMarket} · {chartFrame} · Hyperliquid{delayed ? (ru ? " · с задержкой" : " · delayed") : ""}</dd></div>
          <div><dt>{ru ? "Режим AutoCharts" : "AutoCharts regime"}</dt><dd>{directionLabel}</dd></div>
          <div><dt>{ru ? "Ближайшая поддержка" : "Nearest support"}</dt><dd>{formatVetoPrice(support?.price)}</dd></div>
          <div><dt>{ru ? "Ближайшее сопротивление" : "Nearest resistance"}</dt><dd>{formatVetoPrice(resistance?.price)}</dd></div>
          <div><dt>{ru ? "Контекст" : "Context"}</dt><dd>{ru ? "Снимок закрытых свечей с биржи" : "Exchange snapshot of closed candles"}</dd></div>
          <div><dt>{ru ? "Ограничение" : "Limit"}</dt><dd>{ru ? "Только закрытые свечи. Для решения нужны условия подтверждения и проверка риска." : "Closed candles only. A decision requires confirmation conditions and a risk check."}</dd></div>
        </dl>
        <a className="vl-text-link" href="#veto-risk">{ru ? "Проверить гипотетический риск" : "Test a hypothetical risk budget"} <ArrowUpRight size={16}/></a>
        <a className="vl-text-link" href={evidenceHref}>{ru ? "Открыть этот рынок в терминале" : "Open this market in the terminal"} <ArrowUpRight size={16}/></a>
      </details>}
  </div>;
}
