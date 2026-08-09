import { Check, CircleAlert, Minus } from "lucide-react";
import { Meter, Panel, Tag } from "@/components/shared/primitives";
import { behaviorEngine } from "@/lib/providers";
import type { TradingState } from "@/types";

const STATES: TradingState[] = [
  "CALM",
  "FOCUSED",
  "ELEVATED",
  "IMPULSIVE",
  "REVENGE RISK",
  "FATIGUED",
  "OVERTRADING",
];

export function TradingStateCard() {
  const b = behaviorEngine.state();
  return (
    <Panel title="Trading state" subtitle="Moneyset reads the trader, not only the market" className="h-full">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-md border border-pos/30 bg-pos/10 px-3 py-1.5 text-sm font-semibold tracking-[0.12em] text-pos uppercase">
          {b.state}
        </span>
        <span className="text-xs text-muted-foreground">
          Session {b.sessionMinutes} min · loss streak {b.lossStreak}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {STATES.filter((s) => s !== b.state).map((s) => (
          <span key={s} className="rounded border border-hairline px-1.5 py-0.5 text-[10px] tracking-wide text-muted-foreground/70 uppercase">
            {s}
          </span>
        ))}
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between">
          <span className="label-xs">Behavior risk</span>
          <span className="num text-sm">{b.behaviorRisk} / 100</span>
        </div>
        <Meter value={b.behaviorRisk} tone={b.behaviorRisk > 60 ? "neg" : b.behaviorRisk > 35 ? "warn" : "pos"} className="mt-2" />
      </div>

      <ul className="mt-4 space-y-2">
        {b.signals.map((s) => (
          <li key={s.label} className="flex items-start gap-2 text-xs">
            {s.status === "ok" ? (
              <Check className="mt-0.5 size-3.5 shrink-0 text-pos" />
            ) : s.status === "watch" ? (
              <Minus className="mt-0.5 size-3.5 shrink-0 text-warn" />
            ) : (
              <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-neg" />
            )}
            <span className="text-muted-foreground">
              <span className="text-foreground">{s.label}:</span> {s.detail}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4">
        <Tag tone="ai">Behavioral model · demo history</Tag>
      </div>
    </Panel>
  );
}