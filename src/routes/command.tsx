import { createFileRoute } from "@tanstack/react-router";
import { LiveDecisionCommand } from "@/components/command/live-decision-command";

export const Route = createFileRoute("/command")({
  head: () => ({
    meta: [
      { title: "Moneyset — Decision Command" },
      {
        name: "description",
        content: "Live market intelligence, structured decisions, portfolio risk and behavioral risk in one trading command center.",
      },
    ],
  }),
  component: LiveDecisionCommand,
});
