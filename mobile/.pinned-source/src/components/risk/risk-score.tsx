import { Meter, Tag } from "@/components/shared/primitives";
import { cn } from "@/lib/utils";
import type { RiskState } from "@/types";

export const BANDS = [
  { name: "LOW", from: 0, to: 25, tone: "pos" },
  { name: "CONTROLLED", from: 25, to: 50, tone: "info" },
  { name: "ELEVATED", from: 50, to: 70, tone: "warn" },
  { name: "HIGH", from: 70, to: 85, tone: "warn" },
  { name: "CRITICAL", from: 85, to: 100, tone: "neg" },
] as const;

export function bandFor(score: number): (typeof BANDS)[number] {
  return BANDS.find((b) => score >= b.from && score < b.to) ?? BANDS[4];
}

export function RiskScoreDial({ score, size = 168 }: { score: number; size?: number }) {
  const band = bandFor(score);
  const stroke = { pos: "var(--pos)", info: "var(--info)", warn: "var(--warn)", neg: "var(--neg)" }[band.tone];
  const r = 68;
  const circumference = Math.PI * r; // half circle
  const offset = circumference * (1 - score / 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size * 0.62 }}>
      <svg viewBox="0 0 160 90" className="w-full" role="img" aria-label={`Moneyset risk score ${score} of 100, ${band.name}`}>
        <path
          d="M12 82 A68 68 0 0 1 148 82"
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M12 82 A68 68 0 0 1 148 82"
          fill="none"
          stroke={stroke}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="num text-3xl leading-none font-semibold">
          {score}
          <span className="text-base text-muted-foreground">/100</span>
        </div>
        <div className="mt-1 text-[11px] font-medium tracking-[0.14em] uppercase" style={{ color: stroke }}>
          {band.name}
        </div>
      </div>
    </div>
  );
}

export function RiskFactors({ risk, className }: { risk: RiskState; className?: string }) {
  const max = Math.max(...risk.factors.map((f) => f.points));
  return (
    <ul className={cn("space-y-2.5", className)}>
      {risk.factors.map((f) => (
        <li key={f.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{f.label}</span>
            <span className="num shrink-0 text-muted-foreground">+{f.points}</span>
          </div>
          <Meter value={f.points} max={max} tone={f.points >= 9 ? "warn" : "info"} className="mt-1.5" />
          <p className="mt-1 text-xs text-muted-foreground">{f.detail}</p>
        </li>
      ))}
    </ul>
  );
}

export function BandLegend() {
  return (
    <div className="flex flex-wrap gap-1.5">
      {BANDS.map((b) => (
        <Tag key={b.name} tone={b.tone}>
          {b.name} {b.from}–{b.to}
        </Tag>
      ))}
    </div>
  );
}