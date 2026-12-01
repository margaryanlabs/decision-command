import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { PRODUCTION_DECISION_SYMBOLS, type ProductionDecisionSymbol } from "@/domain/instrument-identity";
import { ArrowUpRight, Database, ShieldAlert, ShieldCheck, WifiOff } from "lucide-react";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { useI18n } from "@/lib/i18n";
import "./market-source-status.css";

const ASSETS = PRODUCTION_DECISION_SYMBOLS;
type StateRow = { symbol: string; event_ts: string; market_state: string };
/** State-model event time is NOT the source tick time or a stream liveness guarantee. */
export function classifySource(transport: string, eventAt: unknown, now: number) {
  if (transport === "CONNECTING" || now <= 0) return "CONNECTING" as const;
  if (transport === "DEGRADED" || transport === "MISSING_ENV") return "UNREACHABLE" as const;
  if (transport === "EMPTY" || typeof eventAt !== "string") return "MISSING" as const;
  const t = Date.parse(eventAt);
  if (!Number.isFinite(t) || t > now + 5_000) return "INVALID" as const;
  return now - t <= 180_000 ? "RECENT" as const : "OLDER" as const;
}
function ago(at: string | undefined, now: number, ru: boolean) {
  const t = at ? Date.parse(at) : NaN;
  if (!Number.isFinite(t) || now <= 0) return "—";
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  if (m === 0) return ru ? "менее минуты" : "< 1 min";
  if (m < 60) return ru ? `${m} мин` : `${m}m`;
  const h = Math.floor(m / 60);
  return ru ? `${h} ч ${m % 60} мин` : `${h}h ${m % 60}m`;
}
function Asset({ symbol, now, ru, transport, row }: {
  symbol: ProductionDecisionSymbol; now: number; ru: boolean; transport: string; row: StateRow | undefined;
}) {
  const status = classifySource(transport, row?.event_ts, now);
  const label = status === "CONNECTING" ? (ru ? "Проверяем" : "Checking")
    : status === "RECENT" ? (ru ? "Оценка обновлена" : "State updated")
    : status === "OLDER" ? (ru ? "Оценка устарела" : "State is old")
    : status === "MISSING" ? (ru ? "Нет опубликованной оценки" : "No published state")
    : status === "INVALID" ? (ru ? "Некорректное время" : "Invalid source time")
    : (ru ? "Чтение временно недоступно" : "Read temporarily unavailable");
  return <div className="vss-asset" data-state={status}>
    <div><strong>{symbol}</strong><small>{label}{status === "RECENT" && row?.market_state ? ` · ${row.market_state}` : ""}</small></div>
    <div className="vss-asset__right"><b>{ago(row?.event_ts, now, ru)}</b><i aria-hidden="true" /></div>
  </div>;
}
export function MarketSourceStatus({ compact = false }: { compact?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const { locale } = useI18n();
  const ru = locale === "ru";
  const now = useEvidenceClock();
  const runtime = useRuntimeHealth();
  // One published latest-state read replaces three separate history-table scans.
  // The oldest-state UI never claims this is the last exchange quote.
  const source = usePublicEvidence<StateRow>(
    "/veto_market_state_latest?select=symbol,event_ts,market_state&order=symbol.asc",
    20_000,
  );
  const bySymbol = Object.fromEntries(source.rows.map((row) => [row.symbol?.toUpperCase(), row]));
  const visibleAssets = expanded ? ASSETS : ASSETS.slice(0, 3);
  const published = ASSETS.filter(symbol => classifySource(source.transport, bySymbol[symbol]?.event_ts, now) === "RECENT").length;
  return <section className={"vss" + (compact ? " vss--compact" : "")} aria-label={ru ? "Состояние исследовательского потока данных" : "Market evidence status"}>
    <header className="vss-head"><div className="vss-head__copy">
      <span className="vss-eyebrow"><Database size={16} /> VETO / DATA RELIABILITY</span>
      <h2>{ru ? "Что происходит с данными?" : "Where is the evidence?"}</h2>
      <p>{ru ? "Время последней опубликованной оценки рыночного состояния. Это не время последнего биржевого тика и не доказательство непрерывной работы сборщика." : "Last published market-state evaluation. It is not the last exchange tick or proof of continuous upstream collection."}</p>
    </div>
    <div className="vss-health" data-state={runtime.effective}><span>{runtime.effective === "LIVE" ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
      {ru ? "Контроль фонового процесса" : "Worker heartbeat"}</span><strong>{runtime.effective === "LIVE" ? (ru ? "Сигнал поступает" : "Heartbeat present") : runtime.effective === "OFFLINE" ? (ru ? "Нет свежего сигнала" : "Heartbeat not fresh") : (ru ? "Состояние не подтверждено" : "State not verified")}</strong></div>
    </header>
    <div className="vss-grid">{visibleAssets.map((symbol) => <Asset key={symbol} symbol={symbol} now={now} ru={ru} row={bySymbol[symbol]} transport={source.transport} />)}</div>
    <div className="vss-expansion">
      <span>{ru ? `Свежих опубликованных оценок: ${published} из ${ASSETS.length}` : `Recently published assessments: ${published} of ${ASSETS.length}`}</span>
      <button type="button" className="vss-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? (ru ? "Свернуть список" : "Show less") : (ru ? "Показать все 10 активов" : "Show all 10 assets")}
      </button>
    </div>
    <footer><div><WifiOff size={15} /><span>{ru ? "Неодновременные обновления или отсутствие новых оценок не доказывают остановку биржевого потока. При ошибках базы оценки недоступны, а не заменены вымышленными данными." : "Delayed or missing state evaluations do not prove exchange-feed failure. Database errors are displayed as unavailable rather than synthetic evidence."}</span></div><Link to="/research-health">{ru ? "Проверка источников" : "Inspect evidence health"}<ArrowUpRight size={15} /></Link></footer>
  </section>;
}
