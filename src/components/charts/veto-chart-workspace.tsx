import { useEffect, useId, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { isChartCloseCurrent, nextChartCandlePollDelay } from "@/domain/chart-source-receipt";
import {
  CHART_WORKSPACE_KEY, WORKSPACE_INTERVALS, WORKSPACE_PANE_RANGES, WORKSPACE_PANE_STUDIES, canReadWorkspaceCandle,
  readChartWorkspace, workspaceBarAt, workspacePaneWindow, type ChartWorkspace, type WorkspacePane,
} from "@/domain/chart-workspace";
import { AUTO_CHART_INTERVALS, type AutoChartInterval } from "@/domain/auto-chart-analysis";
import { calculateChartStudy, studyPath } from "@/domain/chart-studies";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-chart-workspace.css";

export function useChartWorkspace(): [ChartWorkspace, Dispatch<SetStateAction<ChartWorkspace>>] {
  const [ready, setReady] = useState(false);
  const [workspace, setWorkspace] = useState(() => readChartWorkspace(null));
  useEffect(() => {
    try { setWorkspace(readChartWorkspace(JSON.parse(localStorage.getItem(CHART_WORKSPACE_KEY) ?? "null"))); }
    catch { /* Invalid or unavailable preferences fall back to one chart. */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(CHART_WORKSPACE_KEY, JSON.stringify(workspace)); }
    catch { /* The current layout is still usable on this page. */ }
  }, [ready, workspace]);
  return [workspace, setWorkspace];
}

type CandleSnapshot = { rows: Candle[]; status: "loading" | "current" | "unavailable" | "stale" };
const loading: CandleSnapshot = { rows: [], status: "loading" };

function useComparisonCandles(symbol: string | null, interval: AutoChartInterval, enabled: boolean): CandleSnapshot {
  const [snapshot, setSnapshot] = useState<CandleSnapshot>(loading);
  useEffect(() => {
    if (!enabled || !symbol) return;
    const market = symbol;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let running = false;
    let latest: number | null = null;
    async function poll() {
      if (cancelled || running) return;
      if (document.hidden || !navigator.onLine) {
        setSnapshot(previous => previous.rows.length ? { ...previous, status: "stale" } : previous);
        timer = setTimeout(poll, 15_000);
        return;
      }
      running = true;
      const requestedAt = Date.now();
      const request = new AbortController();
      controller = request;
      const timeout = setTimeout(() => request.abort(), 12_000);
      let failed = false;
      try {
        const received = await fetchCandles(market, interval, 120, request.signal);
        if (cancelled) return;
        if (request.signal.aborted) throw new Error("Chart source timeout");
        const rows = received.filter(bar => canReadWorkspaceCandle(bar, interval, requestedAt));
        const next = rows.at(-1)?.closeTime ?? null;
        if (next === null || (latest !== null && next < latest)) throw new Error("Unconfirmed snapshot");
        latest = next;
        setSnapshot({ rows, status: isChartCloseCurrent(next, interval, Date.now()) ? "current" : "stale" });
      } catch {
        failed = true;
        if (!cancelled) setSnapshot(previous => ({ ...previous, status: previous.rows.length ? "stale" : "unavailable" }));
      } finally {
        clearTimeout(timeout);
        running = false;
        if (!cancelled) timer = setTimeout(poll, nextChartCandlePollDelay(interval, Date.now(), latest, failed));
      }
    }
    const resume = () => {
      clearTimeout(timer);
      void poll();
    };
    void poll();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [enabled, symbol, interval]);
  return snapshot;
}

function ComparisonPane({ pane, market, markets, onChange, onCursor, onJump, sharedCursor, endTime, primary, ru }: {
  pane: WorkspacePane; market: VetoMarket | null; markets: readonly VetoMarket[];
  onChange: (pane: WorkspacePane) => void;
  onCursor: (time: number | null) => void; onJump: (time: number) => void;
  sharedCursor: number | null; endTime: number | null;
  primary?: CandleSnapshot; ru: boolean;
}) {
  const inputId = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const fetched = useComparisonCandles(market?.coin ?? null, pane.interval, primary === undefined);
  const { rows, status } = primary ?? fetched;
  const { history, visible, start, count } = useMemo(() => workspacePaneWindow(rows, pane, endTime),
    [rows, pane, endTime]);
  const values = useMemo(() => pane.study
    ? calculateChartStudy(history, AUTO_CHART_INTERVALS[pane.interval], pane.study === "ema20"
      ? { id: "ema", period: 20 } : { id: "sma", period: 50 })[0] ?? [] : [], [history, pane.interval, pane.study]);
  const prices = [...visible.flatMap(bar => [bar.low, bar.high]), ...values.slice(start).filter(value => value !== null)];
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const range = Math.max(high - low, high * 0.00001);
  const x = (index: number) => (index + 0.5) * (312 / visible.length);
  const y = (price: number) => 11 + (high - price) * 96 / range;
  const index = workspaceBarAt(visible, cursor ?? sharedCursor);
  const inspected = visible[index] ?? visible.at(-1);
  const path = studyPath(values, start, history.length - 1, i => x(i - start), y);
  const previous = start > 0 ? history[Math.max(0, history.length - 1 - Math.floor(count / 2))] : null;
  const statusText = {
    loading: ru ? "Загрузка" : "Loading",
    current: ru ? "Закрытые свечи" : "Closed candles",
    stale: ru ? "Данные устарели" : "Stale snapshot",
    unavailable: ru ? "Источник недоступен" : "Source unavailable",
  };
  return <article className="vc-chart-comparison-pane" data-chart-comparison-pane>
    <header>
      <label htmlFor={inputId}>{ru ? "Рынок" : "Market"}</label>
      <select id={inputId} value={pane.market ?? ""} onChange={event => onChange({ ...pane, market: event.target.value || null, end: undefined })}>
        <option value="">{ru ? "Основной рынок" : "Primary market"}</option>
        {pane.market && !markets.some(item => item.coin === pane.market) &&
          <option disabled value={pane.market}>{pane.market}</option>}
        {markets.map(item => <option key={item.coin} value={item.coin}>
          {item.base}/{item.quote} · {item.venue} {item.kind === "spot" ? "Spot" : "Perp"}
        </option>)}
      </select>
      <select aria-label={ru ? "Интервал сравнения" : "Comparison interval"} value={pane.interval}
        onChange={event => {
          const interval = WORKSPACE_INTERVALS.find(item => item === event.target.value);
          if (interval) onChange({ ...pane, interval, end: undefined });
        }}>
        {WORKSPACE_INTERVALS.map(interval => <option key={interval} value={interval}>{interval.toUpperCase()}</option>)}
      </select>
      <select aria-label={ru ? "Индикатор панели" : "Pane study"} value={pane.study ?? ""}
        onChange={event => onChange({ ...pane, study: WORKSPACE_PANE_STUDIES.find(study => study === event.target.value) })}>
        <option value="">{ru ? "Без индикатора" : "No study"}</option>
        <option value="ema20">EMA 20</option>
        <option value="sma50">SMA 50</option>
      </select>
    </header>
    <span className="vc-chart-comparison-source">
      {market ? [market.coin, statusText[status]].join(" · ") : statusText.unavailable}
    </span>
    {visible.length === 0 && pane.end != null && <div className="vc-chart-workspace-options">
      <span>{ru ? "Сохранённая свеча вне загруженной истории." : "Saved candle is outside available history."}</span>
      <button type="button" onClick={() => onChange({ ...pane, end: undefined })}>{ru ? "К последней" : "Latest"}</button>
    </div>}
    {visible.length > 0 && <>
      <svg viewBox="0 0 312 122" role="img" aria-label={ru ? "Свечи сравнения" : "Comparison candles"}
        data-comparison-close={visible.at(-1)?.closeTime}
        onPointerMove={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          const bar = visible[Math.min(visible.length - 1, Math.max(0, Math.floor((event.clientX - rect.left) / rect.width * visible.length)))];
          setCursor(bar?.closeTime ?? null);
          onCursor(bar?.closeTime ?? null);
        }}
        onPointerLeave={() => { setCursor(null); onCursor(null); }}
        onClick={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          const bar = visible[Math.min(visible.length - 1, Math.max(0, Math.floor((event.clientX - rect.left) / rect.width * visible.length)))];
          if (bar) onJump(bar.closeTime);
        }}>
        {visible.map((bar, i) => {
          const rising = bar.close >= bar.open;
          const color = rising ? "#45a185" : "#bd5e68";
          return <g key={bar.closeTime} fill={color} stroke={color}>
            <line x1={x(i)} x2={x(i)} y1={y(bar.high)} y2={y(bar.low)} />
            <rect x={x(i)-2} y={y(Math.max(bar.open, bar.close))} width="4"
              height={Math.max(1, Math.abs(y(bar.open) - y(bar.close)))} stroke="none" />
          </g>;
        })}
        {path && <path d={path} data-comparison-study={pane.study} stroke="currentColor" opacity=".85"
          strokeWidth="1.35" fill="none" pointerEvents="none" />}
        {index >= 0 && <line x1={x(index)} x2={x(index)} y1="0" y2="119" stroke="currentColor" strokeDasharray="3 3" />}
      </svg>
      <footer>
        <span>{inspected && <><time dateTime={new Date(inspected.closeTime).toISOString()}>
          {new Date(inspected.closeTime).toISOString().slice(5, 16).replace("T", " ")} UTC
        </time> · {formatVetoPrice(inspected.close)}</>}</span>
        <button type="button" onClick={() => {
          const index = WORKSPACE_PANE_RANGES.indexOf(count);
          onChange({ ...pane, bars: WORKSPACE_PANE_RANGES[(index + 1) % WORKSPACE_PANE_RANGES.length] ?? 42 });
        }} aria-label={ru ? "Масштаб сравнения" : "Comparison zoom"}>{count} {ru ? "свечей" : "bars"}</button>
        <button type="button" disabled={!previous} onClick={() => previous && onChange({ ...pane, end: previous.closeTime })}>
          {ru ? "Раньше" : "Earlier"}
        </button>
        {pane.end != null && <button type="button" onClick={() => onChange({ ...pane, end: undefined })}>
          {ru ? "К последней" : "Latest"}
        </button>}
        <button type="button" disabled={!inspected} onClick={() => inspected && onJump(inspected.closeTime)}>
          {ru ? "К свече" : "Go to candle"}
        </button>
      </footer>
    </>}
  </article>;
}

