import { DecisionContext } from "@/components/command/decision-context";
import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { ArrowUpRight, RadioTower } from "lucide-react";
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
  const timeline = useDecisionPulse(radar.snapshots);
  return (
    <div className="public-observatory">
      <PublicNav />
      <main className="veto-observatory public-observatory-main">
        <header className="workspace-intro">
          <div>
            <div className="observatory-label">VETO / NOW</div>
            <h1>
              {ru
                ? "Стоит ли этой сделке получать капитал прямо сейчас?"
                : "Does this trade deserve capital right now?"}
            </h1>
            <p>
              {ru
                ? "Сначала решение. Затем простая причина. Технические доказательства доступны глубже — только если они нужны."
                : "Decision first. Then the reason in plain language. Technical evidence stays one level deeper when you need it."}
            </p>
          </div>
          <Link to="/markets">
            {ru ? "Все рынки" : "All markets"}
            <ArrowUpRight />
          </Link>
        </header>
        <UnifiedAssetScope compact/>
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
              <AssetMark symbol={item.symbol} size={26} />
              <span>
                <strong>{item.symbol}</strong>
                <small>
                  {item.isLive
                    ? decisionActionLabel(item.state, ru)
                    : evidencePhaseLabel(item.evidencePhase, ru)}
                </small>
              </span>
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
        <MarketSourceStatus compact/>
        <TechnicalTerms compact/>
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
        <section
          className="public-market-facts"
          aria-label={ru ? "Что важно сейчас" : "What matters now"}
        >
          <div className="public-market-fact">
            <div className="observatory-label">{ru ? "РЫНОЧНОЕ РЕШЕНИЕ" : "MARKET DECISION"}</div>
            <div className="mt-2 text-lg font-semibold tracking-[-.03em]">
              {decisionActionLabel(snapshot.state, ru)}
            </div>
          </div>
          <div className="public-market-fact">
            <div className="observatory-label">{ru ? "СВЕЖЕСТЬ" : "FRESHNESS"}</div>
            <div className="mt-2 text-lg font-semibold tracking-[-.03em]">
              {snapshot.isLive
                ? ru
                  ? "СВЕЖИЕ ДАННЫЕ"
                  : "LIVE DATA"
                : evidencePhaseLabel(snapshot.evidencePhase, ru)}
            </div>
          </div>
          <div className="public-market-fact">
            <div className="observatory-label">{ru ? "СЛЕДУЮЩИЙ УРОВЕНЬ" : "NEXT GATE"}</div>
            <div className="mt-2 text-lg font-semibold tracking-[-.03em]">
              {ru ? "ПЕРСОНАЛЬНЫЙ RISK-CHECK" : "PERSONAL RISK CHECK"}
            </div>
          </div>
        </section>
        <div className="decision-workspace-grid">
          <DecisionHero snapshot={snapshot} />
          <DecisionProofPanel snapshot={snapshot} />
        </div>
        <details className="deep-evidence-disclosure public-live-details">
          <summary>
            <span>{ru ? "Показать технические доказательства" : "Show technical evidence"}</span>
            <small>
              {ru ? "Модели, факторы, история и контекст" : "Models, factors, history and context"}
            </small>
          </summary>
          <div className="deep-evidence-stack">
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
