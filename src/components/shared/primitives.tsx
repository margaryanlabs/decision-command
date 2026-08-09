import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Panel({
  title,
  action,
  children,
  className,
  bodyClassName,
  subtitle,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("panel flex min-w-0 flex-col", className)}>
      {title ? (
        <header className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="label-xs truncate text-foreground/70">{title}</h2>
            {subtitle ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1 p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="label-xs">{label}</div>
      <div className={cn("num mt-1 truncate text-lg font-medium", tone)}>{value}</div>
      {sub ? <div className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

const toneMap = {
  neutral: "border-hairline bg-surface-2 text-muted-foreground",
  pos: "border-pos/30 bg-pos/10 text-pos",
  neg: "border-neg/30 bg-neg/10 text-neg",
  warn: "border-warn/30 bg-warn/10 text-warn",
  info: "border-info/30 bg-info/10 text-info",
  ai: "border-ai/30 bg-ai/10 text-ai",
} as const;

export function Tag({
  children,
  tone = "neutral",
  icon,
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof toneMap;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase",
        toneMap[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function Meter({
  value,
  max = 100,
  tone = "info",
  className,
}: {
  value: number;
  max?: number;
  tone?: "pos" | "neg" | "warn" | "info" | "ai";
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const bg = {
    pos: "bg-pos",
    neg: "bg-neg",
    warn: "bg-warn",
    info: "bg-info",
    ai: "bg-ai",
  }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-700 ease-out", bg)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Sparkline({
  data,
  tone = "info",
  className,
  height = 28,
}: {
  data: number[];
  tone?: "pos" | "neg" | "info";
  className?: string;
  height?: number;
}) {
  if (data.length === 0) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data
    .map((v, i) => `${(i / (data.length - 1)) * 100},${100 - ((v - min) / span) * 100}`)
    .join(" ");
  const stroke = { pos: "var(--pos)", neg: "var(--neg)", info: "var(--info)" }[tone];
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={cn("w-full", className)}
      style={{ height }}
      aria-hidden="true"
    >
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <h1 className="text-xl font-semibold tracking-tight">{children}</h1>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function DemoBadge({ label = "Simulated data" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-warn/30 bg-warn/10 px-2 py-0.5 text-[10px] font-medium tracking-[0.12em] text-warn uppercase">
      <span className="size-1.5 rounded-full bg-warn" aria-hidden="true" />
      {label}
    </span>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-hairline px-6 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {hint ? <p className="mt-1 max-w-sm text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}