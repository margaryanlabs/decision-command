import { createFileRoute } from "@tanstack/react-router";
import { IntelligenceAtlas } from "@/components/intelligence/intelligence-atlas";
export const Route = createFileRoute("/_shell/intelligence")({
  head: () => ({ meta: [{ title: "Intelligence Atlas — VETO" }] }),
  component: IntelligenceAtlas,
});
