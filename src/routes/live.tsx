import { DecisionContext } from "@/components/command/decision-context";
import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionPulse,
} from "@/components/command/decision-experience";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "VETO LIVE — Evidence becomes a decision" },
      {
        name: "description",
        content:
          "Observe the current Bitcoin decision, evidence, reconsideration conditions and real changes from the VETO engine.",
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
  const { snapshot, timeline } = useVetoLive("BTC");
  return (
    <div className="public-observatory">
      <PublicNav />
      <main className="veto-observatory public-observatory-main">
        <header className="workspace-intro">
          <div>
            <div className="observatory-label">VETO / LIVE INTELLIGENCE</div>
            <h1>{ru ? "Доказательства становятся решением." : "Evidence becomes a decision."}</h1>
            <p>
              {ru
                ? "Наблюдайте за Bitcoin: текущее решение, его причины и условия пересмотра."
                : "Observe Bitcoin: the current decision, its reasoning and what could change it."}
            </p>
          </div>
          <Link to="/markets">
            {ru ? "Все рынки" : "All markets"}
            <ArrowUpRight />
          </Link>
        </header>
        <div className="decision-workspace-grid">
          <DecisionHero snapshot={snapshot} />
          <DecisionPulse events={timeline} live={snapshot.isLive} />
        </div>
        <DecisionEvidence snapshot={snapshot} />
        <DecisionContext symbol={snapshot.symbol} />
        <footer className="public-observatory-footer">
          <p>
            {ru
              ? "Публичное решение оценивает рынок. Ваш портфель и ограничения проверяются при рассмотрении сделки."
              : "The public decision evaluates the market. Your portfolio and constraints are checked during trade review."}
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
