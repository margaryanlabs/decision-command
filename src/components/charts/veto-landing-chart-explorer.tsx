import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import {
  LANDING_INTERVALS, LANDING_MARKETS, landingSnapshotIsDelayed, prepareLandingSnapshot,
  type LandingChartMode, type LandingMarket, type LandingSnapshot,
} from "@/domain/veto-landing-market";
import type { Frame } from "@/domain/veto-charts-v87-demo-candles";
import { VetoV87MotionChart } from "./veto-charts-v87-motion-chart";

const modes = ["clean", "smart", "pro"] as const;
type Load = { key: string; snapshot: LandingSnapshot | null };

export function VetoLandingChartExplorer({ ru }: { ru: boolean }) {
  const [source, chooseSource] = useState<"replay" | "market" | "archive">("replay");
  const [market, chooseMarket] = useState<LandingMarket>("BTC");
  const [frame, chooseFrame] = useState<Frame>("4H");
  const [mode, chooseMode] = useState<LandingChartMode>("smart");
  const [attempt, retry] = useState(0);
  const [archive, setArchive] = useState<LandingSnapshot | null>(null);
  const [load, setLoad] = useState<Load | null>(null);
  const key = [market, frame, attempt].join(":");
  const current = load?.key === key ? load : null;
  const snapshot = source === "archive" ? archive : current?.snapshot;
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

  useEffect(() => {
    if (source !== "archive" || archive) return;
    let active = true;
    void import("@/domain/veto-landing-btc-archive").then(({ landingBtcArchive }) => {
      if (!active) return;
      const { rows, observedAt } = landingBtcArchive();
      setArchive(prepareLandingSnapshot("BTC", "4H", rows, observedAt, "archive"));
    }).catch(() => { if (active) chooseSource("replay"); });
    return () => { active = false; };
  }, [source, archive]);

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
        <button type="button" aria-pressed={source === "replay"} onClick={() => chooseSource("replay")}>
          {ru ? "Учебный повтор" : "Guided replay"}
        </button>
        <button type="button" aria-pressed={source === "market"} onClick={() => {
          if (source !== "market") retry(value => value + 1);
          chooseSource("market");
        }}>
          {ru ? "Рыночные свечи" : "Market candles"}
        </button>
        <button type="button" aria-pressed={source === "archive"} onClick={() => chooseSource("archive")}>
          {ru ? "Архив BTC 4H" : "BTC 4H archive"}
        </button>
      </div>
      {source !== "replay" && <div className="vl-controls" role="group" aria-label={ru ? "Режим графика" : "Chart mode"}>
        {modes.map(item => <button type="button" key={item} aria-pressed={mode === item} onClick={() => chooseMode(item)}>
          {item === "clean" ? "Clean" : item === "smart" ? "Smart" : "Pro"}
        </button>)}
      </div>}
    </div>
    <div hidden={source !== "replay"}>
      <VetoV87MotionChart ru={ru}/>
    </div>
    {source !== "replay" && <>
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
      {snapshot ? <VetoV87MotionChart key={source === "archive" ? "archive" : key} ru={ru} snapshot={snapshot} mode={mode} terminalHref={terminal}/>
        : <div className="vl-chart-empty" role="status">
          <strong>{chartMarket} · {chartFrame} · Hyperliquid</strong>
          <p>{!current || source === "archive" ? (ru ? "Запрашиваем закрытые свечи…" : "Loading closed candles…")
            : (ru ? "Свечи источника недоступны. Можно открыть учебный повтор или повторить запрос."
              : "Source candles unavailable. You can open the guided replay or retry the request.")}</p>
          {current && source === "market" && <button type="button" className="vl-outline" onClick={() => chooseSource("archive")}>
            {ru ? "Открыть архив BTC 4H" : "Open BTC 4H archive"}
          </button>}
        </div>}
      {delayed && <p className="vl-note" role="status">{ru
        ? "Свечи поступили с задержкой. Сверьте время закрытия перед анализом."
        : "The candle snapshot is delayed. Check the closing time before using it."}</p>}
      {snapshot && <details className="vl-chart-context">
        <summary>{ru ? "Карточка решения · доказательства и условия" : "Decision Card · evidence and conditions"}</summary>
        <dl className="vl-facts">
          <div><dt>{ru ? "Данные" : "Data"}</dt><dd>{chartMarket} · {chartFrame} · Hyperliquid{delayed ? (ru ? " · с задержкой" : " · delayed") : ""}</dd></div>
          <div><dt>{ru ? "Режим AutoCharts" : "AutoCharts regime"}</dt><dd>{directionLabel}</dd></div>
          <div><dt>{ru ? "Ближайшая поддержка" : "Nearest support"}</dt><dd>{formatVetoPrice(support?.price)}</dd></div>
          <div><dt>{ru ? "Ближайшее сопротивление" : "Nearest resistance"}</dt><dd>{formatVetoPrice(resistance?.price)}</dd></div>
          <div><dt>{ru ? "Контекст" : "Context"}</dt><dd>{snapshot.kind === "archive"
            ? (ru ? "Архивное наблюдение · 28 октября 2026" : "Archived observation · 28 October 2026")
            : (ru ? "Снимок закрытых свечей с биржи" : "Exchange snapshot of closed candles")}</dd></div>
          <div><dt>{ru ? "Ограничение" : "Limit"}</dt><dd>{ru ? "Только закрытые свечи. Для решения нужны условия подтверждения и проверка риска." : "Closed candles only. A decision requires confirmation conditions and a risk check."}</dd></div>
        </dl>
        <a className="vl-text-link" href="#veto-risk">{ru ? "Проверить гипотетический риск" : "Test a hypothetical risk budget"} <ArrowUpRight size={16}/></a>
        <a className="vl-text-link" href={evidenceHref}>{ru ? "Открыть этот рынок в терминале" : "Open this market in the terminal"} <ArrowUpRight size={16}/></a>
      </details>}
    </>}
  </div>;
}
