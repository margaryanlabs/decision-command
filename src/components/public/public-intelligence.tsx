import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { observedClosedCandles } from "@/domain/observed-closed-candles";
import { useActiveAsset } from "@/lib/active-asset-context";
import { Activity, ArrowRight, ArrowUpRight, BookOpen, Clock3, Database, FlaskConical, Radio, ShieldCheck, Waypoints } from "lucide-react";
import { VetoMark } from "@/components/shared/logo";
import { useI18n } from "@/lib/i18n";
import { usePublicDatasetProof } from "@/data/intelligence/use-public-dataset-proof";
import { formatPublicEvidenceNumber, type PublicEvidenceNumber } from "@/domain/public-dataset-proof";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import "./public-intelligence.css";

function Time({ value, ru }: { value: string | null; ru: boolean }) {
  if (!value || !Number.isFinite(Date.parse(value))) return <span>—</span>;
  return <time dateTime={value}>{new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short", year: "numeric" })} UTC</time>;
}
function EvidenceCard({ label, metric, ru, caption }: { label: string; metric: PublicEvidenceNumber; ru: boolean; caption: string }) {
  return <article className="veto-evidence-stat">
    <div className="veto-evidence-stat-top"><span>{label}</span><span className={metric.status === "CURRENT" ? "veto-evidence-indicator is-current" : "veto-evidence-indicator"}>{metric.status === "CURRENT" ? (ru ? "СВЕЖИЙ ОТЧЁТ" : "RECENT REPORT") : metric.status === "STALE" ? (ru ? "ИСТОРИЧЕСКИЙ СРЕЗ" : "HISTORICAL SNAPSHOT") : (ru ? "НЕТ ДАННЫХ" : "UNAVAILABLE")}</span></div>
    <div className="veto-evidence-number">{formatPublicEvidenceNumber(metric.value, ru ? "ru" : "en")}</div>
    <p>{caption}</p>
    <small>{ru ? "Источник обновлён: " : "Source refreshed: "}<Time value={metric.updatedAt} ru={ru}/></small>
  </article>;
}
export function PublicDataEvidence() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { evidence, state, error } = usePublicDatasetProof();
  return <section className="veto-public-evidence" aria-labelledby="dataset-proof-heading" id="dataset">
    <div className="veto-evidence-intro">
      <div><div className="veto-evidence-kicker"><Database size={14}/>{ru ? "ПРОВЕРЯЕМАЯ ИНФРАСТРУКТУРА" : "MEASURABLE INFRASTRUCTURE"}</div>
      <h2 id="dataset-proof-heading">{ru ? "За каждым решением — данные. Не обещания." : "Behind every decision: evidence. Not promises."}</h2></div>
      <Link to="/data" className="veto-evidence-link">{ru ? "Открыть Data Observatory" : "Explore Data Observatory"}<ArrowUpRight size={17}/></Link>
    </div>
    <div className="veto-evidence-metrics" aria-busy={state === "LOADING"}>
      <EvidenceCard label="RAW + DERIVED RECORDS" metric={evidence.rawAndFeatureRows} ru={ru} caption={ru ? "Рыночные наблюдения и вычисленные факторы; это не сделки пользователей." : "Market observations and derived features; not user trades."}/>
      <EvidenceCard label="DECISION RECORDS" metric={evidence.decisionRecords} ru={ru} caption={ru ? "Записи системных решений; не исполненные ордера." : "System decision records, not executed orders."}/>
      <EvidenceCard label="MEASURED OUTCOMES" metric={evidence.measuredOutcomes} ru={ru} caption={ru ? "Наблюдения после решений, а не доказанная доходность." : "Post-decision observations, not verified investment returns."}/>
    </div>
    {state === "HISTORICAL" ? <div role="status" className="my-4 rounded-xl border border-amber-300/20 bg-amber-300/[.045] p-3 text-xs leading-5 text-amber-100/80">{ru ? "Соединение с базой временно не подтверждено. Показаны последние сохранённые и датированные показатели — это не текущие значения. Рыночные решения и сигналы по ним не рассчитываются." : "Live database access is not confirmed. Showing the last dated, historical counts, not current totals. These figures cannot be used to calculate trading signals."}</div> : state === "UNAVAILABLE" ? <div role="status" className="my-4 rounded-xl border border-white/10 p-3 text-xs text-white/60">{ru ? "Показатели временно недоступны." : "Data metrics are temporarily unavailable."}{error ? ` [${error}]` : ""}</div> : null}
    <div className="veto-evidence-foot">
      <span><ShieldCheck size={14}/>{ru ? "Агрегированные показатели из публичного каталога VETO · обновление источника отдельно от страницы" : "Aggregates from VETO's public catalog · source freshness shown per metric"}</span>
      <span>{ru ? "Реально наблюдаемые биржевые потоки: " : "Observed market-data feeds: "}{state === "READY" && evidence.venuesStatus === "CURRENT" && evidence.observedVenues.length > 0 ? evidence.observedVenues.join(" · ").toUpperCase() : (ru ? "текущая работа не подтверждена" : "current operation unverified")}</span>
    </div>
  </section>;
}
function marketPrice(value: number | null, ru: boolean) {
  if (value == null || !Number.isFinite(value) || value <= 0) return "—";
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: value >= 100 ? 0 : 2,
  }).format(value);
}


