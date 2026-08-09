import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/terminal/")({
  component: () => <Navigate to="/terminal/$symbol" params={{ symbol: "BTC" }} replace />,
});