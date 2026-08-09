import { createFileRoute } from "@tanstack/react-router";
import { PersonalDecisionCommand } from "@/components/command/personal-decision-command";

export const Route = createFileRoute("/command")({
  head: () => ({
    meta: [
      { title: "Moneyset — Decision Command" },
      {
        name: "description",
        content: "Live market intelligence, real account context, personalized behavioral risk and structured decisions in one trading command center.",
      },
    ],
  }),
  component: PersonalDecisionCommand,
});
