import { createFileRoute } from "@tanstack/react-router";
import { GroundedAssistant } from "@/components/ai/grounded-assistant";

export const Route = createFileRoute("/_shell/ai")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? search["q"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "VETO Intelligence — Evidence Grounded" },
      {
        name: "description",
        content:
          "Evidence-grounded portfolio, execution, routing, Decision Memory and mission-driven financial intelligence.",
      },
    ],
  }),
  component: AiPage,
});

function AiPage() {
  const { q } = Route.useSearch();
  return <GroundedAssistant {...(q !== undefined ? { initialQuestion: q } : {})} />;
}