export function ChartWorkspaceComparison({ workspace, onChange, primary, markets, interval, rows, ready,
  cursor, onCursor, endTime, onJump, ru }: {
  workspace: ChartWorkspace; onChange: Dispatch<SetStateAction<ChartWorkspace>>;
  primary: VetoMarket | null; markets: readonly VetoMarket[]; interval: AutoChartInterval;
  rows: Candle[]; ready: boolean;
  cursor: number | null; onCursor: (time: number | null) => void; endTime: number | null;
  onJump: (time: number) => void; ru: boolean;
}) {
  if (workspace.size === 1) return null;
  const size = workspace.size;
  const panes = workspace.layouts[size];
  return <section className="vc-chart-comparison-grid" data-chart-workspace-size={size}
    aria-label={ru ? "Сравнение графиков" : "Chart comparison"}>
    {panes.map((pane, index) => {
      const market = pane.market ? markets.find(item => item.coin === pane.market) ?? null : primary;
      const sharesPrimary = market && market.coin === primary?.coin && pane.interval === interval;
      return <ComparisonPane key={size + ":" + index + ":" + market?.coin + ":" + pane.interval}
        pane={pane} market={market} markets={markets}
        {...(sharesPrimary ? { primary: { rows, status: ready ? "current" : rows.length ? "stale" : "loading" } as CandleSnapshot } : {})}
        ru={ru} endTime={workspace.linked ? endTime : null} sharedCursor={workspace.linked ? cursor : null}
        onCursor={workspace.linked ? onCursor : () => {}}
        onJump={workspace.linked ? onJump : () => {}}
        onChange={next => onChange(previous => ({
          ...previous,
          layouts: { ...previous.layouts, [size]: previous.layouts[size].map((item, i) => i === index ? next : item) },
        }))}
      />;
    })}
  </section>;
}
