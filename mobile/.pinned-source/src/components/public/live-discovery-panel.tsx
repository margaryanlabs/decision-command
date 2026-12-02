import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity, ArrowRight, Bell, BellOff, ChartNoAxesCombined, Clock3,
  FlaskConical, Gauge, RadioTower, Search, ShieldAlert, ShieldCheck,
} from "lucide-react";
import type { MarketSnapshot } from "@/domain/trading";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { classifyOpportunity } from "@/domain/live-opportunity-radar";
import { isProductionDecisionSymbol } from "@/domain/instrument-identity";
import {
  DISCOVERY_MARKET_SYMBOLS, DISCOVERY_MIN_UNIVERSE, DISCOVERY_MIN_VOLUME_USD,
  DISCOVERY_MIN_OPEN_INTEREST_USD, DISCOVERY_MODEL_VERSION,
  scanMarketDiscovery, type DiscoveryPattern,
} from "@/domain/market-discovery";
import { useMarketDiscoveryAlerts } from "@/hooks/use-market-discovery-alerts";
import { DiscoveryProspectivePanel } from "./discovery-prospective-panel";
import { DiscoveryServerLab } from "./discovery-server-lab";
import { AssetMark } from "@/components/shared/asset-identity";
import { useI18n } from "@/lib/i18n";
import "./live-discovery-panel.css";

type Props = {
  markets: MarketSnapshot[];
  connection: string;
  now: number;
  snapshots: VetoLiveSnapshot[];
  onSelect: (symbol: string) => void;
};
type Filter = "ALL" | DiscoveryPattern;
const FILTERS: Filter[] = ["ALL", "PRICE_DISLOCATION", "FUNDING_PRESSURE", "HIGH_TURNOVER"];
const titles: Record<DiscoveryPattern, [string,string]> = {
  PRICE_DISLOCATION: ["PRICE DIVERGENCE", "ОТКЛОНЕНИЕ ЦЕНЫ"],
  FUNDING_PRESSURE: ["FUNDING PRESSURE", "ПЕРЕГРЕВ FUNDING"],
  HIGH_TURNOVER: ["HIGH OI TURNOVER", "ВЫСОКИЙ ОБОРОТ / OI"],
};
const explanations: Record<DiscoveryPattern, [string,string]> = {
  PRICE_DISLOCATION: [
    "24h change is an outlier compared to observed peer assets. This does not forecast continuation or reversal.",
    "Изменение за 24 часа выделяется среди наблюдаемых активов. Это не прогноз продолжения или разворота.",
  ],
  FUNDING_PRESSURE: [
    "Absolute reported funding differs strongly from peers. It does not prove liquidation risk or short/long edge.",
    "Абсолютная ставка funding существенно отличается от других активов. Это не доказательство преимущества LONG/SHORT.",
  ],
  HIGH_TURNOVER: [
    "24h traded notional is unusually high relative to current open interest versus the observed peer set. Not a volume spike.",
    "Суточный объём необычно велик относительно текущего открытого интереса и других активов. Это не доказанный всплеск объёма.",
  ],
};
function money(value: number, ru: boolean) {
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    notation:"compact", maximumFractionDigits:2,
    style:"currency", currency:"USD",
  }).format(value);
}
function time(at: number, ru: boolean) {
  return new Date(at).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
    timeZone:"UTC", hour:"2-digit", minute:"2-digit", second:"2-digit",
  }) + " UTC";
}

