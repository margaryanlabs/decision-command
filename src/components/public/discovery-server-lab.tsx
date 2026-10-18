import { useMemo } from "react";
import { Activity, Clock3, Database, FlaskConical, Server, ShieldAlert, ShieldCheck } from "lucide-react";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { useI18n } from "@/lib/i18n";
import { DiscoveryFrictionPanel } from "./discovery-friction-panel";
import { DiscoveryIntegrityConsole } from "./discovery-integrity-console";
import { DiscoveryArchivePanel } from "./discovery-archive-panel";
import { DiscoveryModelQuality } from "./discovery-model-quality";
import { DiscoveryPeerScorecards } from "./discovery-peer-scorecards";
import "./discovery-server-lab.css";

type MarketReceipt = { symbol: string; observed_at: string; request_id: number };
type ServerCase = {
  id: string; symbol: string; pattern: string; direction: string; source: string;
  registered_at: string; quote_received_at: string; target_at: string; entry_price: number; threshold_pct: number;
};
type ServerOutcome = {
  hypothesis_id: string; status: "SUPPORTED" | "NOT_SUPPORTED" | "MISSING_FUTURE_QUOTE";
  assessed_at: string; quote_received_at: string | null;
  observed_return_pct: number | null; hypothesis_move_pct: number | null;
};
const WINDOW_MS = 3 * 60_000;
const fmtTime = (value: string | undefined, ru: boolean) => {
  if (!value) return "—";
  const t = Date.parse(value);
  return Number.isFinite(t)
    ? new Date(t).toLocaleString(ru ? "ru-RU" : "en-GB", {
      timeZone: "UTC", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
    }) + " UTC"
    : "—";
};
const statusText = (status: string, ru: boolean) => {
  if (status === "SUPPORTED") return ru ? "ГИПОТЕЗА ПОДДЕРЖАНА" : "SUPPORTED";
  if (status === "NOT_SUPPORTED") return ru ? "НЕ ПОДДЕРЖАНА" : "NOT SUPPORTED";
  if (status === "MISSING_FUTURE_QUOTE") return ru ? "НЕТ БУДУЩЕЙ ЦЕНЫ" : "MISSING FUTURE QUOTE";
  return ru ? "ОЖИДАЕТ ПРОВЕРКИ" : "PENDING";
};
export function DiscoveryServerLab({ now }: { now: number }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const source = usePublicEvidence<MarketReceipt>(
    "/veto_discovery_sr_ticks?select=symbol,observed_at,request_id&order=observed_at.desc&limit=40",
    15_000,
  );
  const cases = usePublicEvidence<ServerCase>(
    "/veto_discovery_sr_hypotheses?select=id,symbol,pattern,direction,registered_at,quote_received_at,target_at,entry_price,threshold_pct,source&order=registered_at.desc&limit=100",
    20_000,
  );
  const outcomes = usePublicEvidence<ServerOutcome>(
    "/veto_discovery_sr_outcomes?select=hypothesis_id,status,assessed_at,quote_received_at,observed_return_pct,hypothesis_move_pct&order=assessed_at.desc&limit=100",
    20_000,
  );
  const latestAt = Math.max(0,...source.rows.map(item => Date.parse(item.observed_at) || 0));
  const currentSource = source.transport === "LIVE" &&
    Number.isFinite(now) && latestAt > 0 && latestAt <= now + 5000 && now - latestAt <= WINDOW_MS;
  const observationsInWindow = new Set(
    source.rows.filter(row => {
      const t = Date.parse(row.observed_at);
      return Number.isFinite(t) && t <= now + 5000 && now - t <= WINDOW_MS;
    }).map(row => row.symbol),
  ).size;
  const byCaseId = useMemo(() => Object.fromEntries(
    outcomes.rows.map(item => [item.hypothesis_id, item]),
  ), [outcomes.rows]);
  const resultCounts = useMemo(() => {
    const counts = { supported: 0, unsupported: 0, missing: 0, pending: 0 };
    for (const item of cases.rows) {
      const verdict = byCaseId[item.id]?.status;
      if (verdict === "SUPPORTED") counts.supported++;
      else if (verdict === "NOT_SUPPORTED") counts.unsupported++;
      else if (verdict === "MISSING_FUTURE_QUOTE") counts.missing++;
      else counts.pending++;
    }
    return counts;
  }, [cases.rows, byCaseId]);
  const loaded = source.transport !== "CONNECTING" && cases.transport !== "CONNECTING";
  const broken = ["DEGRADED","MISSING_ENV"].includes(source.transport) ||
    ["DEGRADED","MISSING_ENV"].includes(cases.transport) ||
    ["DEGRADED","MISSING_ENV"].includes(outcomes.transport);

  return <section className="veto-srv-study" aria-labelledby="veto-srv-study-heading">
    <header className="veto-srv-study__head">
      <div>
        <div className="veto-srv-study__eyebrow"><Server size={15} /> VETO / SERVER PROSPECTIVE LAB</div>
        <h3 id="veto-srv-study-heading">{ru ? "Гипотезы под наблюдением сервера" : "Server-owned prospective evidence"}</h3>
        <p>{ru
          ? "Отдельный серверный журнал: сбор открытых данных раз в минуту, регистрация проверяемых гипотез ДО будущего движения и независимый по времени контроль результатов. Страница не должна оставаться открытой."
          : "Separate server ledger: public market data collected every minute; hypotheses pre-registered BEFORE future price movement, with time-gated follow-up independent of the open browser."}</p>
      </div>
      <div className="veto-srv-study__health" data-state={currentSource ? "live" : "unknown"}>
        {currentSource ? <ShieldCheck size={17}/> : <ShieldAlert size={17}/>}
        <span>{currentSource
          ? (ru ? "ПОСЛЕДНИЕ ДАННЫЕ СВЕЖИЕ" : "RECENT DB RECEIPT")
          : broken ? (ru ? "ОШИБКА ЧТЕНИЯ ЖУРНАЛА" : "LEDGER READ ERROR")
            : !loaded ? (ru ? "ПРОВЕРЯЕМ ЖУРНАЛ" : "CHECKING LEDGER")
              : (ru ? "СВЕЖИХ ДАННЫХ НЕ ПОДТВЕРЖДЕНО" : "NO FRESH DB RECEIPT")}</span>
      </div>
    </header>
    <div className="veto-srv-study__summary">
      <div><small><Database size={13}/> {ru ? "АКТИВОВ В ПОСЛЕДНИЕ 3 МИН" : "RECENT ASSETS / 3 MIN"}</small><strong>{broken ? "—" : observationsInWindow}</strong></div>
      <div><small><FlaskConical size={13}/> {ru ? "ЗАРЕГИСТРИРОВАНО" : "REGISTERED"}</small><strong>{cases.transport === "LIVE" ? cases.rows.length : cases.transport === "EMPTY" ? 0 : "—"}</strong></div>
      <div><small><Activity size={13}/> {ru ? "ПОДТВЕРЖДЕНО / ОПРОВЕРГНУТО" : "SUPPORTED / NOT"}</small>
        <strong>{outcomes.transport === "DEGRADED" ? "—" : resultCounts.supported + " / " + resultCounts.unsupported}</strong></div>
      <div><small><Clock3 size={13}/> {ru ? "ПРОПУЩЕННЫЕ НАБЛЮДЕНИЯ" : "MISSING FOLLOW-UPS"}</small>
        <strong>{outcomes.transport === "DEGRADED" ? "—" : resultCounts.missing}</strong></div>
    </div>
    <div className="veto-srv-study__receipt">
      <span><Clock3 size={14}/> {ru ? "ПОСЛЕДНИЙ ПОЛУЧЕННЫЙ ОТВЕТ БИРЖИ" : "LATEST EXCHANGE RESPONSE RECEIVED"}</span>
      <b>{latestAt > 0 ? fmtTime(new Date(latestAt).toISOString(), ru) : "—"}</b>
      <small>{ru ? "Время получения в базе данных, НЕ подписанный биржей timestamp." :
        "Database HTTP receipt time, NOT an exchange-signed timestamp."}</small>
    </div>
    <div className="veto-srv-study__cases">
      <div className="veto-srv-study__cases-heading">
        <strong>{ru ? "ПОСЛЕДНИЕ ЗАРЕГИСТРИРОВАННЫЕ ГИПОТЕЗЫ" : "LATEST REGISTERED HYPOTHESES"}</strong>
        <span>veto-discovery-server-forward-v1</span>
      </div>
      {cases.rows.slice(0,6).length ? cases.rows.slice(0,6).map(item => {
        const outcome = byCaseId[item.id];
        return <article className="veto-srv-study__case" key={item.id} data-status={outcome?.status ?? "PENDING"}>
          <div><strong>{item.symbol} · {item.pattern.replaceAll("_"," ")}</strong>
            <small>{ru ? "Зарегистрировано" : "Registered"} {fmtTime(item.registered_at,ru)}</small></div>
          <div><b>{statusText(outcome?.status ?? "PENDING",ru)}</b>
            <small>{item.direction} · {ru ? "СРОК" : "TARGET"} {fmtTime(item.target_at,ru)}</small></div>
        </article>;
      }) : <div className="veto-srv-study__empty">
        <FlaskConical size={24}/>
        <strong>{ru ? "Пока нет новых исследовательских гипотез" : "No server hypotheses registered yet"}</strong>
        <p>{ru ? "Это нормально: мы не создаём сигналы искусственно. Появление случаев зависит от реальных аномалий и качества данных." :
          "The system will not manufacture signals. Cases appear only when source-backed anomalies pass fixed eligibility thresholds."}</p>
      </div>}
    </div>
    <details className="veto-srv-study__advanced">
      <summary>
        <span>{ru ? "Методология, сравнение и архив доказательств" : "Research evidence, comparisons & audit archive"}</span>
        <small>{ru ? "Проверка источников · контрольные группы · качество моделей · издержки" : "Source integrity · peer controls · model quality · cost stress"}</small>
      </summary>
      <div className="veto-srv-study__advanced-content">
        <DiscoveryIntegrityConsole now={now} />
        <DiscoveryModelQuality />
        <DiscoveryPeerScorecards cases={cases.rows} outcomes={outcomes.rows}/>
        <DiscoveryFrictionPanel cases={cases.rows} outcomes={outcomes.rows} />
        <DiscoveryArchivePanel />
      </div>
    </details>
    <footer className="veto-srv-study__note"><ShieldAlert size={16}/>
      <span>{ru
        ? "Серверная фиксация по времени БД сильнее локальной записи браузера, но это ещё не независимая биржевая аттестация. Не означает прибыльную стратегию или разрешение открыть сделку. Исходы измеряют движения цены ДО комиссий, без реального исполнения. Статистика по выборке может быть недостаточной."
        : "DB-time registration is stronger than browser-local storage, but is NOT independent exchange attestation. No profitable strategy or trading permission is implied. Outcomes are pre-cost price observations without execution. Sample size may be insufficient."}</span>
    </footer>
  </section>;
}