/** Exchange-observed, CLOSED candles only. No synthetic or interpolated quotes. */
function PublicObservedCandleTrail({ symbol, ru }: { symbol: string; ru: boolean }) {
  const [series, setSeries] = useState<{ symbol: string; closes: number[]; observedAt: number | null; status: "LOADING" | "OBSERVED" | "UNAVAILABLE" }>({
    symbol, closes: [], observedAt: null, status: "LOADING",
  });
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const now = Date.now();
        const rows = await fetchCandles(symbol, "15m", 48);
        const verified = observedClosedCandles(rows, now).slice(-48);
        const contiguous = verified.length >= 8;
        if (!cancelled) setSeries({
          symbol, closes: contiguous ? verified.map((c) => c.close) : [],
          observedAt: contiguous ? (verified.at(-1)?.completedAt ?? null) : null,
          status: contiguous ? "OBSERVED" : "UNAVAILABLE",
        });
      } catch {
        if (!cancelled) setSeries({symbol, closes: [], observedAt: null, status: "UNAVAILABLE"});
      }
    };
    setSeries({symbol, closes: [], observedAt: null, status: "LOADING"});
    void refresh();
    const timer = window.setInterval(() => void refresh(), 120_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [symbol]);
  const points = series.symbol === symbol ? series.closes : [];
  const path = useMemo(() => {
    if (points.length < 8) return "";
    const low = Math.min(...points);
    const high = Math.max(...points);
    if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0) return "";
    const span = high - low;
    return points.map((v, i) => {
      const x = 4 + i / (points.length - 1) * 312;
      const y = span === 0 ? 43 : 78 - ((v - low) / span) * 70;
      return (i ? "L" : "M") + x.toFixed(2) + "," + y.toFixed(2);
    }).join(" ");
  }, [points]);
  const isCurrent = series.symbol === symbol && series.observedAt !== null
    && Date.now() - series.observedAt <= 35 * 60_000 && series.observedAt <= Date.now();
  const up = points.length >= 2 && points[points.length - 1]! >= points[0]!;
  const loading = series.symbol !== symbol || series.status === "LOADING";
  return <div className="veto-theatre-trail" aria-label={ru ? "График реальных закрытых 15-минутных свечей" : "Observed closed 15-minute candles"}>
    <div className="veto-theatre-trail__header"><span>{ru ? "ИСТОРИЯ ЦЕНЫ" : "OBSERVED PRICE HISTORY"} <b>15M / HYPERLIQUID</b></span><span>{isCurrent ? (ru ? "СВЕЖИЕ СВЕЧИ" : "RECENT CANDLES") : path ? (ru ? "ИСТОРИЧЕСКИЙ РЯД" : "HISTORICAL SERIES") : loading ? (ru ? "ЗАГРУЗКА" : "LOADING") : (ru ? "ИСТОРИЯ НЕДОСТУПНА" : "HISTORY UNAVAILABLE")}</span></div>
    {path ? <div className="veto-theatre-trail__chart" data-trend={up ? "up" : "down"} role="img" aria-label={ru ? symbol + ": реальные исторические цены, график " + (up ? "вырос" : "снизился") : symbol + ": actual observed candle closes, " + (up ? "higher" : "lower") + " over sampled interval"}>
      <svg viewBox="0 0 320 88" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="79" x2="320" y2="79" stroke="rgba(255,255,255,.08)" strokeDasharray="3 6" />
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
      </svg>
    </div> : <div className="veto-theatre-trail__empty" role="status">{loading
      ? (ru ? "Читаем публичные свечи..." : "Fetching public market candles...")
      : (ru ? "Нет непрерывного проверенного ряда. График не моделируется." : "No continuous verified series. No synthetic chart.")}</div>}
    <div className="veto-theatre-trail__foot"><span>{ru ? "Закрытые свечи · не прогноз" : "Closed candles · not a forecast"}</span><span>{series.symbol === symbol && series.observedAt && path ? new Date(series.observedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : "—"}</span></div>
  </div>;
}

