import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Clock3, Database, ShieldAlert, ShieldCheck } from "lucide-react";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { VetoPipelineReliability } from "@/components/system/veto-pipeline-reliability";
import { VetoPipelineIncidentTimeline } from "@/components/system/veto-pipeline-incident-timeline";
import { PublicNav } from "@/components/public/public-nav";
import { useMarketState } from "@/data/intelligence/use-market-state";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { useI18n } from "@/lib/i18n";
import "./system-status.css";

export const Route = createFileRoute("/system-status")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "VETO System Status — Public Market Data Transparency" },
      { name: "description", content: "Public read-only verification of VETO worker heartbeat, live Market State evidence, and source age. No fabricated signals." },
    ],
  }),
  component: SystemStatusPage,
});

function formatTimestamp(value: string | number | undefined, ru: boolean) {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return "—";
  return new Date(parsed).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  }) + " UTC";
}

function formatAge(value: string | undefined, now: number, ru: boolean) {
  if (!value || now <= 0) return "—";
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || parsed > now + 5_000) return ru ? "Время не подтверждено" : "Time not verified";
  const seconds = Math.max(0, Math.floor((now - parsed) / 1000));
  if (seconds < 60) return ru ? `${seconds} сек назад` : `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return ru ? `${minutes} мин назад` : `${minutes}m ago`;
  return ru ? `${Math.floor(minutes / 60)} ч назад` : `${Math.floor(minutes / 60)}h ago`;
}

/** Source provenance is guest-readable; never turns read-model evidence into trade authorization. */
function SystemStatusPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const market = useMarketState();
  const runtime = useRuntimeHealth();
  const now = useEvidenceClock();
  const verified = PRODUCTION_DECISION_SYMBOLS.filter(symbol => market.trustedBySymbol[symbol] === true).length;
  const heartbeatTime = runtime.current?.heartbeat_at;
  const heartbeatLabel = runtime.transport === "CONNECTING" ? (ru ? "Проверка" : "Checking")
    : runtime.effective === "LIVE" ? (ru ? "Подтверждён" : "Verified")
    : (ru ? "Не подтверждён" : "Not verified");
  const marketLabel = market.transport === "CONNECTING" ? (ru ? "Проверка" : "Checking")
    : `${verified} / ${PRODUCTION_DECISION_SYMBOLS.length}`;
  return (
    <div className="veto-system-public">
      {import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] !== "true" && <PublicNav />}
      <main className="veto-system-public__main">
        <Link to={import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? "/veto-charts" : "/markets"} className="veto-system-public__back">
          <ArrowLeft size={15} aria-hidden="true" />{ru ? "К рынкам" : "Back to markets"}
        </Link>
        <header className="veto-system-public__header">
          <div className="veto-system-public__eyebrow"><Database size={15} aria-hidden="true" /> VETO / SOURCE INTEGRITY</div>
          <h1>{ru ? "Доверие начинается с источников." : "Trust begins with the source."}</h1>
          <p>{ru
            ? "Публичная диагностика: проверенный heartbeat движка, актуальность рыночных состояний и причина отсутствия данных. Страница показывает состояние чтения прямо сейчас, не подменяя пропуски."
            : "Public diagnostics: verified engine heartbeat, per-asset Market State freshness and missing-data reasons. This screen observes real read models without inventing values."}</p>
        </header>
        <div className="veto-system-public__top-cards">
          <section className="veto-system-public__summary" data-trust={runtime.effective === "LIVE" ? "yes" : "no"}>
            <div className="veto-system-public__summary-label"><Clock3 size={17} aria-hidden="true" />{ru ? "Фоновый движок" : "Engine heartbeat"}</div>
            <strong>{heartbeatLabel}</strong>
            <p>{ru ? "Последний heartbeat" : "Latest heartbeat"}: {formatTimestamp(heartbeatTime,ru)}</p>
            <small>{formatAge(heartbeatTime, now, ru)} · {runtime.reasonCode}</small>
          </section>
          <section className="veto-system-public__summary" data-trust={verified > 0 ? "yes" : "no"}>
            <div className="veto-system-public__summary-label"><Database size={17} aria-hidden="true" />{ru ? "Проверенные состояния рынка" : "Verified Market States"}</div>
            <strong>{marketLabel}</strong>
            <p>{ru ? "Последняя запись" : "Latest record"}: {formatTimestamp(market.updatedAt ?? undefined,ru)}</p>
            <small>{ru ? "Источник" : "Read model"}: {market.reasonCode} · {market.transport}</small>
          </section>
        </div>
        <VetoPipelineReliability />
        <VetoPipelineIncidentTimeline />
        <section className="veto-system-public__matrix" aria-label={ru ? "Состояние по активам" : "Market states by asset"}>
          <div className="veto-system-public__section-head">
            <div>
              <h2>{ru ? "Наблюдения по активам" : "Asset observations"}</h2>
              <p>{ru ? "Актуальность каждого актива проверяется независимо. Старые показатели не называются текущими." : "Every asset is independently checked for freshness. Historical states are not promoted to current."}</p>
            </div>
            <span className="veto-system-public__matrix-total">{PRODUCTION_DECISION_SYMBOLS.length} {ru ? "активов" : "assets"}</span>
          </div>
          <div className="veto-system-public__grid">
            {PRODUCTION_DECISION_SYMBOLS.map(symbol => {
              const trusted = market.trustedBySymbol[symbol] === true;
              const row = market.rawRows.find(item => item.symbol.toUpperCase() === symbol);
              const pending = market.transport === "CONNECTING";
              const Icon = trusted ? CheckCircle2 : ShieldAlert;
              return (
                <article className="veto-system-public__asset" data-trust={trusted ? "yes" : "no"} key={symbol}>
                  <div className="veto-system-public__asset-top">
                    <strong>{symbol}</strong>
                    <Icon size={16} aria-hidden="true" />
                  </div>
                  <div className="veto-system-public__asset-state">
                    {pending ? (ru ? "Подключаем" : "Connecting")
                      : trusted ? row?.market_state ?? "—"
                      : ru ? "Нет текущего подтверждения" : "Not currently verified"}
                  </div>
                  <span>{trusted ? (ru ? "Данные актуальны" : "Current evidence") : pending ? (ru ? "Проверяем источник" : "Checking source") : (ru ? "Только историческая запись" : "Historical record only")}</span>
                  <small>{ru ? "Запись" : "Recorded"}: {formatTimestamp(row?.event_ts,ru)}</small>
                  {trusted && row && Number.isFinite(row.data_quality_score) ? <small>{ru ? "Качество" : "Data quality"}: {row.data_quality_score.toFixed(0)}%</small> : null}
                </article>
              );
            })}
          </div>
        </section>
        <aside className="veto-system-public__note">
          <ShieldCheck size={19} aria-hidden="true" />
          <p>{ru
            ? "Здоровый heartbeat подтверждает работу фонового процесса, но не гарантирует актуальность всех активов. Market State — не сигнал BUY/SELL и не разрешение открывать позицию. PRO-подписка и доступ к торговле проверяются отдельно."
            : "A healthy heartbeat only verifies the worker, not every asset. Market State is not BUY/SELL advice or an order permission. PRO entitlement and execution controls are independent."}</p>
          <Link to="/markets">{ru ? "Открыть рынки" : "Open markets"}<ArrowUpRight size={14} aria-hidden="true" /></Link>
        </aside>
        <div className="veto-system-public__history"><MarketSourceStatus compact /></div>
      </main>
    </div>
  );
}
