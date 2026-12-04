import { ArrowRight, ShieldCheck } from "lucide-react";
import { Tag } from "@/components/shared/primitives";

type GateStatus = "PASS" | "REVIEW" | "BLOCK" | "SKIP";

type RuleSummary = {
  mode: string;
  title: string;
};

function tone(status: GateStatus | "PASS" | "REVIEW" | "BLOCK") {
  return status === "BLOCK" ? "neg" : status === "REVIEW" ? "warn" : status === "PASS" ? "pos" : "neutral";
}

export function RiskGateWaterfall({
  ru,
  riskDelta,
  projectedRiskScore,
  violations,
  playbookStatus,
  playbookName,
  verdict,
}: {
  ru: boolean;
  riskDelta: number;
  projectedRiskScore: number;
  violations: RuleSummary[];
  playbookStatus: "PASS" | "REVIEW" | "BLOCK" | null;
  playbookName: string | null;
  verdict: "PASS" | "REVIEW" | "BLOCK";
}) {
  const blockers = violations.filter((rule) => rule.mode === "BLOCK");
  const portfolioStatus: GateStatus = riskDelta > 5 ? "REVIEW" : "PASS";
  const rulesStatus: GateStatus = blockers.length ? "BLOCK" : violations.length ? "REVIEW" : "PASS";
  const strategyStatus: GateStatus = playbookStatus ?? "SKIP";
  const gates = [
    {
      id: "01",
      title: ru ? "Портфель после сделки" : "Post-trade portfolio",
      status: portfolioStatus,
      detail: ru
        ? `Прогноз риска ${projectedRiskScore}/100 · Δ ${riskDelta >= 0 ? "+" : ""}${riskDelta}`
        : `Projected risk ${projectedRiskScore}/100 · Δ ${riskDelta >= 0 ? "+" : ""}${riskDelta}`,
    },
    {
      id: "02",
      title: ru ? "Активные правила риска" : "Active risk rules",
      status: rulesStatus,
      detail: violations.length
        ? ru ? `${violations.length} сработало · ${blockers.length} блокирует` : `${violations.length} triggered · ${blockers.length} blocking`
        : ru ? "Нарушений нет" : "No violations",
    },
    {
      id: "03",
      title: ru ? "Контракт стратегии" : "Strategy contract",
      status: strategyStatus,
      detail: playbookName
        ? playbookName
        : ru ? "Playbook не выбран — этот gate не даёт полномочий" : "No playbook selected — this gate grants no authority",
    },
    {
      id: "04",
      title: ru ? "Итоговый допуск" : "Final admission",
      status: verdict,
      detail: ru ? "Результат существующей логики VETO" : "Result of the existing VETO gate logic",
    },
  ];

  return (
    <section className="rounded-[1.4rem] border border-hairline bg-[#08090b] p-4 md:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="veto-kicker">RISK GATE WATERFALL</div>
          <h2 className="mt-2 text-lg font-semibold">
            {ru ? "Почему сделка дошла до этого вердикта" : "Why the trade reached this verdict"}
          </h2>
        </div>
        <Tag tone={tone(verdict)}>{verdict}</Tag>
      </div>
      <div className="grid gap-2 xl:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] xl:items-stretch">
        {gates.map((gate, index) => (
          <div key={gate.id} className="contents">
            <div className="rounded-xl border border-hairline bg-background/55 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="label-xs">{gate.id}</span>
                <Tag tone={tone(gate.status)}>{gate.status}</Tag>
              </div>
              <div className="mt-2 text-sm font-semibold">{gate.title}</div>
              <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{gate.detail}</p>
              {gate.status === "PASS" ? <ShieldCheck className="mt-3 size-4 text-pos" /> : null}
            </div>
            {index < gates.length - 1 ? (
              <ArrowRight className="hidden size-4 self-center text-muted-foreground xl:block" />
            ) : null}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
        {ru
          ? "Waterfall только объясняет уже существующие проверки. Он не добавляет новый скоринг и не ослабляет BLOCK."
          : "The waterfall only explains existing checks. It adds no new score and never weakens a BLOCK."}
      </p>
    </section>
  );
}
