import { createFileRoute } from "@tanstack/react-router";
import { VetoChartsExperience } from "@/components/charts/veto-charts-experience";
import { useActiveAsset } from "@/lib/active-asset-context";

export const Route = createFileRoute("/_shell/charts")({
  head: () => ({ meta: [{ title: "VETO Charts V10 — Hybrid Intelligence Workspace" }] }),
  component: ChartsPage,
});
function ChartsPage() {
  const active = useActiveAsset();
  const asset = active.symbol === "ETH" || active.symbol === "SOL" ? active.symbol : "BTC";
  return <VetoChartsExperience embedded initialSymbol={asset} onSymbolChange={active.setSymbol} />;
}
