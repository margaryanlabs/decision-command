import { createFileRoute } from "@tanstack/react-router";
import { OrderFlowWorkspace } from "@/components/markets/order-flow-workspace";

export const Route = createFileRoute("/_shell/flow")({
  head: () => ({
    meta: [
      { title: "Order Flow — Moneyset.pro" },
      { name: "description", content: "Live trade pressure, CVD and order-flow impact on Moneyset Decision Quality." },
    ],
  }),
  component: OrderFlowWorkspace,
});
