import {synapseContext,synapseUiEnabled,SynapsePanel} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";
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
  const {locale}=useI18n();
  if(synapseUiEnabled) return <main><h1>VETO AI · Research Workspace</h1><SynapsePanel context={synapseContext(locale==="ru")} workspace/></main>;
  return <GroundedAssistant {...(q !== undefined ? { initialQuestion: q } : {})} />;
}
