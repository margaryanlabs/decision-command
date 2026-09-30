import { createFileRoute } from "@tanstack/react-router";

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
  component: CasebookCompileProbe,
});

function CasebookCompileProbe() {
  return <div className="p-4 text-sm">Decision Casebook</div>;
}
