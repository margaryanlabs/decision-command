import "@/components/public/public-live-v2.css";
import { DecisionContext } from "@/components/command/decision-context";
import { CommandMarketTrace } from "@/components/command/command-market-trace";
import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { ArrowUpRight, RadioTower, Activity, ShieldCheck } from "lucide-react";
import { useActiveAsset } from "@/lib/active-asset-context";
import { UnifiedAssetScope } from "@/components/system/unified-asset-scope";
import { AssetMark } from "@/components/shared/asset-identity";
import { PublicNav } from "@/components/public/public-nav";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { TechnicalTerms } from "@/components/system/technical-terms";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionProofPanel,
  DecisionPulse,
  decisionActionLabel,
  evidencePhaseLabel,
  priceLabel,
} from "@/components/command/decision-experience";
import { useDecisionPulse, useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "VETO NOW — Live Decision Intelligence" },
      {
        name: "description",
        content:
          "Observe live VETO decisions, evidence and reconsideration conditions across the production crypto universe.",
      },
    ],
  }),
  component: LivePageRoute,
});

function LivePageRoute() {
  const proof = useMatch({ from: "/live/$proofSlug", shouldThrow: false });
  return proof ? <Outlet /> : <VetoLivePage />;
}

function VetoLivePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol, setSymbol } = useActiveAsset();
  const radar = useDecisionRadar();
  const snapshot = radar.bySymbol[symbol] ?? radar.snapshots[0]!;
  const timeline = useDecisionPulse([snapshot]);
  return (
    <div className="public-observatory">
      <PublicNav />
      <main className="veto-observatory public-observatory-main">
        <header className="workspace-intro veto-now-intro">
          <div>
            <div className="observatory-label"><Activity size={14} aria-hidden="true" /> VETO / LIVE COMMAND CENTER</div>
            <h1>
              {ru
                ? "Рынок. Решение. Доказательства."
                : "Markets. Decisions. Evidence."}
            </h1>
            <p>
              {ru
                ? "Живой рынок, фактические графики и решение VETO — на одном экране. Цена и торговый допуск проверяются отдельно."
                : "Live markets, observed charts and the VETO verdict — in one view. Market quotes and trading authorization remain separate."}
            </p>
          </div>
          <Link to="/markets">
            {ru ? "Все рынки" : "All markets"}
            <ArrowUpRight />
          </Link>
        </header>
        <div className="veto-now-topline">
          <span className="veto-now-topline__connection" data-live={snapshot.isLive}>
            {snapshot.isLive ? <ShieldCheck size={15} aria-hidden="true"/> : <RadioTower size={15} aria-hidden="true"/>}
            {snapshot.isLive ? (ru ? "РЕШЕНИЕ ПОДТВЕРЖДЕНО" : "DECISION VERIFIED") : (ru ? "ОЖИДАЕМ ДОКАЗАТЕЛЬСТВА" : "EVIDENCE PENDING")}
          </span>
          <span className="veto-now-topline__source">{ru ? "ЦЕНЫ" : "QUOTES"} / HYPERLIQUID <i/> {ru ? "ИСТОРИЯ" : "HISTORY"} / CLOSED CANDLES</span>
          <Link to="/data">{ru ? "Проверить источники" : "Inspect sources"} <ArrowUpRight size={15} aria-hidden="true"/></Link>
        </div>
        <div
          className="public-live-universe"
          role="tablist"
          aria-label={ru ? "Live активы VETO" : "VETO live assets"}
        >
          {radar.snapshots.map((item) => (
            <button
              key={item.symbol}
              type="button"
              role="tab"
              aria-selected={symbol === item.symbol}
              data-active={symbol === item.symbol}
              data-live={item.isLive}
              onClick={() => setSymbol(item.symbol)}
            >
              <AssetMark symbol={item.symbol} size={32} />
              <span className="veto-now-asset-body">
                <strong>{item.symbol}</strong>
                <small data-decision={item.isLive ? item.state : "UNAVAILABLE"}>
                  {item.isLive ? decisionActionLabel(item.state, ru) : evidencePhaseLabel(item.evidencePhase, ru)}
                </small>
              </span>
              <span className="veto-now-asset-market">
                <b>{item.price !== null && (item.priceState === "LIVE" || item.priceState === "STALE") ? priceLabel(item.price, ru) : "—"}</b>
                <small data-direction={item.change24h === null ? "unknown" : item.change24h >= 0 ? "up" : "down"}>
                  {item.change24h !== null && Number.isFinite(item.change24h) && (item.priceState === "LIVE" || item.priceState === "STALE") ? (item.change24h > 0 ? "+" : "") + item.change24h.toFixed(2) + "%" : "24h —"}
                </small>
              </span>
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
        <div
          className={
            "live-signal-banner " +
            (snapshot.isLive
              ? "is-live"
              : snapshot.hydrating && snapshot.updatedAt
                ? "is-restoring"
                : snapshot.evidencePhase === "STALE"
                  ? "is-restoring"
                  : "is-connecting")
          }
        >
          <div>
            <RadioTower />
            <span>
              {snapshot.isLive
                ? ru
                  ? "LIVE · решение проверено свежими данными"
                  : "LIVE · decision checked against fresh evidence"
                : snapshot.hydrating && snapshot.updatedAt
                  ? ru
                    ? "Показываем последнее подтверждённое решение и обновляем источники"
                    : "Showing the last verified decision while fresh sources reconnect"
                  : snapshot.evidencePhase === "STALE"
                    ? ru
                      ? "Последняя публикация устарела · VETO ждёт новое подтверждённое наблюдение"
                      : "The latest publication expired · VETO is awaiting a new verified observation"
                    : snapshot.evidencePhase === "DEGRADED"
                      ? ru
                        ? "Канал доказательств временно недоступен · новое решение не публикуется"
                        : "Evidence transport is degraded · no new decision is published"
                      : snapshot.evidencePhase === "UNAVAILABLE"
                        ? ru
                          ? "Подтверждённое решение ещё не опубликовано"
                          : "No verified decision has been published yet"
                        : ru
                          ? "Подключаем проверенные источники"
                          : "Connecting verified sources"}
            </span>
          </div>
          <small>
            {snapshot.updatedAt
              ? new Date(snapshot.updatedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
                  hour12: false,
                  timeZone: "UTC",
                }) + " UTC"
              : ru
                ? "первое наблюдение"
                : "first observation"}
          </small>
        </div>
        <section className="veto-now-stage" aria-label={ru ? "Решение VETO и реальная история цены" : "VETO verdict and observed price chart"}>
          <div className="veto-now-stage__decision">
            <DecisionHero snapshot={snapshot} />
          </div>
          <div className="veto-now-stage__chart">
            <CommandMarketTrace symbol={snapshot.symbol} />
          </div>
        </section>
        <section className="veto-now-overview" aria-label={ru ? "Рынок и подтверждение решения" : "Market and decision validation"}>
          <div className="veto-now-overview__intro">
            <div><span className="observatory-label">{ru ? "01 / НАБЛЮДЕНИЕ" : "01 / OBSERVATION"}</span><h2>{ru ? "Что действительно известно сейчас" : "What is actually known now"}</h2></div>
            <Link to="/data">{ru ? "Источники данных" : "Data sources"}<ArrowUpRight aria-hidden="true" className="size-4" /></Link>
          </div>
          <div className="veto-now-overview__grid">
            <article className="veto-now-overview__metric">
              <span>{ru ? "РЫНОЧНАЯ ЦЕНА" : "MARKET PRICE"}</span>
              <strong>{snapshot.price !== null && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE") ? priceLabel(snapshot.price, ru) : "—"}</strong>
              <small data-state={snapshot.priceState}>{snapshot.priceState === "LIVE" ? (ru ? "Котировка актуальна" : "Current market quote") : snapshot.priceState === "STALE" ? (ru ? "Последняя известная · устарела" : "Last observed · stale") : (ru ? "Источник пока недоступен" : "Market source unavailable")}</small>
            </article>
            <article className="veto-now-overview__metric">
              <span>{ru ? "ИЗМЕНЕНИЕ ЗА 24 ЧАСА" : "24-HOUR CHANGE"}</span>
              <strong className={snapshot.change24h !== null && snapshot.change24h >= 0 ? "is-positive" : "is-neutral"}>
                {snapshot.change24h !== null && Number.isFinite(snapshot.change24h) && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE")
                  ? (snapshot.change24h > 0 ? "+" : "") + snapshot.change24h.toFixed(2) + "%"
                  : "—"}
              </strong>
              <small>{snapshot.priceUpdatedAt && snapshot.price !== null ? (ru ? "Наблюдение: " : "Observed: ") + new Date(snapshot.priceUpdatedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : (ru ? "Нет подтверждённого времени" : "No source timestamp")}</small>
            </article>
            <article className="veto-now-overview__metric veto-now-overview__metric--decision">
              <span>{ru ? "СТАТУС РЕШЕНИЯ" : "DECISION STATUS"}</span>
              <strong>{snapshot.isLive ? decisionActionLabel(snapshot.state, ru) : (ru ? "НЕТ LIVE" : "NOT LIVE")}</strong>
              <small>{snapshot.isLive ? (ru ? "Подтверждённое наблюдение" : "Evidence verified") : evidencePhaseLabel(snapshot.evidencePhase, ru)}</small>
            </article>
          </div>
          <div className="veto-now-overview__boundary"><RadioTower aria-hidden="true" className="size-4" /><span>{ru
            ? "Котировки и торговые решения имеют независимую проверку свежести. Даже актуальная цена не даёт разрешения использовать капитал."
            : "Market quotes and trade decisions have independent freshness checks. A current price never authorizes capital."}</span></div>
        </section>
        <div className="veto-now-proof-section">
          <div className="veto-now-proof-heading">
            <div>
              <span className="observatory-label">{ru ? "02 / ПОЧЕМУ" : "02 / WHY"}</span>
              <h2>{ru ? "Что стоит за решением" : "Behind the verdict"}</h2>
            </div>
            <Link to="/proof">{ru ? "Все доказательства" : "Full evidence"} <ArrowUpRight size={16} aria-hidden="true"/></Link>
          </div>
          <DecisionProofPanel snapshot={snapshot} />
        </div>
        <details className="deep-evidence-disclosure public-live-details">
          <summary>
            <span>{ru ? "Показать технические доказательства" : "Show technical evidence"}</span>
            <small>
              {ru ? "Надёжность источников, модели, факторы, история и контекст" : "Source health, models, factors, history and context"}
            </small>
          </summary>
          <div className="deep-evidence-stack">
            <UnifiedAssetScope compact/>
            <MarketSourceStatus compact/>
            <TechnicalTerms compact/>
            <DecisionEvidence snapshot={snapshot} />
            <DecisionPulse events={timeline} live={snapshot.isLive} />
            <DecisionContext symbol={snapshot.symbol} />
          </div>
        </details>
        <footer className="public-observatory-footer">
          <p>
            {ru
              ? "VETO NOW оценивает рынок. В My VETO к этому добавляются портфель, размер позиции, risk policy, execution authority, Decision Memory и outcome learning — отдельными fail-closed слоями."
              : "VETO NOW evaluates the market. My VETO then adds portfolio context, position size, risk policy, execution authority, Decision Memory and outcome learning as separate fail-closed layers."}
          </p>
          <Link to="/auth">
            {ru ? "Открыть My VETO" : "Open My VETO"}
            <ArrowUpRight />
          </Link>
        </footer>
      </main>
    </div>
  );
}
