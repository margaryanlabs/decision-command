import { Download, FlaskConical, ShieldAlert, ShieldCheck, TimerReset } from "lucide-react";
import type { MarketSnapshot } from "@/domain/trading";
import type { DiscoveryScan } from "@/domain/market-discovery";
import {
  FORWARD_DISCOVERY_PROTOCOL, FORWARD_OUTCOME_WINDOW_MS,
  type DiscoveryForwardCase,
} from "@/domain/discovery-forward-study";
import { useDiscoveryProspectiveStudy } from "@/hooks/use-discovery-prospective-study";
import { useI18n } from "@/lib/i18n";
import "./discovery-prospective-panel.css";

type Props = { scan: DiscoveryScan; markets: MarketSnapshot[]; connection: string; now: number };

const STATE_LABELS: Record<DiscoveryForwardCase["status"], [string,string]> = {
  PENDING: ["FUTURE OBSERVATION PENDING", "ОЖИДАЕМ БУДУЩУЮ ЦЕНУ"],
  SUPPORTED: ["HYPOTHESIS SUPPORTED", "ГИПОТЕЗА ПОДДЕРЖАНА"],
  NOT_SUPPORTED: ["HYPOTHESIS NOT SUPPORTED", "ГИПОТЕЗА НЕ ПОДДЕРЖАНА"],
  MISSING_FUTURE_QUOTE: ["FUTURE QUOTE MISSING", "ПРОПУЩЕНО НАБЛЮДЕНИЕ"],
};
const PATTERN_LABELS: Record<DiscoveryForwardCase["pattern"], [string,string]> = {
  PRICE_DISLOCATION: ["PRICE DIVERGENCE", "ОТКЛОНЕНИЕ ЦЕНЫ"],
  FUNDING_PRESSURE: ["FUNDING PRESSURE", "ПЕРЕГРЕВ FUNDING"],
  HIGH_TURNOVER: ["HIGH TURNOVER", "ВЫСОКИЙ ОБОРОТ"],
};
function stamp(t: number | null, ru: boolean) {
  return t ? new Date(t).toLocaleString(ru ? "ru-RU" : "en-GB", {
    dateStyle:"short",timeStyle:"short",timeZone:"UTC",
  }) + " UTC" : "—";
}
function hypothesis(item: DiscoveryForwardCase, ru: boolean) {
  if (item.pattern === "HIGH_TURNOVER") {
    return ru ? "Абсолютное движение ≥0,75% через 15 мин."
      : "Absolute price move ≥0.75% at +15m.";
  }
  if (item.pattern === "FUNDING_PRESSURE") {
    return ru ? `Против funding: ${item.direction}, ≥0,25% через 60 мин.`
      : `Contrarian funding: ${item.direction}, ≥0.25% at +60m.`;
  }
  return ru ? `Возврат к медиане: ${item.direction}, ≥0,25% через 15 мин.`
    : `Peer reversion: ${item.direction}, ≥0.25% at +15m.`;
}

