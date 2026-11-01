import { useEffect, useState } from "react";
import { Activity, ArrowRight, Clock3, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { AUTO_CHART_SYMBOLS, type ChartInterval } from "@/domain/veto-auto-chart-analysis";
import { getVetoAutoChart, type AutoChartResponse } from "./veto-auto-chart.functions";
import { usePublicEvidenceClock } from "./use-public-evidence-clock";
import "./veto-home-snapshot.css";

type Packet = { key: string; busy: boolean; checked: boolean; response: AutoChartResponse | null };
const format = (n: number) => new Intl.NumberFormat("en-US", {
  maximumFractionDigits: n >= 100 ? 2 : n >= 1 ? 4 : 7,
}).format(n);
const phrase = (ru: boolean, a: string, b: string) => ru ? a : b;

/** Home uses the existing public, closed-candle source. No VETO Core status or
 * trade permission is inferred from candles. Responses expire after 35s. */
export function VetoHomeSnapshot({ ru, symbol, onSymbolChange, onChart, onLive }: {
  ru: boolean; symbol: string; onSymbolChange: (asset: string) => void;
  onChart: (asset: string) => void; onLive: (asset: string) => void;
}) {
  const [interval, setInterval] = useState<ChartInterval>("15m");
  const [revision, setRevision] = useState(0);
  const [packet, setPacket] = useState<Packet>({ key: "", busy: true, checked: false, response: null });
  const now = usePublicEvidenceClock(true);
  const key = symbol + "/" + interval;

  // Source packets expire after 35 seconds. Refresh while this screen is
  // visible, and recheck after returning from a backgrounded Telegram view.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setRevision(value => value + 1);
    };
    const timer = window.setInterval(refresh, 35_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    let canceled = false;
    // Keep only still-fresh, same-instrument evidence while the source refreshes.
    // A new asset never inherits readings from the previous selection.
    setPacket(previous => {
      const fresh = previous.key === key && previous.response &&
        previous.response.expiresAt > Date.now() ? previous.response : null;
      return { key, busy: true, checked: previous.checked, response: fresh };
    });
    const check = async () => {
      try {
        const response = await getVetoAutoChart({ data: { symbol, interval } });
        if (canceled) return;
        const valid = response &&
          response.source === "HYPERLIQUID_PUBLIC_CLOSED" &&
          response.symbol === symbol && response.interval === interval &&
          response.expiresAt > Date.now() && response.bars.length >= 55 &&
          response.bars.at(-1)?.closedAt === response.observedAt;
        setPacket(previous => {
          const fallback = previous.key === key && previous.response &&
            previous.response.expiresAt > Date.now() ? previous.response : null;
          return { key, busy: false, checked: true, response: valid ? response : fallback };
        });
      } catch {
        if (!canceled) setPacket(previous => ({
          key, busy: false, checked: true,
          response: previous.key === key && previous.response &&
            previous.response.expiresAt > Date.now() ? previous.response : null,
        }));
      }
    };
    void check();
    return () => { canceled = true; };
  }, [symbol, interval, revision, key]);

  // Never retain an expired or wrong-symbol observation as a current market fact.
  const result = packet.key === key && packet.response?.expiresAt && packet.response.expiresAt > now
    ? packet.response : null;
  const last = result?.bars.at(-1) ?? null;
  const previous = result?.bars.at(-2) ?? null;
  const change = last && previous && previous.close > 0
    ? (last.close - previous.close) / previous.close * 100 : null;
  const busy = packet.key !== key || packet.busy;
  const expired = packet.key === key && packet.response !== null && !result;
  const trend = result?.analysis.trend;
  return <section className="vc-home-snapshot" aria-busy={busy}
    aria-label={phrase(ru, "Паспорт рыночного наблюдения", "Market observation passport")}>
    <div className="vc-home-snapshot__top">
      <span className="vc-home-snapshot__eyebrow"><Activity size={15} /> VETO / MARKET SNAPSHOT</span>
      <span className="vc-home-snapshot__state" data-verified={Boolean(result)}>
        {result ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
        {result ? phrase(ru, "СВЕЧА ПОДТВЕРЖДЕНА", "CANDLE VERIFIED")
          : busy ? phrase(ru, "ПРОВЕРКА…", "CHECKING…")
          : phrase(ru, "НЕТ СВЕЖИХ ДАННЫХ", "NO FRESH DATA")}
      </span>
    </div>
    <div className="vc-home-snapshot__watchlist" role="group"
      aria-label={phrase(ru, "Быстрый выбор актива", "Quick asset selection")}>
      {(["BTC", "ETH", "SOL"] as const).map(asset =>
        <button type="button" key={asset} aria-pressed={symbol === asset}
          onClick={() => onSymbolChange(asset)}>{asset}</button>)}
      <span>{phrase(ru, "По запросу · закрытые свечи", "On demand · completed bars")}</span>
    </div>
    <div className="vc-home-snapshot__controls">
      <label><span>{phrase(ru, "Актив", "Asset")}</span>
        <select aria-label={phrase(ru, "Актив", "Asset")} value={symbol} onChange={e => {
          const next = e.currentTarget.value;
          if (AUTO_CHART_SYMBOLS.some(asset => asset === next)) onSymbolChange(next);
        }}>
          {AUTO_CHART_SYMBOLS.map(asset => <option key={asset} value={asset}>{asset}/USDT</option>)}
        </select>
      </label>
      <label><span>{phrase(ru, "Интервал", "Interval")}</span>
        <select aria-label={phrase(ru, "Интервал", "Interval")} value={interval}
          onChange={e => setInterval(e.currentTarget.value === "1h" ? "1h" : "15m")}>
          <option value="15m">15M</option><option value="1h">1H</option>
        </select>
      </label>
      <button type="button" className="vc-home-snapshot__refresh"
        aria-label={phrase(ru, "Повторить проверку источника", "Recheck the source")}
        disabled={busy} onClick={() => setRevision(x => x + 1)}>
        <RefreshCw size={18} />
      </button>
    </div>

    {busy && result ? <p className="vc-home-snapshot__refreshing" role="status">
      <RefreshCw size={13} />{phrase(ru,"Перепроверяем закрытые свечи…","Refreshing completed candles…")}
    </p> : null}
    {result && last ? <>
      <div className="vc-home-snapshot__reading" role="status">
        <div><small>{phrase(ru, "Последнее закрытие", "Last completed close")}</small>
          <strong>{format(last.close)} <em>USDT</em></strong>
        </div>
        {change !== null ? <span className="vc-home-snapshot__delta" data-positive={change >= 0}>
          {change >= 0 ? "+" : ""}{change.toFixed(2)}% <small>/{interval.toUpperCase()}</small>
        </span> : null}
      </div>
      <div className="vc-home-snapshot__metrics">
        <div><span>{phrase(ru, "Технический режим", "Technical regime")}</span><strong>
          {trend === "UP" ? phrase(ru, "Восходящий", "Upward")
            : trend === "DOWN" ? phrase(ru, "Нисходящий", "Downward")
            : phrase(ru, "Без направления", "Sideways")}
        </strong></div>
        <div><span>RSI (14)</span><strong>{result.analysis.rsi14?.toFixed(1) ?? "—"}</strong></div>
        <div><span>{phrase(ru, "Подтверждённые зоны", "Verified zones")}</span>
          <strong>{result.analysis.bands.length}</strong></div>
      </div>
      <p className="vc-home-snapshot__provenance"><Clock3 size={13} />
        HYPERLIQUID · CLOSED OHLCV · {new Date(last.closedAt).toLocaleString(ru ? "ru-RU" : "en-GB", {
          timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
        })} UTC
      </p>
    </> : <div className="vc-home-snapshot__unavailable" role="status">
      <strong>{busy ? phrase(ru, "Проверяем закрытые свечи…", "Checking closed candles…")
        : expired ? phrase(ru, "Наблюдение устарело", "Observation expired")
        : phrase(ru, "Источник пока недоступен", "Source not available")}</strong>
      <p>{phrase(ru, "Никаких подставных цен, вероятностей или сигналов. Можно обновить либо перейти в LIVE.",
        "No invented prices, probabilities or signals. Refresh or open LIVE.")}</p>
    </div>}

    <div className="vc-home-snapshot__actions">
      <button type="button" onClick={() => onChart(symbol)}>
        {phrase(ru, "Открыть AUTO CHART", "Open AUTO CHART")} <ArrowRight size={16} />
      </button>
      <button type="button" onClick={() => onLive(symbol)}>
        {phrase(ru, "Перейти в LIVE", "Go to LIVE")} <ArrowRight size={16} />
      </button>
    </div>
    <p className="vc-home-snapshot__disclaimer">{phrase(ru,
      "Это цена закрытия проверенной свечи, не биржевая цена исполнения. VETO Core и ордера здесь не подтверждаются.",
      "This is a completed-candle close, not an executable quote. VETO Core and orders are not verified here.")}</p>
  </section>;
}