const HERO_SYMBOLS = ["BTC", "ETH", "SOL"] as const;

function evidenceScore(value: number | null, live: boolean) {
  return live && value !== null && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) : null;
}

export function PublicMarketPulse() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol: globalSymbol, setSymbol } = useActiveAsset();
  const activeSymbol: (typeof HERO_SYMBOLS)[number] = HERO_SYMBOLS.includes(globalSymbol as (typeof HERO_SYMBOLS)[number]) ? (globalSymbol as (typeof HERO_SYMBOLS)[number]) : "BTC";
  const setActiveSymbol = (next: (typeof HERO_SYMBOLS)[number]) => setSymbol(next);
  const radar = useDecisionRadar([...HERO_SYMBOLS]);
  const snapshots = radar.snapshots;
  const current = radar.bySymbol[activeSymbol] ?? snapshots[0];
  const isCurrentDecision = (s: (typeof snapshots)[number] | undefined) => Boolean(
    s && s.isLive && !s.hydrating && s.updatedAt > 0 && radar.now - s.updatedAt <= 60_000 && s.updatedAt <= radar.now + 5_000,
  );
  const decisionLive = isCurrentDecision(current);
  const quoteLive = current?.priceState === "LIVE" && current.price !== null && Number.isFinite(current.price);
  const quoteKnown = Boolean(current && current.price !== null && Number.isFinite(current.price) && (current.priceState === "LIVE" || current.priceState === "STALE"));
  const quoted = snapshots.filter((s) => s.priceState === "LIVE" && s.price !== null).length;
  const decisions = snapshots.filter((s) => isCurrentDecision(s)).length;
  const confidence = evidenceScore(current?.confidence ?? null, decisionLive);
  const coverage = evidenceScore(current?.evidenceCoverage ?? null, decisionLive);
  const safety = evidenceScore(current?.safetyScore ?? null, decisionLive);
  const observed = current?.updatedAt && decisionLive ? new Date(current.updatedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "UTC",
  }) + " UTC" : null;
  const decision = decisionLive && current ? current.state.replaceAll("_", " ") : (ru ? "НЕТ РЕШЕНИЯ" : "NOT AVAILABLE");
  const metrics = [
    { label: ru ? "Доверие к evidence" : "Evidence confidence", value: confidence, key: "confidence" },
    { label: ru ? "Покрытие источников" : "Source coverage", value: coverage, key: "coverage" },
    { label: ru ? "Безопасность рынка" : "Market safety", value: safety, key: "safety" },
  ];
  const onKeyTabs = (event: KeyboardEvent<HTMLButtonElement>, symbol: (typeof HERO_SYMBOLS)[number]) => {
    const index = HERO_SYMBOLS.indexOf(symbol);
    const next = event.key === "ArrowRight" ? (index + 1) % HERO_SYMBOLS.length
      : event.key === "ArrowLeft" ? (index + HERO_SYMBOLS.length - 1) % HERO_SYMBOLS.length
      : event.key === "Home" ? 0 : event.key === "End" ? HERO_SYMBOLS.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const nextSymbol = HERO_SYMBOLS[next];
    if (!nextSymbol) return;
    setActiveSymbol(nextSymbol);
    const tabs = event.currentTarget.closest('[role="tablist"]');
    (tabs?.querySelector('[data-symbol="' + nextSymbol + '"]') as HTMLButtonElement | null)?.focus();
  };

  return <section className="veto-market-pulse veto-market-pulse--theatre" aria-label={ru ? "Интерактивный терминал VETO: рынок и решения" : "Interactive VETO market and decision terminal"}>
    <header className="veto-theatre-header">
      <div className="veto-theatre-header__brand"><span className="veto-theatre-beacon" data-active={quoted > 0}/><span>VETO <b>/</b> INTELLIGENCE CORE</span></div>
      <span className="veto-theatre-header__truth">{quoted > 0
        ? (ru ? "НАБЛЮДАЕМЫЕ ДАННЫЕ" : "SOURCE OBSERVATIONS")
        : (ru ? "ОЖИДАНИЕ ИСТОЧНИКОВ" : "AWAITING SOURCES")}</span>
      <span className="veto-theatre-header__index">01 <b>/</b> 03</span>
    </header>
    <div className="veto-theatre-stage">
      <div className="veto-theatre-stage__left">
        <div className="veto-theatre-kicker">{ru ? "ПРОВЕРКА АКТИВА" : "ASSET INTELLIGENCE"} <span>/ 001</span></div>
        <div role="tablist" className="veto-theatre-tabs" aria-label={ru ? "Выберите актив" : "Select an asset"}>
          {HERO_SYMBOLS.map((symbol) => <button
            key={symbol} type="button" role="tab" data-symbol={symbol}
            id={"veto-hero-tab-" + symbol}
            aria-controls="veto-hero-active-observation"
            aria-selected={activeSymbol === symbol}
            tabIndex={activeSymbol === symbol ? 0 : -1}
            onClick={() => setActiveSymbol(symbol)}
            onKeyDown={(event) => onKeyTabs(event, symbol)}
          >{symbol}</button>)}
        </div>
        <div id="veto-hero-active-observation" className="veto-theatre-price" role="tabpanel" aria-labelledby={"veto-hero-tab-" + activeSymbol}>
          <span className="veto-theatre-price__label">{ru ? "Наблюдаемая цена" : "Observed market price"} <b>USD</b></span>
          <strong>{quoteKnown && current ? marketPrice(current.price, ru) : "—"}</strong>
          <div className="veto-theatre-price__meta">
            <span className={quoteLive ? "is-live" : ""}><Radio size={12} />{quoteLive ? (ru ? "АКТУАЛЬНО" : "CURRENT") : current?.priceState === "STALE" ? (ru ? "УСТАРЕЛО" : "STALE") : (ru ? "НЕ ПОДТВЕРЖДЕНО" : "UNVERIFIED")}</span>
            <span className={(quoteKnown && current?.change24h != null && current.change24h < 0) ? "is-down" : "is-up"}>{quoteKnown && current?.change24h !== null && current?.change24h !== undefined && Number.isFinite(current.change24h)
              ? (current.change24h > 0 ? "+" : "") + current.change24h.toFixed(2) + "% / 24h"
              : (ru ? "Нет данных 24ч" : "24h unavailable")}</span>
          </div>
        </div>
        <PublicObservedCandleTrail symbol={activeSymbol} ru={ru} />
        <div className="veto-theatre-source-note">{ru ? "Цена не является разрешением на сделку." : "A market quote is not trade authorization."}</div>
      </div>
      <div className="veto-theatre-stage__right">
        <div className="veto-theatre-core" data-observed={decisionLive} data-state={decisionLive ? current?.state : "UNAVAILABLE"} aria-label={ru ? "Статус подтверждённого решения" : "Verified decision status"}>
          <div className="veto-theatre-core__field" aria-hidden="true"/>
          <div className="veto-theatre-core__ring veto-theatre-core__ring--one" aria-hidden="true" />
          <div className="veto-theatre-core__ring veto-theatre-core__ring--two" aria-hidden="true" />
          <div className="veto-theatre-core__orbit-node veto-theatre-core__orbit-node--top" aria-hidden="true" />
          <div className="veto-theatre-core__orbit-node veto-theatre-core__orbit-node--bottom" aria-hidden="true" />
          <div className="veto-theatre-core__content">
            <VetoMark className="veto-theatre-core__mark" />
            <small>VETO <span>/</span> DECISION</small>
            <strong aria-live="polite">{decision}</strong>
            <span className="veto-theatre-core__state">{decisionLive ? (ru ? "СВЕЖЕЕ ДОКАЗАТЕЛЬСТВО" : "FRESH EVIDENCE") : (ru ? "НЕТ СВЕЖЕГО ПОДТВЕРЖДЕНИЯ" : "NO FRESH VERIFICATION")}</span>
          </div>
          <span className="veto-theatre-core__caption veto-theatre-core__caption--left">DATA / 01</span>
          <span className="veto-theatre-core__caption veto-theatre-core__caption--right">RISK / 03</span>
        </div>
      </div>
    </div>
    <div className="veto-theatre-proof" aria-label={ru ? "Верифицированные параметры" : "Verified evidence measurements"}>
      {metrics.map((metric) => <div className="veto-theatre-proof__metric" key={metric.key}>
        <div><span>{metric.label}</span><strong>{metric.value == null ? "—" : metric.value + "%"}</strong></div>
        <div className="veto-theatre-proof__track" role={metric.value == null ? undefined : "meter"} aria-label={metric.label} aria-valuemin={metric.value == null ? undefined : 0} aria-valuemax={metric.value == null ? undefined : 100} aria-valuenow={metric.value ?? undefined}>
          <span style={{width: metric.value == null ? "0%" : metric.value + "%"}} data-observed={metric.value !== null}/>
        </div>
      </div>)}
    </div>
    <footer className="veto-theatre-footer">
      <div className="veto-theatre-footer__trust"><Clock3 size={14}/><span>{observed ? (ru ? "Решение обновлено: " : "Decision observed: ") + observed : (ru ? "Время решения будет показано после подтверждения" : "Decision timestamp pending trusted evidence")}</span></div>
      <Link to="/live">{ru ? "Исследовать решение" : "Inspect the decision"}<ArrowUpRight size={16}/></Link>
    </footer>
    <div className="veto-theatre-ribbon">
      <span>{ru ? "РЫНОЧНЫЕ ДАННЫЕ" : "MARKET FEEDS"} <b>{quoted}/{snapshots.length}</b></span>
      <span>{ru ? "ПОДТВЕРЖДЁННЫЕ РЕШЕНИЯ" : "VERIFIED DECISIONS"} <b>{decisions}/{snapshots.length}</b></span>
      <Link to="/data">{ru ? "ИСТОЧНИКИ" : "SOURCES"}<ArrowRight size={14}/></Link>
    </div>
  </section>;
}
const RESEARCH = [
  {number:"01", title:"Financial Frontier", descRu:"Публичный научный журнал, гипотезы, отрицательные результаты и методология.", descEn:"Published experiments, falsification, negative results and methodology.",statusRu:"ПУБЛИЧНЫЙ ЖУРНАЛ",statusEn:"PUBLIC JOURNAL",url:"/frontier" as const,icon:FlaskConical},
  {number:"02", title:"VETO Academy",descRu:"Книга, обучение риску и научные лаборатории. Без обещаний заработка.",descEn:"A book, risk education and research labs. No profit promises.",statusRu:"ПУБЛИЧНАЯ БЕТА",statusEn:"PUBLIC BETA",url:"/academy" as const,icon:BookOpen},
  {number:"03", title:"Discovery Bench",descRu:"Проверка гипотез и репликации; исследование отдельно от торговли.",descEn:"Hypothesis testing and replication; separate from capital allocation.",statusRu:"ИССЛЕДОВАНИЕ",statusEn:"RESEARCH",url:"/academy/discovery" as const,icon:Waypoints},
];
export function PublicResearchExperience(){
  const {locale}=useI18n(); const ru=locale==="ru";
  return <section className="veto-research-map" id="research" aria-labelledby="research-map-heading">
    <div className="veto-evidence-kicker"><FlaskConical size={14}/>VETO RESEARCH & DISCOVERY</div>
    <h2 id="research-map-heading">{ru ? "Мы публикуем не только результаты. Мы публикуем пределы наших знаний." : "Our research includes the results that did not work."}</h2>
    <p className="veto-research-intro">{ru ? "Исследовательский слой существует отдельно от торгового контура. Неподтверждённые гипотезы не получают право управлять капиталом." : "Research stays separate from trade authority. Unverified hypotheses never receive capital permission."}</p>
    <div className="veto-research-grid">{RESEARCH.map(({number,title,descRu,descEn,statusRu,statusEn,url,icon:Icon})=><Link to={url} className="veto-research-cell" key={number}>
      <div className="veto-research-cell-top"><span>{number} / RESEARCH DIVISION</span><Icon size={20}/></div>
      <h3>{title}</h3><p>{ru?descRu:descEn}</p><div className="veto-research-cell-bottom"><span>{ru?statusRu:statusEn}</span><ArrowUpRight size={19}/></div>
    </Link>)}</div>
    <p className="veto-research-warning">{ru ? "Alpha Factory и автономные научные циклы остаются экспериментальными и не представлены как запущенные production-сервисы." : "Alpha Factory and autonomous scientific cycles remain experimental; they are not represented as active production services."}</p>
  </section>;
}
