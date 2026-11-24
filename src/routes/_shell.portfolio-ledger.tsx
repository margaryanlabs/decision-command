import { createFileRoute } from "@tanstack/react-router";
import { PortfolioLedger } from "@/components/portfolio/portfolio-ledger";

export const Route = createFileRoute("/_shell/portfolio-ledger")({
  head: () => ({ meta: [{ title: "VETO Portfolio — Holdings and Ledger" }] }),
  component: () => <PortfolioLedger />,
});
