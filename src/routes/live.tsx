import { DecisionContext } from "@/components/command/decision-context";
import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { ArrowUpRight, RadioTower } from "lucide-react";
import { useState } from "react";
import { AssetMark } from "@/components/shared/asset-identity";
import { PublicNav } from "@/components/public/public-nav";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionProofPanel,
  DecisionPulse,
  decisionStateLabel,
  evidencePhaseLabel,
} from "@/components/command/decision-experience";
import { useDecisionPulse, useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "VETO LIVE — Live Decision Intelligence" },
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
  const [symbol, setSymbol] = useState("BTC");
  const radar = useDecisionRadar();
  const snapshot = radar.bySymbol[symbol] ?? radar.snapshots[0]!;
  const timeline = useDecisionPulse(radar.snapshots);
  return (
    <div className="public-observatory">
      <PublicNav />
      <main className="veto-observatory public-observatory-main">
        <header className="workspace-intro">
          <div>
            <div className="observatory-label">VETO / LIVE INTELLIGENCE</div>
            <h1>{ru ? "Решение появляется сразу. Свежие доказательства обновляют его на месте." : "The decision appears immediately. Fresh evidence updates it in place."}</h1>
            <p>
              {ru
                ? "VETO показывает последнее подтверждённое решение мгновенно, затем тихо обновляет его свежими рыночными данными."
                : "VETO restores the last verified decision instantly, then refreshes it with live market evidence without blank states."}
            </p>
          </div>
          <Link to="/markets">
            {ru ? "Все рынки" : "All markets"}
            <ArrowUpRight />
          </Link>
        </header>
        <div className="public-live-universe" role="tablist" aria-label={ru ? "Live активы VETO" : "VETO live assets"}>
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
                <small>{item.isLive ? decisionStateLabel(item.state, ru) : evidencePhaseLabel(item.evidencePhase, ru)}</small>
              </span>
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className={"live-signal-banner " + (snapshot.isLive ? "is-live" : snapshot.hydrating && snapshot.updatedAt ? "is-restoring" : snapshot.evidencePhase === "STALE" ? "is-restoring" : "is-connecting")}>
          <div>
            <RadioTower />
            <span>
              {snapshot.isLive
                ? (ru ? "LIVE · решение подтверждено свежими источниками" : "LIVE · decision verified by fresh sources")
                : snapshot.hydrating && snapshot.updatedAt
                  ? (ru ? "Показываем последнее подтверждённое решение и обновляем источники" : "Showing the last verified decision while fresh sources reconnect")
                  : snapshot.evidencePhase === "STALE"
                    ? (ru ? "Последняя публикация устарела · VETO ждёт новое подтверждённое наблюдение" : "The latest publication expired · VETO is awaiting a new verified observation")
                    : snapshot.evidencePhase === "DEGRADED"
                      ? (ru ? "Канал доказательств временно недоступен · новое решение не публикуется" : "Evidence transport is degraded · no new decision is published")
                      : snapshot.evidencePhase === "UNAVAILABLE"
                        ? (ru ? "Подтверждённое решение ещё не опубликовано" : "No verified decision has been published yet")
                        : (ru ? "Подключаем проверенные источники" : "Connecting verified sources")}
            </span>
          </div>
          <small>
            {snapshot.updatedAt
              ? new Date(snapshot.updatedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", { hour12: false, timeZone: "UTC" }) + " UTC"
              : (ru ? "первое наблюдение" : "first observation")}
          </small>
        </div>
        <div className="decision-workspace-grid">
          <DecisionHero snapshot={snapshot} />
          <DecisionProofPanel snapshot={snapshot} />
        </div>
        <details className="deep-evidence-disclosure public-live-details">
          <summary>
            <span>{ru ? "Полный разбор решения" : "Full decision analysis"}</span>
            <small>{ru ? "Факторы, история и контекст" : "Factors, history and context"}</small>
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
              ? "VETO LIVE показывает публичный intelligence-слой. В My VETO к нему добавляются портфель, risk policy, execution authority, Decision Memory и outcome learning."
              : "VETO LIVE shows the public intelligence layer. My VETO adds portfolio context, risk policy, execution authority, Decision Memory and outcome learning."}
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
