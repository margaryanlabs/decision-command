import { createFileRoute } from "@tanstack/react-router";
import { VetoCommand } from "@/components/command/veto-command";

export const Route = createFileRoute("/command")({
  head: () => ({
    meta: [
      { title: "VETO — Decision Command" },
      { name: "description", content: "Live market intelligence, real account context, personalized behavioral risk and structured decisions in one VETO command surface." },
    ],
  }),
  component: VetoCommand,
});
