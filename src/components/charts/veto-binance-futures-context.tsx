import { useEffect, useState } from "react";
import { Activity, ChevronDown, RefreshCcw, ShieldAlert } from "lucide-react";
import {
  BINANCE_CONTEXT_MAX_AGE_MS, fetchBinanceFuturesContext,
  type BinanceContextPart, type BinanceFuturesContext,
} from "@/data/market/binance-futures-context";
import "./veto-binance-futures-context.css";

const compact = (value: number, digits = 2) =>
  Number.isFinite(value) ? new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits, notation: "compact",
  }).format(value) : "—";
const number = (value: number, digits=2) =>
  Number.isFinite(value) ? new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
  }).format(value) : "—";
function fresh<T>(part: BinanceContextPart<T> | undefined, now: number): T | null {
  return part?.state === "VERIFIED" && part.data &&
    part.observedAt !== null && Number.isSafeInteger(part.observedAt) && part.observedAt>0 && Number.isSafeInteger(now) && part.observedAt <= now &&
    now - part.observedAt <= BINANCE_CONTEXT_MAX_AGE_MS ? part.data : null;
}

/** Binance REST snapshots, not a WebSocket depth reconstruction.
 * Visibility/open state and source identity bound every request.
 * Does not change candles, strategies, orders, risk or Paper Bot.
 */
