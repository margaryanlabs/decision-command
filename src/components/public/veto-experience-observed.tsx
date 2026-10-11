import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowRight, Clock3, Database, ExternalLink, Info, RadioTower, RotateCw, ShieldAlert } from "lucide-react";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { fetchCandles } from "@/data/market/market-intelligence";
import { observedClosedCandles } from "@/domain/observed-closed-candles";
import { projectExperienceObservation } from "@/domain/experience-observation";
import type { SandboxAsset } from "./veto-intro-sandbox";
import "./veto-experience-observed.css";

const SYMBOLS = ["BTC", "ETH", "SOL"];
type Language = "ru" | "en";
type ObservedSeries = {
  symbol: SandboxAsset;
  closes: number[];
  completedAt: number | null;
  status: "LOADING" | "OBSERVED" | "HISTORICAL" | "UNAVAILABLE";
};
const COPY = {
  ru: {
    eyebrow: "ОТКРЫТЫЕ НАБЛЮДЕНИЯ / ТОЛЬКО ЧТЕНИЕ",
    title: "Не картинка. Наблюдение.",
    desc: "Ниже — отдельный публичный слой VETO. Цены, решения и исторические свечи имеют свои источники и независимую проверку времени. Данные не передаются в учебную Risk Firewall.",
    source: "ИСТОЧНИК И ДОСТОВЕРНОСТЬ",
    engine: "Решение VETO",
    engineSource: "Публичные записи VETO · источник со своей свежестью",
    quote: "Рыночная цена",
    quoteSource: "VETO public market / observation timestamp",
    data: "Исторические свечи",
    dataSource: "Hyperliquid · закрытые 15-минутные свечи",
    current: "АКТУАЛЬНО",
    stale: "УСТАРЕЛО",
    unavailable: "НЕДОСТУПНО",
    loading: "ЗАГРУЗКА",
    wait: "Нет подтверждённого текущего решения",
    reason: "Наблюдаемая причина",
    nextTrigger: "Переоценка при",
    model: "Версия модели",
    noSource: "Подтверждённый источник отсутствует. Не заменяем данные догадкой.",
    viewReal: "Смотреть доказательства VETO NOW",
    viewData: "Каталог публичных данных",
    quoteLabel: "Наблюдаемая цена · USD",
    coverage: "Покрытие",
    confidence: "Доверие",
    safety: "Оценка безопасности",
    candle: "ОБЪЕКТИВНЫЙ ГРАФИК / 15M",
    noChart: "Нет достаточного непрерывного набора закрытых свечей. График не рисуем.",
    candleNote: "Только наблюдаемые исторические цены. Не прогноз и не разрешение на сделку.",
    older: "История старше 45 минут · не считается текущей.",
    timestamp: "Время источника",
    hardBoundary: "READ-ONLY. Это не цена входа, не исполнение и не персональная рекомендация. Никакие наблюдения не изменяют учебную проверку риска.",
    refresh: "Обновить историю",
    close: "Сравните с учебной симуляцией: синтетические и наблюдаемые ряды никогда не смешиваются.",
  },
  en: {
    eyebrow: "PUBLIC OBSERVATIONS / READ ONLY",
    title: "Evidence, not a visual trick.",
    desc: "This separate VETO public-data layer exposes market prices, decision status and completed historical candles with independent source timestamps. It never feeds the training Risk Firewall.",
    source: "SOURCE AND TRUST",
    engine: "VETO decision",
    engineSource: "VETO public decision observations · independently freshness-qualified",
    quote: "Market price",
    quoteSource: "VETO public market / source timestamp",
    data: "Historical candles",
    dataSource: "Hyperliquid · closed 15-minute exchange candles",
    current: "CURRENT",
    stale: "STALE",
    unavailable: "UNAVAILABLE",
    loading: "LOADING",
    wait: "No current verified decision",
    reason: "Observed reason code",
    nextTrigger: "Reconsider when",
    model: "Model version",
    noSource: "Verified evidence is unavailable. The screen will not invent replacements.",
    viewReal: "Inspect real evidence in VETO NOW",
    viewData: "Public data catalog",
    quoteLabel: "Observed price · USD",
    coverage: "Coverage",
    confidence: "Confidence",
    safety: "Market safety",
    candle: "OBSERVED HISTORY / 15M",
    noChart: "Not enough contiguous, completed candles. No chart is rendered.",
    candleNote: "Observed historical closes only. Not a forecast or authority to trade.",
    older: "History exceeds 45 minutes · not a current feed.",
    timestamp: "Source timestamp",
    hardBoundary: "READ-ONLY. No entry prices, orders, portfolio recommendations or live risk permission. These observations never alter the training firewall.",
    refresh: "Refresh candles",
    close: "Compare with the training simulation: observed and synthetic data are never mixed.",
  },
};

