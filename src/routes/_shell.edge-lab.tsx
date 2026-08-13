import { createFileRoute } from "@tanstack/react-router";
import { Activity, BadgeCheck, BrainCircuit, Gauge, ShieldCheck, TriangleAlert } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/edge-lab")({
  head: () => ({
    meta: [
      { title: "Edge Lab — VETO" },
      { name: "description", content: "Replay validation, calibration and model qualification boundaries for VETO." },
    ],
  }),
  component: EdgeLabPage,
});

function EdgeLabPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[1.6rem] border border-hairline bg-[#08090b] p-5 md:p-7">
        <div className="absolute -right-24 -top-32 size-[28rem] rounded-full border border-info/10" />
        <div className="relative grid gap-6 xl:grid-cols-[1fr_340px] xl:items-center">
          <div>
            <div className="veto-kicker">VETO / PROOF OF EDGE</div>
            <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">
              {ru ? "Модель не заслуживает капитал, пока не доказала edge." : "A model does not deserve capital until it proves edge."}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Edge Lab отделяет красивый сигнал от проверяемого преимущества: replay, costs, drawdown, calibration, false veto и устойчивость по режимам."
                : "Edge Lab separates an attractive signal from a testable advantage: replay, costs, drawdown, calibration, false veto and regime stability."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone="info">REPLAY ONLY</Tag>
              <Tag tone="pos">NO LIVE EXECUTION</Tag>
              <Tag tone="warn">EVIDENCE GATED</Tag>
            </div>
          </div>
          <div className="rounded-2xl border border-hairline bg-background/60 p-5">
            <div className="flex items-center justify-between">
              <span className="veto-kicker">CURRENT EVIDENCE</span>
              <Gauge className="size-4 text-warn" />
            </div>
            <div className="mt-5 flex items-end justify-between gap-3">
              <div>
                <div className="num text-4xl font-semibold">INSUFFICIENT</div>
                <div className="mt-1 text-xs text-muted-foreground">awaiting qualified replay sample</div>
              </div>
              <Tag tone="warn">WATCH</Tag>
            </div>
            <Meter value={8} tone="warn" className="mt-5" />
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              {ru
                ? "VETO не показывает выдуманный Sharpe или expectancy, пока нет достаточного количества directional replay observations."
                : "VETO does not fabricate Sharpe or expectancy before enough directional replay observations exist."}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel bodyClassName="p-4"><Stat label="Enter observations" value="0" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Net expectancy" value="—" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Profit factor" value="—" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Max drawdown" value="—" /></Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-3">
        <Panel title={ru ? "1. Replay contract" : "1. Replay contract"}>
          <BrainCircuit className="size-4 text-info" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            ENTER_LONG / ENTER_SHORT / WAIT / VETO snapshots with score, confidence, estimated costs, regime and forward return.
          </p>
        </Panel>
        <Panel title={ru ? "2. Edge qualification" : "2. Edge qualification"}>
          <BadgeCheck className="size-4 text-pos" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Cost-adjusted expectancy, win rate, payoff ratio, profit factor, drawdown, calibration and score-return correlation.
          </p>
        </Panel>
        <Panel title={ru ? "3. Governance boundary" : "3. Governance boundary"}>
          <ShieldCheck className="size-4 text-warn" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            PROVEN never means guaranteed. Promotion remains separate, reviewable and execution-disabled until governance approves it.
          </p>
        </Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1.05fr_.95fr]">
        <Panel title={ru ? "Что считается настоящим edge" : "What counts as real edge"}>
          <div className="space-y-2 text-xs">
            {[
              "Positive expectancy after spread and slippage",
              "Profit factor above the governance floor",
              "Confidence calibration inside tolerance",
              "Drawdown inside the proof boundary",
              "No single market regime carrying the entire result",
              "VETO loss avoidance exceeding false-veto opportunity cost",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 rounded-xl border border-hairline p-3">
                <Activity className="mt-0.5 size-3.5 shrink-0 text-pos" />
                <span className="text-muted-foreground">{item}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title={ru ? "Что автоматически блокирует доверие" : "What automatically blocks trust"}>
          <div className="space-y-2 text-xs">
            {[
              "Tiny sample dressed up as certainty",
              "Negative cost-adjusted expectancy",
              "Profit factor below the minimum floor",
              "Poor calibration despite high confidence",
              "Large drawdown hidden behind win rate",
              "Edge that disappears outside one regime",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 rounded-xl border border-neg/15 bg-neg/[.025] p-3">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-neg" />
                <span className="text-muted-foreground">{item}</span>
              </div>
            ))}
          </div>
        </Panel>
      </section>
    </div>
  );
}
