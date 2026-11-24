import {createFileRoute} from "@tanstack/react-router";
import {ScenarioEditor,portfolioScenarioSupports} from "@/components/markets/veto-portfolio-scenario-editor";

export const Route = createFileRoute("/_shell/portfolio-scenarios")({
  validateSearch: (params: Record<string, unknown>) =>
    typeof params["symbol"] === "string" && portfolioScenarioSupports(params["symbol"]) ? { symbol: params["symbol"] } : {},
  head: () => ({ meta: [{ title: "VETO Portfolio — What-if scenarios" }] }),
  component: ScenarioPage,
});

function ScenarioPage() {
  const { symbol } = Route.useSearch();
  return <ScenarioEditor key={symbol ?? ""} symbol={symbol} />;
}