export function DiscoveryProspectivePanel({ scan, markets, connection, now }: Props) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { cases, summary, collecting, loaded, storageOk, toggle } = useDiscoveryProspectiveStudy(scan, markets, connection, now);
  const recent = [...cases].sort((a, b) => b.registeredAt - a.registeredAt).slice(0, 8);

  const exportCases = () => {
    if (!cases.length || typeof window === "undefined") return;
    const document = {
      protocol: FORWARD_DISCOVERY_PROTOCOL,
      evidenceClass: "BROWSER_LOCAL_UNATTESTED_RESEARCH_ONLY",
      exportedAt: new Date().toISOString(),
      disclaimer: "Local browser state, not server-audited, not independently sourced or executable trading PnL.",
      rows: cases,
    };
    const blob = new Blob([JSON.stringify(document,null,2)],{type:"application/json"});
    const objectUrl = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = "veto-discovery-prospective-local.json";
    window.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  };

  return (
    <section className="veto-discovery-study" id="veto-discovery-study" aria-labelledby="veto-discovery-study-title">
      <div className="veto-discovery-study__head">
        <div>
          <span className="veto-discovery-study__eyebrow"><FlaskConical size={15} aria-hidden="true" /> VETO / FROZEN HYPOTHESIS LAB · 01</span>
          <h3 id="veto-discovery-study-title">{ru ? "Проверяем аномалии на будущих данных" : "Test anomalies against future observations"}</h3>
          <p>{ru
            ? "Фиксируем цену и прогнозируемый результат ДО его появления. Через 15 или 60 минут проверяем первую подходящую свежую котировку. Никаких ретроспективных побед."
            : "Freeze the price and test definition BEFORE the outcome exists. At +15m or +60m, inspect the first eligible fresh quote. No hindsight winners."}</p>
        </div>
        <div className="veto-discovery-study__controls">
          <button type="button" data-enabled={collecting} onClick={toggle} disabled={!loaded || !storageOk}
            aria-pressed={collecting}>
            {collecting ? <ShieldCheck size={16}/> : <TimerReset size={16}/>}
            {collecting ? (ru ? "ЗАПИСЬ ВКЛЮЧЕНА" : "RECORDING ON")
              : (ru ? "НАЧАТЬ ИССЛЕДОВАНИЕ" : "START LOCAL STUDY")}
          </button>
          <button type="button" onClick={exportCases} disabled={!cases.length} className="veto-discovery-study__export">
            <Download size={15}/> {ru ? "ЭКСПОРТ JSON" : "EXPORT JSON"}
          </button>
        </div>
      </div>

      <div className="veto-discovery-study__metrics" aria-label={ru ? "Итоги исследования" : "Prospective study counts"}>
        <div><small>{ru ? "ЗАРЕГИСТРИРОВАНО" : "PRE-REGISTERED"}</small><strong>{summary.total}</strong></div>
        <div><small>{ru ? "ЕСТЬ БУДУЩАЯ ЦЕНА" : "FUTURE OBSERVED"}</small><strong>{summary.observed}</strong></div>
        <div><small>{ru ? "ГИПОТЕЗА ПОДДЕРЖАНА" : "SUPPORTED"}</small><strong data-color="positive">{summary.supported}</strong></div>
        <div><small>{ru ? "НЕ ПОДДЕРЖАНА" : "NOT SUPPORTED"}</small><strong data-color="negative">{summary.notSupported}</strong></div>
        <div><small>{ru ? "НЕТ БУДУЩЕЙ ЦЕНЫ" : "MISSING FOLLOW-UP"}</small><strong>{summary.missing}</strong></div>
      </div>

      <div className="veto-discovery-study__content">
        {recent.length === 0 ? <div className="veto-discovery-study__empty">
          <FlaskConical size={25}/>
          <strong>{ru ? "Пока нет зарегистрированных гипотез" : "No hypotheses registered yet"}</strong>
          <p>{ru
            ? "Включите запись. При новом свежем исследовательском наблюдении VETO зафиксирует гипотезу и дождётся будущих цен. Пустое исследование не содержит результатов."
            : "Enable recording. When a fresh qualifying anomaly is observed, VETO will freeze the hypothesis and wait for future prices. No recorded cases means no outcome claims."}</p>
        </div> : <div className="veto-discovery-study__records">
          {recent.map(item => <article key={item.id} className="veto-discovery-study__record" data-status={item.status}>
            <div className="veto-discovery-study__record-top">
              <span><strong>{item.symbol}</strong><small>{PATTERN_LABELS[item.pattern][ru ? 1 : 0]}</small></span>
              <b>{STATE_LABELS[item.status][ru ? 1 : 0]}</b>
            </div>
            <p>{hypothesis(item, ru)}</p>
            <div className="veto-discovery-study__record-facts">
              <span><small>{ru ? "ЗАПИСАНО" : "REGISTERED"}</small><b>{stamp(item.registeredAt,ru)}</b></span>
              <span><small>{ru ? "СРОК" : "TARGET"}</small><b>{stamp(item.targetAt,ru)}</b></span>
              <span><small>{ru ? "СТАРТ / USD" : "ENTRY / USD"}</small><b>{item.entryPrice.toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:5})}</b></span>
              <span><small>{ru ? "НОВАЯ ЦЕНА" : "FUTURE PRICE"}</small>
                <b>{item.futurePrice === null ? "—" : item.futurePrice.toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:5})}</b></span>
            </div>
            {item.measuredAt && <div className="veto-discovery-study__observed">
              {ru ? "Наблюдаемое изменение: " : "Observed move: "}
              <b>{item.observedReturnPct!>0?"+":""}{item.observedReturnPct!.toFixed(3)}%</b>
              <small>{stamp(item.measuredAt,ru)}</small>
            </div>}
          </article>)}
        </div>}
      </div>

      <div className="veto-discovery-study__protocol">
        <strong><ShieldAlert size={16}/> {ru ? "КРИТИЧЕСКИЕ ОГРАНИЧЕНИЯ" : "EVIDENCE BOUNDARIES"}</strong>
        <p>{ru
          ? "Это локальная запись браузера, а не независимый серверный реестр. Эксперимент работает при открытой странице. Если в течение 2 минут после планового срока не получена новая подтверждённая котировка, кейс считается ПРОПУЩЕННЫМ, а не успешным или неуспешным. Нельзя пересчитать его по более поздней цене."
          : "Browser-local, not an independent server ledger. Only records while the page is active. Without a verified quote within two minutes after the target, the case is MISSING—not won or lost. We never substitute a much later price."}</p>
        <p>{ru
          ? "Фиксированные правила: отклонение цены → гипотеза возврата ≥0,25% за 15 мин; funding → противоположное направление ≥0,25% за 60 мин; большой оборот/OI → абсолютное движение ≥0,75% за 15 мин. Это движения цены ДО издержек, без сделок, стакана, проскальзывания и статистической независимости."
          : "Frozen rules: price dislocation → reversion ≥0.25% after 15m; funding pressure → opposite direction ≥0.25% after 60m; turnover/OI → absolute move ≥0.75% after 15m. These are price observations BEFORE costs, without fills, order book, slippage or independent sampling."}</p>
        <small>{FORWARD_DISCOVERY_PROTOCOL} · {ru ? "ОКНО ПРОВЕРКИ" : "FOLLOW-UP WINDOW"} {FORWARD_OUTCOME_WINDOW_MS/60_000}m ·
          {ru ? "ЛОКАЛЬНЫЕ ДАННЫЕ, БЕЗ АТТЕСТАЦИИ" : "UNATTESTED LOCAL DATA"}
          {!storageOk ? " · STORAGE UNAVAILABLE" : ""}
        </small>
      </div>
    </section>
  );
}
