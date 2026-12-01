import { Radio, ShieldCheck } from "lucide-react";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { cn } from "@/lib/utils";

function ageLabel(observedAt: number | string | null | undefined, now: number) {
  if (observedAt == null) return "context";
  const parsed = typeof observedAt === "number" ? observedAt : Date.parse(observedAt);
  if (!Number.isFinite(parsed)) return "context";
  const seconds = Math.max(0, Math.floor((now - parsed) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h`;
}

export function EvidenceBadge({
  label,
  observedAt,
  live = false,
  className,
}: {
  label: string;
  observedAt?: number | string | null;
  live?: boolean;
  className?: string;
}) {
  const now = useEvidenceClock();
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[9px] font-semibold uppercase tracking-[.1em]",
        live
          ? "border-pos/20 bg-pos/[.045] text-pos"
          : "border-info/15 bg-info/[.035] text-info",
        className,
      )}
    >
      {live ? <Radio className="size-2.5" /> : <ShieldCheck className="size-2.5" />}
      <span>{label}</span>
      <span className="font-mono text-[8px] opacity-70">· {ageLabel(observedAt, now)}</span>
    </span>
  );
}
