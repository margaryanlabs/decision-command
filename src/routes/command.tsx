import { createFileRoute } from "@tanstack/react-router";
import { VetoCommand } from "@/components/command/veto-command";
import { PortfolioPreflightStrip } from "@/components/command/portfolio-preflight-strip";

export const Route = createFileRoute("/command")({
  head: () => ({ meta: [
    { title: "VETO — Decision Command" },
    { name: "description", content: "Live market intelligence, real account context, personalized behavioral risk, portfolio preflight and structured decisions in one VETO command surface." },
  ]}),
  component: CommandPage,
});

function CommandPage(){return <><VetoCommand/><PortfolioPreflightStrip/></>}
