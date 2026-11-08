import { createFileRoute } from "@tanstack/react-router";
import { VetoAutoTradeExperience } from "@/components/charts/veto-autotrade-experience";

export const Route = createFileRoute("/veto-auto-trade")({
  head: () => ({ meta: [
    { title: "VETO Auto Trade · Private Historical Studio" },
    { name: "description", content: "Private VETO Charts research studio for clearly labeled hypothetical after-trade playback. No actual or live paper execution." },
    { name: "robots", content: "noindex,nofollow,noarchive" },
  ] }),
  component: VetoAutoTradeExperience,
});
