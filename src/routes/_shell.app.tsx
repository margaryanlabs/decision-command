import { createFileRoute } from "@tanstack/react-router";
import { InstitutionalCommand } from "@/components/command/institutional-command";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Capital Control Plane — VETO" },
      {
        name: "description",
        content:
          "Fail-closed portfolio, market, infrastructure and decision-readiness control plane.",
      },
      { property: "og:title", content: "Capital Control Plane — VETO" },
    ],
  }),
  component: InstitutionalCommand,
});