const timeLabel = (timestamp: number | null, ru: boolean) =>
  timestamp && Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleString(ru ? "ru-RU" : "en-GB", {
      timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
    }) + " UTC"
    : "—";

const usd = (amount: number | null, ru: boolean) =>
  amount !== null && Number.isFinite(amount) && amount > 0
    ? new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
      style: "currency", currency: "USD", minimumFractionDigits: amount >= 100 ? 0 : 2,
      maximumFractionDigits: amount >= 100 ? 0 : 2,
    }).format(amount)
    : "—";

function HistoricalClosedChart({ symbol, language }: { symbol: SandboxAsset; language: Language }) {
  const ru = language === "ru";
  const t = COPY[language];
  const [refresh, setRefresh] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setClock(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);
  const [series, setSeries] = useState<ObservedSeries>({ symbol, closes: [], completedAt: null, status: "LOADING" });
  useEffect(() => {
    let cancelled = false;
    setSeries({ symbol, closes: [], completedAt: null, status: "LOADING" });
    const load = async () => {
      try {
        const now = Date.now();
        const rows = await fetchCandles(symbol, "15m", 48);
        if (cancelled) return;
        const candles = observedClosedCandles(rows, now).slice(-48);
        const completedAt = candles.at(-1)?.completedAt ?? null;
        const eligible = candles.length >= 8 && completedAt !== null && completedAt <= now && now - completedAt <= 24 * 60 * 60_000;
        const fresh = eligible && completedAt !== null && now - completedAt <= 45 * 60_000;
        setSeries({
          symbol,
          closes: eligible ? candles.map((c) => c.close) : [],
          completedAt: eligible ? completedAt : null,
          status: !eligible ? "UNAVAILABLE" : fresh ? "OBSERVED" : "HISTORICAL",
        });
      } catch {
        if (!cancelled) setSeries({ symbol, closes: [], completedAt: null, status: "UNAVAILABLE" });
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [symbol, refresh]);
  const points = series.symbol === symbol ? series.closes : [];
  const svgPath = useMemo(() => {
    if (points.length < 8) return "";
    const low = Math.min(...points);
    const high = Math.max(...points);
    if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0) return "";
    const span = high - low;
    return points.map((point, index) => {
      const x = 10 + index / (points.length - 1) * 540;
      const y = span === 0 ? 100 : 175 - ((point - low) / span) * 150;
      return (index ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    }).join(" ");
  }, [points]);
  const status = series.symbol !== symbol ? "LOADING" : series.status === "OBSERVED" && series.completedAt !== null && clock - series.completedAt > 45 * 60_000 ? "HISTORICAL" : series.status;
  return <div className="veto-obs-history">
    <header className="veto-obs-history-header">
      <div><span>{t.candle}</span><strong>{symbol} / USD · HYPERLIQUID</strong></div>
      <div><span className="veto-obs-status" data-status={status}>{status === "OBSERVED" ? t.current : status === "HISTORICAL" ? t.stale : status === "LOADING" ? t.loading : t.unavailable}</span>
      <button type="button" onClick={() => setRefresh((count) => count + 1)} aria-label={t.refresh}><RotateCw size={16}/></button></div>
    </header>
    {svgPath
      ? <svg viewBox="0 0 560 200" preserveAspectRatio="none" role="img" className="veto-obs-history-chart" aria-label={ru ? "Реальные наблюдаемые закрытые свечи 15 минут" : "Real observed closed 15-minute candle history"}>
        {[35,85,135,185].map((y) => <line key={y} x1="5" x2="555" y1={y} y2={y} stroke="white" strokeOpacity=".08" strokeDasharray="4 7"/>)}
        <path d={svgPath} fill="none" stroke="#f1a28d" strokeWidth="2.3" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      </svg>
      : <div className="veto-obs-history-empty" role="status"><Activity size={22}/>{status==="LOADING"?t.loading:t.noChart}</div>}
    <div className="veto-obs-history-foot"><span>{status==="HISTORICAL"?t.older:t.candleNote}</span><span><Clock3 size={13}/>{timeLabel(series.symbol===symbol?series.completedAt:null,ru)}</span></div>
  </div>;
}

/** Public observation viewer is opt-in, read-only, and mounted separately from the simulator. */
export function VetoExperienceObserved({ symbol, onSymbolChange, language }: {
  symbol: SandboxAsset;
  onSymbolChange: (symbol: SandboxAsset) => void;
  language: Language;
}) {
  const t = COPY[language];
  const ru = language === "ru";
  const radar = useDecisionRadar(SYMBOLS);
  const snapshot = radar.bySymbol[symbol];
  const view = projectExperienceObservation(snapshot, symbol, radar.now);
  const decisionStatus = view.decisionStatus;
  const quoteStatus = view.priceStatus;
  return <section className="veto-obs" aria-label={t.eyebrow}>
    <div className="veto-obs-heading"><div><span className="veto-obs-kicker"><RadioTower size={13}/>{t.eyebrow}</span><h3>{t.title}</h3><p>{t.desc}</p></div><span className="veto-obs-readonly"><ShieldAlert size={13}/>READ ONLY</span></div>
    <div className="veto-obs-assets" role="group" aria-label={ru?"Выбрать наблюдаемый актив":"Choose observed asset"}>
      {(["BTC","ETH","SOL"] as const).map((token) => <button type="button" key={token} aria-pressed={symbol===token} className={symbol===token?"is-active":""} onClick={()=>onSymbolChange(token)}>{token}<small>/USDT</small></button>)}
    </div>
    <div className="veto-obs-metrics">
      <div className="veto-obs-metric"><span>{t.quoteLabel}</span><strong>{usd(view.price,ru)}</strong>
        <span className="veto-obs-status" data-status={quoteStatus}>{quoteStatus==="CURRENT"?t.current:quoteStatus==="STALE"?t.stale:t.unavailable}</span>
        <small>{t.timestamp}: {timeLabel(view.priceUpdatedAt,ru)}</small>
      </div>
      <div className="veto-obs-metric"><span>{t.engine}</span><strong className="veto-obs-decision" data-status={decisionStatus}>{view.decision ?? "—"}</strong>
        <span className="veto-obs-status" data-status={decisionStatus}>{decisionStatus==="CURRENT"?t.current:decisionStatus==="STALE"?t.stale:t.unavailable}</span>
        <small>{t.timestamp}: {timeLabel(view.decisionUpdatedAt,ru)}</small>
      </div>
      <div className="veto-obs-metric veto-obs-metric--quality"><span>{t.source}</span>
        <strong>{decisionStatus==="CURRENT" && view.evidenceCoverage!==null?view.evidenceCoverage+"%":"—"}</strong>
        <small>{t.coverage}</small><small>{t.confidence}: {view.confidence===null?"—":view.confidence+"%"}</small><small>{t.safety}: {view.safetyScore===null?"—":view.safetyScore+"%"}</small>
      </div>
    </div>
    <div className="veto-obs-provenance">
      <div><Database size={16}/><span><b>{t.engine}</b><small>{t.engineSource}</small></span></div>
      <div><Activity size={16}/><span><b>{t.quote}</b><small>{t.quoteSource}</small></span></div>
      <div><Clock3 size={16}/><span><b>{t.data}</b><small>{t.dataSource}</small></span></div>
    </div>
    <HistoricalClosedChart symbol={symbol} language={language} />
    {view.decision!==null && <div className="veto-obs-explanation">
      {view.reasonCodes.length>0 && <p><strong>{t.reason}:</strong> {view.reasonCodes.join(" · ")}</p>}
      {view.nextTrigger && <p><strong>{t.nextTrigger}:</strong> {view.nextTrigger}</p>}
      {view.modelVersion && <p><strong>{t.model}:</strong> {view.modelVersion}</p>}
    </div>}
    {view.decision===null && <p className="veto-obs-unavailable"><ShieldAlert size={16}/>{t.noSource}</p>}
    <div className="veto-obs-warning"><LockKeyholeIcon/>{t.hardBoundary}</div>
    <footer className="veto-obs-actions">
      <Link to="/live">{t.viewReal}<ExternalLink size={15}/></Link>
      <Link to="/data">{t.viewData}<ArrowRight size={15}/></Link>
    </footer>
    <p className="veto-obs-last-note"><Info size={13}/>{t.close}</p>
  </section>;
}
function LockKeyholeIcon() { return <ShieldAlert size={16}/>; }
