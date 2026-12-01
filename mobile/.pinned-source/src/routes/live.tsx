import "@/components/public/public-live-v2.css";
import "@/components/public/veto-now-editorial.css";
import { DecisionContext } from "@/components/command/decision-context";
import { CommandMarketTrace } from "@/components/command/command-market-trace";
import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { ArrowUpRight, RadioTower, Activity, ShieldCheck, FlaskConical, ChevronDown, Radar, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useActiveAsset } from "@/lib/active-asset-context";
import { UnifiedAssetScope } from "@/components/system/unified-asset-scope";
import { AssetMark } from "@/components/shared/asset-identity";
import { PublicNav } from "@/components/public/public-nav";
import { LiveOpportunityBoard } from "@/components/public/live-opportunity-board";
import { LiveEntryForensics } from "@/components/public/live-entry-forensics";
import { LivePerformancePanel } from "@/components/public/live-performance-panel";
import { LiveDiscoveryPanel } from "@/components/public/live-discovery-panel";
import { DISCOVERY_MARKET_SYMBOLS } from "@/domain/market-discovery";
import { isProductionDecisionSymbol } from "@/domain/instrument-identity";
import { classifyOpportunity } from "@/domain/live-opportunity-radar";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { TechnicalTerms } from "@/components/system/technical-terms";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionProofPanel,
  DecisionPulse,
  decisionReason,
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

function marketUsd(value: number | undefined, ru: boolean) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "—";
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2,
  }).format(value);
}

function VetoLivePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [researchOpen, setResearchOpen] = useState(false);
  const { symbol, setSymbol } = useActiveAsset();
  // One exchange connection covers both validated admission assets and read-only watch assets.
  const radar = useDecisionRadar(DISCOVERY_MARKET_SYMBOLS);
  const productionSnapshots = radar.snapshots.filter(row => isProductionDecisionSymbol(row.symbol));
  const snapshot = (isProductionDecisionSymbol(symbol) ? radar.bySymbol[symbol] : null) ?? productionSnapshots[0]!;
  const context = radar.markets.bySymbol[snapshot.symbol];
  const contextPresent = Boolean(context && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE"));
  const contextLive = contextPresent && radar.markets.trustedBySymbol[snapshot.symbol] === true;
  const contextCaption = contextLive
    ? (ru ? "HYPERLIQUID · АКТУАЛЬНО" : "HYPERLIQUID · CURRENT")
    : contextPresent ? (ru ? "ПОСЛЕДНЕЕ НАБЛЮДЕНИЕ · УСТАРЕЛО" : "LAST OBSERVED · STALE")
      : (ru ? "НЕТ ПОДТВЕРЖДЁННОГО ИСТОЧНИКА" : "SOURCE UNAVAILABLE");

  const timeline = useDecisionPulse([snapshot]);
  const selectedDecisionCurrent = classifyOpportunity(snapshot, radar.now) !== "OFFLINE";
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
        <nav className="veto-now-jumpnav" aria-label={ru ? "Разделы VETO NOW" : "VETO NOW sections"}>
          <a href="#veto-live-decision-stage"><Activity size={15} aria-hidden="true" />{ru ? "Решение сейчас" : "Current verdict"}</a>
          <a href="#veto-live-radar"><Radar size={15} aria-hidden="true" />{ru ? "Рынки" : "Markets"}</a>
          <a href="#veto-live-why" onClick={() => setDetailsOpen(true)}><ShieldAlert size={15} aria-hidden="true" />{ru ? "Почему WAIT" : "Why WAIT"}</a>
          <a href="#veto-live-research" onClick={() => setResearchOpen(true)}><FlaskConical size={15} aria-hidden="true" />Research Lab</a>
        </nav>
        <div className="veto-now-topline">
          <span className="veto-now-topline__connection" data-live={selectedDecisionCurrent}>
            {selectedDecisionCurrent ? <ShieldCheck size={15} aria-hidden="true"/> : <RadioTower size={15} aria-hidden="true"/>}
            {selectedDecisionCurrent ? decisionActionLabel(snapshot.state, ru) : evidencePhaseLabel(snapshot.evidencePhase, ru)}
            <span aria-hidden="true">·</span>
            {selectedDecisionCurrent ? (ru ? "РЕШЕНИЕ ПОДТВЕРЖДЕНО" : "VERIFIED") : (ru ? "НЕТ ПОДТВЕРЖДЕНИЯ" : "NOT VERIFIED")}
          </span>
          <span className="veto-now-topline__source">{ru ? "ЦЕНЫ" : "QUOTES"} / HYPERLIQUID <i/> {ru ? "ИСТОРИЯ" : "HISTORY"} / CLOSED CANDLES</span>
          <Link to="/data">{ru ? "Проверить источники" : "Inspect sources"} <ArrowUpRight size={15} aria-hidden="true"/></Link>
        </div>
        <div
          className="public-live-universe"
          role="tablist"
          aria-label={ru ? "Live активы VETO" : "VETO live assets"}
        >
          {productionSnapshots.map((item) => (
            <button
              key={item.symbol}
              type="button"
              role="tab"
              aria-selected={symbol === item.symbol}
              data-active={symbol === item.symbol}
              data-live={classifyOpportunity(item, radar.now) !== "OFFLINE"}
              onClick={() => setSymbol(item.symbol)}
            >
              <AssetMark symbol={item.symbol} size={32} />
              <span className="veto-now-asset-body">
                <strong>{item.symbol}</strong>
                <small data-decision={classifyOpportunity(item, radar.now) !== "OFFLINE" ? item.state : "UNAVAILABLE"}>
                  {classifyOpportunity(item, radar.now) !== "OFFLINE" ? decisionActionLabel(item.state, ru) : evidencePhaseLabel(item.evidencePhase, ru)}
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
            (selectedDecisionCurrent
              ? "is-live"
              : snapshot.hydrating && snapshot.updatedAt
                ? "is-restoring"
                : (snapshot.evidencePhase === "STALE" || snapshot.evidencePhase === "LIVE")
                  ? "is-restoring"
                  : "is-connecting")
          }
        >
          <div>
            <RadioTower />
            <span>
              {selectedDecisionCurrent
                ? ru
                  ? "LIVE · решение проверено свежими данными"
                  : "LIVE · decision checked against fresh evidence"
                : snapshot.hydrating && snapshot.updatedAt
                  ? ru
                    ? "Показываем последнее подтверждённое решение и обновляем источники"
                    : "Showing the last verified decision while fresh sources reconnect"
                  : snapshot.evidencePhase === "STALE" || snapshot.evidencePhase === "LIVE"
                    ? ru
                      ? "Последняя публикация недействительна или устарела · VETO ждёт новое подтверждённое наблюдение"
                      : "Latest publication is expired or invalid · awaiting new verified evidence"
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
        <section id="veto-live-decision-stage" className="veto-now-stage" aria-label={ru ? "Решение VETO и реальная история цены" : "VETO verdict and observed price chart"}>
          <div className="veto-now-stage__decision">
            <DecisionHero snapshot={snapshot} />
          </div>
          <div className="veto-now-stage__chart">
            <CommandMarketTrace symbol={snapshot.symbol} />
          </div>
        </section>
        <section className="veto-now-reason" aria-label={ru ? "Краткое объяснение решения" : "Current decision explanation"}>
          <div>
            <span className="veto-now-reason__eyebrow">{ru ? "ПРИЧИНА ТЕКУЩЕГО РЕШЕНИЯ" : "WHY THE CURRENT VERDICT"}</span>
            <strong>{selectedDecisionCurrent
              ? decisionReason(snapshot.reasonCodes[0] ?? snapshot.summaryCode, ru)
              : ru ? "Свежего торгового допуска сейчас нет" : "No current trading admission is verified"}</strong>
            <small>{ru
              ? "Из опубликованного решения. Исследовательские гипотезы не означают ENTRY."
              : "From the published decision. Research hypotheses do not imply ENTRY."}</small>
          </div>
          <a href="#veto-live-why" onClick={() => setDetailsOpen(true)}>
            {ru ? "Все причины и ограничения" : "Inspect all blockers"} <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </section>
        <section id="veto-live-radar" className="veto-now-radar">
          <LiveOpportunityBoard
            snapshots={productionSnapshots}
            now={radar.now}
            activeSymbol={snapshot.symbol}
            onSelect={setSymbol}
          />
        </section>
        <section id="veto-live-why" className="veto-now-fold" aria-label={ru ? "Почему ENTRY недоступен" : "Why ENTRY is unavailable"}>
          <div className="veto-now-fold__heading">
            <div>
              <span className="veto-now-fold__index">02 / ENTRY FORENSICS</span>
              <h2>{ru ? "Почему VETO пока не входит" : "Why the engine is holding"}</h2>
              <p>{ru ? "Точные причины по активам, качество данных и рисковые ограничения — без искусственного смягчения порогов." : "Per-asset admission blocks, evidence integrity and risk gates, without weakening the policy."}</p>
            </div>
            <button type="button" onClick={() => setDetailsOpen(value => !value)} aria-expanded={detailsOpen} aria-controls="veto-live-entry-panel">
              {detailsOpen ? (ru ? "Скрыть детали" : "Collapse diagnostics") : (ru ? "Показать диагностику" : "Open diagnostics")}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
          {detailsOpen && <div id="veto-live-entry-panel" className="veto-now-fold__content"><LiveEntryForensics now={radar.now} /></div>}
        </section>
        <section className="veto-now-overview" aria-label={ru ? "Наблюдаемая ликвидность и деривативы" : "Observed liquidity and derivatives"}>
          <div className="veto-now-overview__intro">
            <div>
              <span className="observatory-label">{ru ? "01 / РЫНОЧНЫЕ ДАННЫЕ" : "01 / MARKET FACTS"}</span>
              <h2>{ru ? "За ценой — реальный рынок" : "Beyond the price"}</h2>
            </div>
            <Link to="/data">{ru ? "Источники данных" : "Data sources"}<ArrowUpRight aria-hidden="true" className="size-4" /></Link>
          </div>
          <div className="veto-now-overview__grid">
            <article className="veto-now-overview__metric">
              <span>{ru ? "ОБЪЁМ ТОРГОВ · 24 ЧАСА" : "24H TRADED VOLUME"}</span>
              <strong>{contextPresent ? marketUsd(context?.volume24h, ru) : "—"}</strong>
              <small data-state={contextLive ? "LIVE" : contextPresent ? "STALE" : "UNAVAILABLE"}>{contextCaption}</small>
            </article>
            <article className="veto-now-overview__metric">
              <span>{ru ? "ОТКРЫТЫЙ ИНТЕРЕС · USD" : "OPEN INTEREST · USD"}</span>
              <strong>{contextPresent ? marketUsd(context?.openInterest, ru) : "—"}</strong>
              <small data-state={contextLive ? "LIVE" : contextPresent ? "STALE" : "UNAVAILABLE"}>{contextCaption}</small>
            </article>
            <article className="veto-now-overview__metric veto-now-overview__metric--decision">
              <span>{ru ? "ТЕКУЩАЯ СТАВКА FUNDING" : "FUNDING RATE OBSERVED"}</span>
              <strong className={context?.fundingRate !== undefined && context.fundingRate >= 0 ? "is-positive" : ""}>
                {contextPresent && context && Number.isFinite(context.fundingRate)
                  ? (context.fundingRate > 0 ? "+" : "") + (context.fundingRate * 100).toFixed(4) + "%"
                  : "—"}
              </strong>
              <small data-state={contextLive ? "LIVE" : contextPresent ? "STALE" : "UNAVAILABLE"}>{contextCaption}</small>
            </article>
          </div>
          <div className="veto-now-overview__boundary">
            <RadioTower aria-hidden="true" className="size-4"/>
            <span>{ru
              ? "Биржевые наблюдения Hyperliquid, а не прогноз или разрешение на сделку. В VETO торговое решение проходит отдельную проверку безопасности и свежести."
              : "Observed Hyperliquid facts, not forecasts or permission to trade. The VETO verdict uses independent safety and freshness gates."}</span>
          </div>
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
        <LivePerformancePanel symbol={snapshot.symbol} />
        <section id="veto-live-research" className="veto-now-fold veto-now-research" aria-label={ru ? "Научные исследования VETO" : "VETO scientific research"}>
          <div className="veto-now-fold__heading">
            <div>
              <span className="veto-now-fold__index">03 / SCIENTIFIC RESEARCH</span>
              <h2>{ru ? "Исследования — отдельно от торговых решений" : "Research, separate from trading"}</h2>
              <p>{ru
                ? "Поиск аномалий, будущая проверка гипотез и доказательная история. Это самостоятельный исследовательский режим, не сигналы BUY/SELL."
                : "Market anomalies, prospective hypothesis tests and an auditable evidence history. Research is not a BUY/SELL signal."}</p>
            </div>
            <button type="button" onClick={() => setResearchOpen(value => !value)} aria-expanded={researchOpen} aria-controls="veto-live-research-panel">
              {researchOpen ? (ru ? "Закрыть лабораторию" : "Close research lab") : (ru ? "Открыть Research Lab" : "Open research lab")}
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
          {researchOpen && <div id="veto-live-research-panel" className="veto-now-fold__content">
            <LiveDiscoveryPanel
              markets={radar.markets.markets}
              connection={radar.markets.connection}
              now={radar.now}
              snapshots={productionSnapshots}
              onSelect={setSymbol}
            />
          </div>}
        </section>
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
            <DecisionPulse events={timeline} live={selectedDecisionCurrent} />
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
