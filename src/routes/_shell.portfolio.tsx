import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Bot, LayoutDashboard, ShieldAlert } from "lucide-react";
import { ConsolidatedPortfolio } from "@/components/portfolio/consolidated-portfolio";
import { PortfolioObservationBanner } from "@/components/portfolio/portfolio-observation-banner";
import { UnobservedPortfolio } from "@/components/portfolio/unobserved-portfolio";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { useI18n } from "@/lib/i18n";
import "@/portfolio-workspace.css";

export const Route = createFileRoute("/_shell/portfolio")({
  head: () => ({ meta: [
    { title: "Portfolio — VETO" },
    { name: "description", content: "Portfolio intelligence and capital-governance context feeding VETO decisions, risk gates and execution authority." },
    { property: "og:title", content: "Portfolio — VETO" },
  ]}),
  component: PortfolioWorkspace,
});

function PortfolioWorkspace() {
  const observed = useConsolidatedAccounts();
  const { locale } = useI18n();
  const ru = locale === "ru";
  return (
    <div className="veto-portfolio-workspace space-y-4">
      <section className="rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="veto-eyebrow">VETO / CAPITAL INTELLIGENCE</div>
            <h1 className="mt-3 text-2xl font-semibold tracking-[-.035em] sm:text-3xl">
              {ru ? "Портфель — это governor капитала, а не пассивный dashboard." : "Portfolio is a capital governor, not a passive dashboard."}
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-6 text-muted-foreground">
              {ru
                ? "Exposure, концентрация, плечо и drawdown входят в решение и execution authority, а не живут отдельным экраном."
                : "Exposure, concentration, leverage and drawdown feed the decision and execution authority layers instead of living in isolation."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/app" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[.09] px-3 text-xs font-semibold transition hover:border-white/[.15]">
              <LayoutDashboard className="size-3.5" />{ru ? "Решение" : "Decision"}<ArrowUpRight className="size-3" />
            </Link>
            <Link to="/risk" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[.09] px-3 text-xs font-semibold transition hover:border-white/[.15]">
              <ShieldAlert className="size-3.5" />Risk Gate<ArrowUpRight className="size-3" />
            </Link>
            <Link to="/bots" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary/22 bg-primary/[.045] px-3 text-xs font-semibold text-primary transition hover:bg-primary/[.07]">
              <Bot className="size-3.5" />VETO Agent<ArrowUpRight className="size-3" />
            </Link>
          </div>
        </div>
      </section>
      <PortfolioObservationBanner />
      {observed.accounts.length ? <ConsolidatedPortfolio /> : <UnobservedPortfolio />}
    </div>
  );
}
