import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowRight, ArrowUpRight, RefreshCw, Radar, ShieldAlert } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { analyzeAutoChart, type AutoChartInterval } from "@/domain/auto-chart-analysis";
import {
  radarUnavailable, rankRadarObservations, summarizeRadarObservation,
  type RadarObservation,
} from "@/domain/veto-charts-radar";

const SYMBOLS = ["BTC", "ETH", "SOL"] as const;
type SymbolName = (typeof SYMBOLS)[number];
const round = (value: number | null) =>
  value == null || !Number.isFinite(value) ? "—" :
    new Intl.NumberFormat("en-US", { maximumFractionDigits: value < 10 ? 4 : value < 100 ? 3 : 2 }).format(value);
const date = (value: number | null, ru: boolean) =>
  value == null ? "—" : new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }) + " UTC";
const direction = (value: RadarObservation["direction"], ru: boolean) =>
  value === "UP" ? (ru ? "Восходящая" : "Upward") :
  value === "DOWN" ? (ru ? "Нисходящая" : "Downward") :
  (ru ? "Диапазон" : "Range");

export function VetoChartsMarketRadar({
  interval, activeSymbol, ru, onSelectSymbol,
}: {
  interval: AutoChartInterval;
  activeSymbol: SymbolName;
  ru: boolean;
  onSelectSymbol: (symbol: SymbolName) => void;
}) {
  const [snapshots, setSnapshots] = useState<RadarObservation[]>(
    SYMBOLS.map((s) => radarUnavailable(s, "LOADING"))
  );
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [pending, setPending] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadRadar() {
      if (!cancelled) {
        setPending(true);
        setSnapshots(SYMBOLS.map((s) => radarUnavailable(s, "LOADING")));
      }
      const results = await Promise.allSettled(SYMBOLS.map(async (symbol) => {
        const candles = await fetchCandles(symbol, interval, 240);
        const observedAt = Date.now();
        return summarizeRadarObservation(symbol, analyzeAutoChart(candles, interval, observedAt));
      }));
      if (cancelled) return;
      setSnapshots(results.map((item, index) =>
        item.status === "fulfilled" ? item.value : radarUnavailable(SYMBOLS[index], "SOURCE_ERROR")
      ));
      setFetchedAt(Date.now());
      setPending(false);
    }
    void loadRadar();
    const timer = window.setInterval(() => void loadRadar(), 120_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [interval, refresh]);

  const ordered = useMemo(() => rankRadarObservations(snapshots), [snapshots]);
  const proximityCount = snapshots.filter(s => s.status === "READY" && s.proximity === "NEAR").length;
  const verifiedCount = snapshots.filter(s => s.status === "READY").length;

  return <div className="v3-radar" aria-label={ru ? "Рыночный радар VETO" : "VETO market radar"}>
    <div className="v3-radar-intro">
      <div className="v3-radar-status"><Radar size={18}/>
        <div><strong>{ru ? "VETO Market Radar" : "VETO Market Radar"}</strong>
          <small>{interval.toUpperCase()} · HYPERLIQUID · {ru ? "ЗАКРЫТЫЕ СВЕЧИ" : "CLOSED BARS"}</small>
        </div>
        <button type="button" disabled={pending} onClick={() => setRefresh(n => n + 1)}
          aria-label={ru ? "Обновить сканирование" : "Refresh market scan"}><RefreshCw size={15}/></button>
      </div>
      <p>{ru ? "Три рынка, проверенные одной логикой. В начале списка — цены ближе всего к подтверждённым уровням, если расстояние измеримо." :
        "Three markets, one deterministic analysis. Verified markets nearest their confirmed price levels appear first."}</p>
      <div className="v3-radar-stats"><span>{ru ? "Проверено" : "Verified"} <b>{verifiedCount}/3</b></span>
        <span>{ru ? "В пределах 1 ATR" : "Within 1 ATR"} <b>{proximityCount}</b></span></div>
    </div>
    <div className="v3-radar-list">
      {ordered.map(market => <button key={market.symbol} type="button" className={"v3-radar-item"+(market.symbol===activeSymbol?" active":"")}
        onClick={() => { if (market.status === "READY") onSelectSymbol(market.symbol as SymbolName); }}
        disabled={market.status !== "READY"}
        aria-label={ru ? "Открыть " + market.symbol + " на графике" : "Open " + market.symbol + " in chart"}>
        <div className="v3-radar-market">
          <span className="v3-radar-market-icon">{market.symbol==="BTC"?"₿":market.symbol==="ETH"?"◆":"◎"}</span>
          <span className="v3-radar-symbol">{market.symbol}<small>/USD</small></span>
          {market.status==="READY" && <span className={"v3-radar-bias "+(market.direction==="UP"?"up":market.direction==="DOWN"?"down":"flat")}>
            {direction(market.direction,ru)}</span>}
          {market.symbol===activeSymbol&&<span className="v3-radar-current">{ru?"ОТКРЫТ":"OPEN"}</span>}
        </div>
        {market.status==="READY" ? <>
          <div className="v3-radar-line"><strong>{round(market.price)}</strong>
            <span className={market.move20Pct!=null&&market.move20Pct<0?"negative":"positive"}>
              {market.move20Pct!=null?(market.move20Pct>=0?"+":"")+market.move20Pct.toFixed(2)+"%":"—"}
            </span></div>
          <div className="v3-radar-line v3-radar-level">
            <span>{market.nearestLevel ?
              (market.nearestLevel.kind==="support" ? (ru?"Поддержка":"Support") : (ru?"Сопротивление":"Resistance")) :
              (ru?"Уровень не подтверждён":"No confirmed level")}</span>
            <span>{round(market.nearestLevel?.price??null)}</span>
          </div>
          <div className="v3-radar-line v3-radar-distance">
            <span>{market.distanceAtr==null?"—":
              (market.proximity==="NEAR" ? (ru?"≤ 1 ATR от уровня":"≤ 1 ATR from level") :
                (ru?"Расстояние до уровня":"Distance to level"))}</span>
            <span>{market.distanceAtr==null?"—":market.distanceAtr.toFixed(2)+" ATR"}</span>
          </div>
          <div className="v3-radar-end"><small>{date(market.lastClosedAt,ru)}</small><ArrowUpRight size={15}/></div>
        </> : <div className="v3-radar-unavailable"><ShieldAlert size={14}/>
          {market.status==="LOADING"?(ru?"Получаем свечи…":"Fetching candles…"):
           market.status==="STALE"?(ru?"Свечи устарели":"Stale candles"):
           market.status==="SOURCE_ERROR"?(ru?"Источник недоступен":"Source unavailable"):
           (ru?"Недостаточно данных":"Insufficient history")}</div>}
      </button>)}
    </div>
    <div className="v3-radar-foot"><Activity size={14}/>
      <span>{ru?"«Близко к уровню» означает расстояние до 1 ATR, а не сигнал на вход и не вероятность успеха.":
        "Near means a distance up to 1 ATR, not a trade entry or statistical confidence."}
      <br/>{fetchedAt?(ru?"Проверка: ":"Checked: ")+date(fetchedAt,ru):""}</span>
    </div>
  </div>;
}
