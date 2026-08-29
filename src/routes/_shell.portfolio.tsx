import { createFileRoute } from "@tanstack/react-router";
import { ConsolidatedPortfolio } from "@/components/portfolio/consolidated-portfolio";
import { PortfolioObservationBanner } from "@/components/portfolio/portfolio-observation-banner";
import "@/portfolio-workspace.css";

export const Route = createFileRoute("/_shell/portfolio")({
  head: () => ({ meta: [
    { title: "Portfolio — VETO" },
    { name: "description", content: "Consolidated cross-venue portfolio exposure, leverage, margin and risk inside VETO." },
    { property: "og:title", content: "Portfolio — VETO" },
  ]}),
  component: PortfolioWorkspace,
});

function PortfolioWorkspace() {
  return <div className="veto-portfolio-workspace space-y-4"><PortfolioObservationBanner /><ConsolidatedPortfolio /></div>;
}
