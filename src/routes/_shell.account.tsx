import { createFileRoute } from "@tanstack/react-router";
import { AccountConnector } from "@/components/account/account-connector";
import { MyVetoNav } from "@/components/account/my-veto-nav";

export const Route = createFileRoute("/_shell/account")({
  head: () => ({ meta: [
    { title: "Account — VETO" },
    { name: "description", content: "Read-only Hyperliquid account state inside VETO: positions, orders and fills without execution permission." },
  ]}),
  component: AccountWorkspace,
});

function AccountWorkspace(){
  return <div className="veto-account-workspace space-y-4"><MyVetoNav/><AccountConnector/></div>;
}