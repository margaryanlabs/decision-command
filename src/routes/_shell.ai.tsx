import {synapseContext,synapseUiEnabled,SynapsePanel} from "@/components/ai/veto-synapse";
import {useI18n} from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { GroundedAssistant } from "@/components/ai/grounded-assistant";
import { VetoAiDialogue, UnsupportedPilotHandoff } from "@/components/ai/veto-ai-dialogue";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";
import { pilotSymbol, pilotHandoff } from "@/domain/veto-ai-workspace";

export const Route = createFileRoute("/_shell/ai")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? search["q"] : undefined,
    symbol: pilotHandoff(search["symbol"]),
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
  const { q, symbol } = Route.useSearch();
  const asset = pilotSymbol(symbol);
  const {locale}=useI18n();
  // The commercial charts product uses the same authenticated dialogue as /veto-ai.
  // A handoff is a suggested draft, never an automatic request or a grant of access.
  if(chartsProductSite && symbol==="unsupported") return <UnsupportedPilotHandoff ru={locale==="ru"} />;
  if(chartsProductSite) return <VetoAiDialogue key={asset} ru={locale==="ru"} initialAsset={asset} embedded {...(q!==undefined?{handoffQuestion:q}:{})} />;
  if(synapseUiEnabled) return <main><h1>VETO AI · Research Workspace</h1><SynapsePanel context={synapseContext(locale==="ru")} workspace/></main>;
  return <GroundedAssistant {...(q !== undefined ? { initialQuestion: q } : {})} />;
}