export function LiveDiscoveryPanel({ markets, connection, now, snapshots, onSelect }: Props) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const scan = useMemo(
    () => scanMarketDiscovery(markets, connection, now, DISCOVERY_MARKET_SYMBOLS),
    [markets, connection, now],
  );
  const alerts = useMarketDiscoveryAlerts(scan);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const matching = scan.observations.filter(item =>
    (filter === "ALL" || filter === item.pattern) &&
    item.symbol.includes(query.trim().toUpperCase()),
  );
  const shown = expanded ? matching : matching.slice(0, 6);
  const bySymbol = Object.fromEntries(snapshots.map(row => [row.symbol, row]));
  const ready = scan.status !== "INSUFFICIENT";

  return (
    <section className="veto-discovery" id="live-discovery" aria-labelledby="live-discovery-title">
      <header className="veto-discovery__head">
        <div>
          <span className="veto-discovery__eyebrow"><RadioTower size={15} /> VETO / AUTONOMOUS MARKET DISCOVERY</span>
          <h2 id="live-discovery-title">{ru ? "VETO ищет то, что рынок упускает." : "Find what stands out before forming a thesis."}</h2>
          <p>{ru
            ? "Автоматический исследовательский сканер. Сравнивает наблюдаемые изменения цены, funding и оборот на открытый интерес без платных AI-запросов. Это гипотезы для проверки, не сигналы."
            : "Automatic research screen. Compares observed price moves, funding and turnover-to-open-interest against live peers without paid AI calls. These are hypotheses for review, not trade signals."}</p>
        </div>
        <Link to="/research-terminal">{ru ? "Исследовательский терминал" : "Research terminal"} <ArrowRight size={15}/></Link>
      </header>

      <div className="veto-discovery__summary" role="status">
        <div className="veto-discovery__summary-item">
          <span><Activity size={15}/> {ru ? "АНОМАЛИЙ" : "ANOMALIES"}</span>
          <b>{ready ? scan.observations.length : "—"}</b>
          <small>{ready ? (ru ? "Из фактических наблюдений" : "Observed, not predicted")
            : (ru ? "Ожидаем минимум 8 рынков" : "Waiting for eight live markets")}</small>
        </div>
        <div className="veto-discovery__summary-item">
          <span><Gauge size={15}/> {ru ? "ПРОВЕРЕННЫХ ИСТОЧНИКОВ" : "FRESH ASSETS"}</span>
          <b>{scan.verified}<i> / {scan.requested}</i></b>
          <small>{ru ? "Hyperliquid · прямые наблюдения" : "Hyperliquid · direct observations"}</small>
        </div>
        <div className="veto-discovery__summary-item">
          <span><ShieldCheck size={15}/> {ru ? "РЕЖИМ" : "AUTHORITY"}</span>
          <b className="veto-discovery__research-badge">RESEARCH ONLY</b>
          <small>{ru ? "Никакой автоматической торговли" : "No automated trade execution"}</small>
        </div>
      </div>

      <div className="veto-discovery__toolbar">
        <div className="veto-discovery__filters" role="group" aria-label={ru ? "Фильтр аномалий" : "Anomaly filter"}>
          {FILTERS.map(value => (
            <button type="button" key={value} data-active={filter === value}
              aria-pressed={filter === value} onClick={() => { setFilter(value); setExpanded(false); }}>
              {value === "ALL" ? (ru ? "ВСЕ НАБЛЮДЕНИЯ" : "ALL OBSERVATIONS") : titles[value][ru ? 1 : 0]}
            </button>
          ))}
        </div>
        <label className="veto-discovery__search">
          <Search size={14}/><input type="search" value={query} onChange={e => setQuery(e.target.value)}
            aria-label={ru ? "Поиск монеты" : "Search coin"}
            placeholder={ru ? "Поиск актива" : "Find asset"} />
        </label>
      </div>

      <div className="veto-discovery__cards">
        {shown.map(item => {
          const known = isProductionDecisionSymbol(item.symbol);
          const current = bySymbol[item.symbol];
          const currentVerdict = known && current ? classifyOpportunity(current, now) : "OFFLINE";
          const verifiedEntry = currentVerdict === "ENTRY";
          return (
            <article className="veto-discovery__card" key={item.id} data-pattern={item.pattern}>
              <div className="veto-discovery__card-top">
                <span className="veto-discovery__asset"><AssetMark symbol={item.symbol} size={30}/>
                  <strong>{item.symbol}</strong><small>HYPERLIQUID PERP</small>
                </span>
                <span className="veto-discovery__pattern">{titles[item.pattern][ru ? 1 : 0]}</span>
              </div>
              <div className="veto-discovery__reading">
                <strong>{item.pattern === "PRICE_DISLOCATION"
                  ? (item.change24h > 0 ? "+" : "") + item.change24h.toFixed(2) + "%"
                  : item.pattern === "FUNDING_PRESSURE"
                    ? (item.fundingRate >= 0 ? "+" : "") + (item.fundingRate * 100).toFixed(4) + "%"
                    : item.turnover.toFixed(2) + "x"}</strong>
                <div><span>{ru ? "Отклонение от медианы" : "Robust peer deviation"}</span>
                  <b>{(item.robustDeviation > 0 ? "+" : "") + item.robustDeviation.toFixed(2)}</b>
                </div>
              </div>
              <p>{explanations[item.pattern][ru ? 1 : 0]}</p>
              <div className="veto-discovery__facts">
                <span><small>{ru ? "Объём 24ч" : "24h volume"}</small><b>{money(item.volume24h, ru)}</b></span>
                <span><small>OPEN INTEREST</small><b>{money(item.openInterest, ru)}</b></span>
                <span><small>{ru ? "Наблюдение" : "Observed"}</small><b>{time(item.observedAt, ru)}</b></span>
              </div>
              <div className="veto-discovery__card-foot">
                <span data-entry={verifiedEntry}>
                  {verifiedEntry ? (ru ? "ДОПУСК VETO ПОДТВЕРЖДЁН" : "VETO ENTRY VERIFIED")
                    : known ? (ru ? "НЕТ ПОДТВЕРЖДЁННОГО ВХОДА" : "NO VERIFIED ENTRY")
                      : (ru ? "ТОЛЬКО ИССЛЕДОВАНИЕ" : "WATCH-ONLY ASSET")}
                </span>
                {known ? (
                  <button type="button" onClick={() => {
                    onSelect(item.symbol);
                    document.getElementById("veto-live-decision-stage")?.scrollIntoView({behavior:"smooth",block:"start"});
                  }}>
                    {ru ? "РЕШЕНИЕ VETO" : "VETO DECISION"} <ArrowRight size={14}/>
                  </button>
                ) : <Link to="/markets">{ru ? "РЫНОЧНЫЕ ДАННЫЕ" : "MARKET DATA"} <ArrowRight size={14}/></Link>}
              </div>
            </article>
          );
        })}
        {!shown.length && <div className="veto-discovery__empty">
          <FlaskConical size={27} />
          <strong>{scan.status === "INSUFFICIENT"
            ? (ru ? "Недостаточно свежих данных для исследования" : "Insufficient fresh data to run the scan")
            : (ru ? "По текущим условиям аномалий не обнаружено" : "No anomalies match the current screen")}</strong>
          <p>{scan.status === "INSUFFICIENT"
            ? (ru ? "Сканер не вычисляет сравнения без достаточной выборки независимых активов." :
              "The scanner will not compute peer anomalies without sufficient independently observed assets.")
            : (ru ? "Отсутствие аномалий не означает, что рынок безопасен. Можно изменить фильтр." :
              "No anomalies found does not establish a safe market. You can change the filter.")}</p>
          {(filter !== "ALL" || query) && <button type="button" onClick={() => {setFilter("ALL");setQuery("");}}>
            {ru ? "Сбросить фильтры" : "Clear filters"}
          </button>}
        </div>}
      </div>
      {matching.length > 6 && <button type="button" className="veto-discovery__expand"
        onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        {expanded ? (ru ? "Свернуть" : "Show less")
          : ru ? `Показать все (${matching.length})` : `Show all (${matching.length})`}
      </button>}

      <div className="veto-discovery__alert-row">
        <div><span>{alerts.enabled ? <Bell size={17}/> : <BellOff size={17}/>}
          {ru ? "Уведомления о новых исследовательских аномалиях" : "Notify on newly observed research anomalies"}</span>
          <small>{alerts.notice === "denied"
            ? (ru ? "Уведомления запрещены браузером. Проверьте настройки." : "Permission denied; check browser settings.")
            : alerts.notice === "unsupported"
              ? (ru ? "Этот браузер не поддерживает локальные уведомления." : "Browser notifications unavailable.")
              : alerts.notice === "error"
                ? (ru ? "Не удалось включить уведомления." : "Could not enable notifications.")
                : (ru ? "Только при открытой вкладке. Без повторов каждые 10 секунд. Не торговые сигналы." :
                  "Only while the page is open. No repeating tick alerts. Not trading signals.")}</small>
        </div>
        <button type="button" onClick={() => void alerts.toggle()} disabled={!alerts.supported}
          aria-pressed={alerts.enabled} data-active={alerts.enabled}>
          {alerts.enabled ? (ru ? "ВЫКЛЮЧИТЬ" : "DISABLE") : (ru ? "ВКЛЮЧИТЬ" : "ENABLE")}
        </button>
      </div>

      <DiscoveryServerLab now={now} />
      <DiscoveryProspectivePanel scan={scan} markets={markets} connection={connection} now={now} />

      <details className="veto-discovery__methods">
        <summary><ChartNoAxesCombined size={16}/> {ru ? "Методология и ограничения сканера" : "Scanner methodology and limits"}</summary>
        <div>
          <p>{ru ? "Модель — описательное сравнение активов в одной рыночной выборке, не обученная прогнозная модель. Медиа́на и MAD×1.4826 с нижней границей разброса снижают влияние выбросов. Порог отклонения ≥2.75, дополнительные абсолютные пороги по типам событий." :
            "This is an observational cross-section, not a trained forecasting model. Median and MAD × 1.4826 with dispersion floors reduce outlier sensitivity. Deviation threshold ≥2.75 plus absolute pattern thresholds."}</p>
          <p>{ru ? `Для допуска к анализу нужны минимум ${DISCOVERY_MIN_UNIVERSE} свежих активов; по каждому — объём ≥ ${money(DISCOVERY_MIN_VOLUME_USD,ru)}, открытый интерес ≥ ${money(DISCOVERY_MIN_OPEN_INTEREST_USD,ru)}, достоверное время источника. Цена, funding и OI приходят с одной площадки: мы не называем это независимым многобиржевым подтверждением.` :
            `At least ${DISCOVERY_MIN_UNIVERSE} fresh assets are required. Each needs 24h volume ≥ ${money(DISCOVERY_MIN_VOLUME_USD,ru)}, open interest ≥ ${money(DISCOVERY_MIN_OPEN_INTEREST_USD,ru)}, and a trusted source timestamp. Price, funding and OI come from one venue—not independent multi-venue confirmation.`}</p>
          <p>{ru ? "Отбор гипотез не устанавливает вероятность прибыли, рыночное преимущество, сигнал BUY/SELL или право открыть сделку. Сравнения не учитывают историческую устойчивость и требуют проспективной проверки на новых данных." :
            "These observations are not probabilities, edge estimates, BUY/SELL signals or permission to trade. They lack historical persistence evidence and require prospective out-of-sample testing."}</p>
          <small>{DISCOVERY_MODEL_VERSION}</small>
        </div>
      </details>
      <div className="veto-discovery__disclaimer">
        <ShieldAlert size={16}/>{ru
          ? "Важное различие: обнаружение необычного движения ≠ подтверждённый торговый вход. Торговое решение может публиковать только существующий движок Trade Admission + Market Safety."
          : "Critical distinction: detecting an unusual move ≠ clearing a trade. Only existing Trade Admission + Market Safety can publish a verified market entry."}
      </div>
    </section>
  );
}
