import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DecisionEntry } from "@/components/command/decision-entry";
import { InstitutionalCommand } from "@/components/command/institutional-command";
import { DecisionWorkspace } from "@/components/command/decision-experience";
import { VetoNow } from "@/components/command/veto-now";
import { useI18n } from "@/lib/i18n";
import "@/veto-now.css";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Decision Intelligence — VETO" },
      {
        name: "description",
        content:
          "The current VETO decision, its evidence, reconsideration conditions and portfolio context.",
      },
    ],
  }),
  component: CommandDashboard,
});

function CommandDashboard() {
  const { locale } = useI18n();
  const [contextOpen, setContextOpen] = useState(false);
  return (
    <div className="space-y-5">
      <VetoNow />
      <DecisionWorkspace />
      <details
        className="workspace-disclosure"
        onToggle={(event) => setContextOpen(event.currentTarget.open)}
      >
        <summary>
          {locale === "ru" ? "Портфель и допуск капитала" : "Portfolio & capital admission"}
        </summary>
        {contextOpen ? (
          <div>
            <InstitutionalCommand />
            <DecisionEntry />
          </div>
        ) : null}
      </details>
    </div>
  );
}
