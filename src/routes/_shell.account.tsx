import { createFileRoute } from "@tanstack/react-router";
import { AccountConnector } from "@/components/account/account-connector";

export const Route = createFileRoute("/_shell/account")({
  head: () => ({
    meta: [
      { title: "Account Connector — Moneyset.pro" },
      { name: "description", content: "Read-only Hyperliquid account state: positions, orders and fills without execution permission." },
    ],
  }),
  component: AccountConnector,
});
