import { createFileRoute } from "@tanstack/react-router";
import { AtlasGateway } from "@/components/intelligence/atlas-gateway";

export const Route = createFileRoute("/_shell/intelligence")({
  head: () => ({ meta: [{ title: "Intelligence Atlas — VETO" }] }),
  component: IntelligencePage,
});

function IntelligencePage() {
  return <AtlasGateway />;
}
