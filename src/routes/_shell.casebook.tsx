import { createFileRoute } from "@tanstack/react-router";
import { ReplayCasebook } from "@/components/journal/replay-casebook";

export const Route = createFileRoute("/_shell/casebook")({
  head: () => ({
    meta: [
      { title: "Decision Casebook — VETO" },
      {
        name: "description",
        content: "User-scoped saved Decision Replay evidence cases for review and learning.",
      },
    ],
  }),
  component: ReplayCasebook,
});
