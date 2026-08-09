import { createFileRoute } from "@tanstack/react-router";
import { DecisionCommand } from "@/components/command/decision-command";

export const Route = createFileRoute("/command")({
  head: () => ({
    meta: [
      { title: "Moneyset — Decision Command" },
      {
        name: "description",
        content: "Market intelligence, structured decisions, portfolio risk and behavioral risk in one trading command center.",
      },
    ],
  }),
  component: DecisionCommand,
});
