import { DecisionContext } from "@/components/command/decision-context";
import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { ArrowUpRight, CircleAlert, Radio } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import {
  DecisionHero,
  DecisionEvidence,
  DecisionPulse,
} from "@/components/command/decision-experience";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useDataHealth } from "@/data/intelligence/use-data-health";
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
  const health = useDataHealth("BTC");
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
        <DataHealthStrip health={health} ru={ru} />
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

function DataHealthStrip({ health, ru }: { health: ReturnType<typeof useDataHealth>; ru: boolean }) {
  const order = ["market", "features", "regime", "decision", "proof", "context", "worker"];
  return (
    <section className="mb-5 rounded-2xl border border-white/[.07] bg-black/20 px-4 py-3" aria-label="VETO data health">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="mr-auto flex items-center gap-2 text-[10px] font-semibold tracking-[.12em] text-foreground/80">
          <span className={`size-2 rounded-full ${health.coreLive ? "bg-pos" : "bg-primary"}`} />
          {health.coreLive ? (ru ? "CORE DATA LIVE" : "CORE DATA LIVE") : (ru ? "ПРОВЕРКА ДАННЫХ" : "DATA CHECK")}
        </div>
        {order.map((dataset) => {
          const row = health.byDataset[dataset];
          if (!row) return null;
          const ok = row.effectiveStatus === "LIVE";
          return (
            <div key={dataset} className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[.1em] text-muted-foreground" title={`${row.source}${row.detail ? ` · ${row.detail}` : ""}`}>
              <span className={`size-1.5 rounded-full ${ok ? "bg-pos" : row.effectiveStatus === "UNAVAILABLE" ? "bg-primary" : "bg-warn"}`} />
              {dataset}
              <span className={ok ? "text-foreground/65" : "text-primary"}>{row.effectiveStatus}</span>
            </div>
          );
        })}
      </div>
      {health.byDataset.context?.effectiveStatus === "UNAVAILABLE" ? (
        <div className="mt-2 flex items-start gap-2 border-t border-white/[.055] pt-2 text-[10px] leading-5 text-muted-foreground">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>{ru ? "Рыночное ядро работает. Институциональный macro / positioning / event context пока недоступен и не подменяется демонстрационными данными." : "The market core is live. Institutional macro / positioning / event context is currently unavailable and is not replaced with demo data."}</span>
        </div>
      ) : null}
      {health.transport !== "LIVE" ? (
        <div className="mt-2 flex items-center gap-2 text-[10px] text-primary"><Radio className="size-3.5" />{ru ? "Статус data plane временно недоступен." : "Data-plane health is temporarily unavailable."}</div>
      ) : null}
    </section>
  );
}