export function VetoBinanceFuturesContext({
  symbol, quote, enabled, ru,
}: {
  symbol: string;
  quote: string;
  enabled: boolean;
  ru: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<BinanceFuturesContext | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [, setClock] = useState(() => Date.now());

  useEffect(() => {
    setData(null);
    setOpen(false);
    setRequesting(false);
  }, [symbol]);

  useEffect(() => {
    if (!enabled || !open || !symbol.startsWith("BINANCE:USDM:")) return;
    let active = true;
    let busy = false;
    let lastAttemptAt = 0;
    let inFlight: AbortController | null = null;
    const fetchOnce = async () => {
      if (!active || busy || document.visibilityState === "hidden" || !navigator.onLine) return;
      // Focus, online and visibility events often arrive together on Android.
      // A manual Refresh changes revision and starts a fresh lifecycle.
      const now = Date.now();
      if (now - lastAttemptAt < 30_000) return;
      lastAttemptAt = now;
      busy = true;
      setRequesting(true);
      const request = new AbortController();
      inFlight = request;
      const deadline = window.setTimeout(() => request.abort(), 10_000);
      try {
        const snapshot = await fetchBinanceFuturesContext(symbol, request.signal);
        if (active && !request.signal.aborted) setData(snapshot);
      } catch {
        if (active) setData(null);
      } finally {
        window.clearTimeout(deadline);
        if (inFlight === request) inFlight = null;
        if (active) setRequesting(false);
        busy = false;
      }
    };
    void fetchOnce();
    const interval = window.setInterval(() => void fetchOnce(), 45_000);
    const onResume = () => { if (document.visibilityState === "visible") void fetchOnce(); };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("online", onResume);
    return () => {
      active = false;
      inFlight?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("online", onResume);
    };
  }, [symbol, enabled, open, revision]);

  useEffect(() => {
    if (!open) return;
    const tick = () => setClock(Date.now());
    tick();
    const timer = window.setInterval(tick, 1_000);
    document.addEventListener("visibilitychange",tick);
    window.addEventListener("offline",tick);
    window.addEventListener("online",tick);
    return () => {window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);window.removeEventListener("offline",tick);window.removeEventListener("online",tick);};
  }, [open]);

  if (!symbol.startsWith("BINANCE:USDM:")) return null;
  const active=enabled&&(typeof document==="undefined"||document.visibilityState==="visible")&&(typeof navigator==="undefined"||navigator.onLine);
  const clock=Date.now();
  const snapshot = active && data?.instrumentId === symbol ? data : null;
  const premium = fresh(snapshot?.premium, clock);
  const oi = fresh(snapshot?.openInterest, clock);
  const depth = fresh(snapshot?.depth, clock);
  const available = [premium, oi, depth].filter(Boolean).length;
  const status = !enabled ? "DISABLED" : !active ? "PAUSED" : requesting && !snapshot ? "LOADING"
    : !snapshot || available === 0 ? "UNAVAILABLE"
      : available === 3 ? "PARTIAL_SNAPSHOT" : "PARTIAL";
  const onClickRefresh = () => {
    setData(null); // old observations never linger as new observations
    setRevision(n => n + 1);
  };
  return <section className="v153-futures-context" data-v153-binance-context
    data-v153-context-state={status} aria-label={ru?"Рыночный контекст фьючерсов Binance USD-M":"Binance USD-M futures context"}>
    <button type="button" className="v153-context-header" aria-expanded={open}
      onClick={() => setOpen(x => !x)}>
      <span className="v153-context-brand"><Activity size={16} aria-hidden="true"/>
        <strong>BINANCE FUTURES</strong><small>{ru?"РЫНОЧНЫЙ КОНТЕКСТ":"MARKET CONTEXT"}</small></span>
      <span className="v153-context-status">{status === "DISABLED" ? (ru?"ВЫКЛ.":"OFF")
        : status === "PAUSED" ? (ru ? "ПАУЗА" : "PAUSED")
        : status === "LOADING" ? (ru ? "ЗАГРУЗКА" : "LOADING")
          : status === "PARTIAL_SNAPSHOT" ? (ru ? "3 ИСТОЧНИКА" : "3 SOURCES")
            : available ? `${available}/3` : (ru?"НЕТ ДАННЫХ":"NO DATA")}</span>
      <ChevronDown size={16} className={open ? "is-open" : ""} aria-hidden="true"/>
    </button>
    {open && <div className="v153-context-body">
      <p className="v153-context-intro">
        {ru ? "Независимые REST-срезы Binance USDⓈ-M. Данные могут поступать в разное время. Не сигналы, не стакан исполнения."
          : "Independent Binance USDⓈ-M REST snapshots. Sources can update at different times. Not trade signals or executable depth."}
      </p>
      <div className="v153-context-grid">
        <div className="v153-context-metric" data-source={premium ? "verified" : "unavailable"}>
          <small>{ru?"РАСЧЁТНАЯ ЦЕНА":"MARK PRICE"}</small>
          <strong>{premium ? number(premium.markPrice, 6) : "—"}</strong>
          <span>{ru ? "Индекс" : "Index"}: {premium ? number(premium.indexPrice, 6) : "—"}</span>
        </div>
        <div className="v153-context-metric" data-source={premium ? "verified" : "unavailable"}>
          <small>{ru?"СТАВКА ФИНАНСИРОВАНИЯ":"DISPLAYED FUNDING"}</small>
          <strong>{premium ? number(premium.displayedFundingRate * 100, 5) + "%" : "—"}</strong>
          <span>{ru ? "След. расчёт" : "Next funding"}: {
            premium ? new Date(premium.nextFundingTime).toISOString().slice(11, 16) + " UTC" : "—"
          }</span>
        </div>
        <div className="v153-context-metric" data-source={oi ? "verified" : "unavailable"}>
          <small>{ru?"ОТКРЫТЫЙ ИНТЕРЕС":"OPEN INTEREST"}</small>
          <strong>{oi ? compact(oi.openInterestUnits, 3) : "—"}</strong>
          <span>{ru ? "Единицы OI по бирже; не USD" : "Exchange-reported OI units, not USD"}</span>
        </div>
        <div className="v153-context-metric" data-source={depth ? "verified" : "unavailable"}>
          <small>{ru ? "СПРЕД СТАКАНА" : "BOOK SPREAD"}</small>
          <strong>{depth ? number(depth.spreadBps, 2) + " bps" : "—"}</strong>
          <span>20 {ru ? "уровней · однократный REST-срез" : "levels · REST snapshot"}</span>
        </div>
      </div>
      <div className="v153-context-depth" data-source={depth ? "verified" : "unavailable"}>
        <span>{ru ? "Bid-объём" : "Bid depth"}: <b>{depth ? compact(depth.bidDepthQuote) + " " + quote : "—"}</b></span>
        <span>{ru ? "Ask-объём" : "Ask depth"}: <b>{depth ? compact(depth.askDepthQuote) + " " + quote : "—"}</b></span>
        <span>{ru ? "Перекос объёма" : "Depth imbalance"}: <b>{
          depth ? number(depth.imbalance * 100, 1) + "%" : "—"
        }</b></span>
      </div>
      <div className="v153-context-footer">
        <span><ShieldAlert size={13} aria-hidden="true"/>{
          !enabled ? (ru ? "Источник отключён" : "Source disabled")
            : available === 3 ? (ru ? "Три отдельных источника; не синхронный поток"
              : "Three independent receipts; not a synchronized feed")
              : (ru ? "Часть данных недоступна или устарела" : "Some data unavailable or stale")
        }</span>
        <button type="button" disabled={requesting || !enabled} onClick={onClickRefresh}>
          <RefreshCcw size={14} aria-hidden="true"/>
          {ru ? "Обновить" : "Refresh"}
        </button>
      </div>
      <small className="v153-context-disclaimer">{ru
        ? "Funding — показанный биржей параметр, не подтверждённая выплата. OI — единицы по бирже. Объём стакана — ограниченный снимок, не гарантия исполнения."
        : "Funding is an exchange-displayed rate, not a settled payment. OI uses exchange-reported units. Depth is a limited snapshot, not a fill guarantee."}</small>
    </div>}
  </section>;
}
