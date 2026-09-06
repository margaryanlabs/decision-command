import { createFileRoute } from "@tanstack/react-router";
import { AtlasCanonicalFallback } from "@/components/intelligence/atlas-canonical-fallback";
import { IntelligenceAtlas } from "@/components/intelligence/intelligence-atlas";

export const Route = createFileRoute("/_shell/intelligence")({
  head: () => ({ meta: [{ title: "Intelligence Atlas — VETO" }] }),
  component: IntelligencePage,
});

function IntelligencePage() {
  return (
    <>
      <AtlasCanonicalFallback />
      <IntelligenceAtlas />
    </>
  );
}
