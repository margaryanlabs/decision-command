import { createFileRoute } from "@tanstack/react-router";
import { AccountConnector } from "@/components/account/account-connector";
import { MyVetoNav } from "@/components/account/my-veto-nav";
import { VetoChartsAccountPage } from "@/components/charts/veto-charts-account";
const chartsProductSite=import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true";

export const Route = createFileRoute("/_shell/account")({
  head: () => ({ meta: [
    { title: chartsProductSite?"VETO Command Center | VETO Intelligence":"Account — VETO" },
    { name: "description", content: "Read-only Hyperliquid account state inside VETO: positions, orders and fills without execution permission." },
  ]}),
  component: AccountWorkspace,
});

function AccountWorkspace(){
  if(chartsProductSite)return <VetoChartsAccountPage initialMode="login"/>;
  return <div className="veto-account-workspace space-y-4"><MyVetoNav/><AccountConnector/></div>;
}