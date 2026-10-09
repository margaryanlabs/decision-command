import { cn } from "@/lib/utils";
import { continuityModeEnabled } from "@/lib/continuity-mode";
import { sparklinePoints } from "@/domain/sparkline-geometry";
import type { ReactNode } from "react";
import { CircleDotDashed, Radio, TriangleAlert } from "lucide-react";

export function Panel({
  title,
  action,
  children,
  className,
  bodyClassName,
  subtitle,
}: {
  title?: string | undefined;
  subtitle?: string | undefined;
  action?: ReactNode | undefined;
  children: ReactNode;
  className?: string | undefined;
  bodyClassName?: string | undefined;
}) {
  return (
    <section
      className={cn(
        "panel veto-ds-panel veto-data-region group flex min-w-0 flex-col transition-[border-color,transform,box-shadow] duration-300",
        className,
      )}
    >
      {title ? (
        <header className="veto-data-region__header flex items-center justify-between gap-3 border-b border-hairline/80 px-4 py-3.5">
          <div className="min-w-0">
            <h2 className="break-words text-[10px] font-semibold uppercase tracking-[.17em] leading-4 text-foreground/72">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 break-words text-[11px] leading-4 text-muted-foreground">
                {subtitle}
              </p>
            ) : null}
          </div>
          {action}
        </header>
      ) : null}
      <div className={cn("veto-data-region__body min-w-0 flex-1 p-4", bodyClassName)}>
        {children}
      </div>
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
  sub?: ReactNode | undefined;
  tone?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <div className={cn("veto-metric veto-ds-stat min-w-0", className)}>
      <div className="label-xs">{label}</div>
      <div
        className={cn(
          "num mt-1.5 break-words text-xl font-semibold leading-tight tracking-tight",
          tone,
        )}
      >
        {value}
      </div>
      {sub ? (
        <div className="mt-1 break-words text-[11px] leading-4 text-muted-foreground">{sub}</div>
      ) : null}
    </div>
  );
}

const toneMap = {
  neutral: "border-white/[.08] bg-white/[.025] text-muted-foreground",
  pos: "border-pos/25 bg-pos/[.07] text-pos",
  neg: "border-neg/25 bg-neg/[.07] text-neg",
  warn: "border-warn/25 bg-warn/[.07] text-warn",
  info: "border-info/25 bg-info/[.07] text-info",
  ai: "border-ai/25 bg-ai/[.07] text-ai",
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
        "veto-state-tag veto-ds-tag inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.13em] backdrop-blur-sm",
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
  const valid = Number.isFinite(value) && Number.isFinite(max) && max > 0;
  const clampedValue = valid ? Math.max(0, Math.min(max, value)) : null;
  const pct = clampedValue === null ? null : (clampedValue / max) * 100;
  const bg = { pos: "bg-pos", neg: "bg-neg", warn: "bg-warn", info: "bg-info", ai: "bg-ai" }[tone];
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={valid ? max : undefined}
      aria-valuenow={clampedValue === null ? undefined : clampedValue}
      aria-valuetext={valid ? undefined : "Unavailable"}
      data-observation={valid ? "observed" : "unavailable"}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/[.045]", className)}
    >
      {pct !== null ? (
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700 ease-out shadow-[0_0_14px_currentColor]",
            bg,
          )}
          style={{ width: `${pct}%` }}
        />
      ) : null}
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
  const points = sparklinePoints(data);
  if (!points) return null;
  const stroke = { pos: "var(--pos)", neg: "var(--neg)", info: "var(--info)" }[tone];
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={cn("w-full overflow-visible", className)}
      style={{ height }}
      aria-hidden="true"
    >
      {data.length === 1 ? (
        <circle cx="50" cy="50" r="3.5" fill={stroke} stroke={stroke} />
      ) : (
        <polyline
          points={points}
          fill="none"
          stroke={stroke}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h1 className="text-2xl font-semibold tracking-[-.035em]">{children}</h1>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
export function DemoBadge({ label = "Simulated data" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-warn/25 bg-warn/[.07] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.13em] text-warn">
      <span className="size-1.5 rounded-full bg-warn shadow-[0_0_10px_var(--warn)]" />
      {label}
    </span>
  );
}
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="veto-empty-state flex flex-col items-center justify-center rounded-2xl border border-white/[.08] bg-white/[.015] px-6 py-12 text-center">
      <div className="veto-empty-state__icon mb-4 grid size-11 place-items-center rounded-2xl border border-white/[.09] bg-white/[.025]">
        <CircleDotDashed className="size-4 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium text-foreground/90">{title}</p>
      {hint ? (
        <p className="mt-1.5 max-w-md text-xs leading-5 text-muted-foreground">{hint}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SurfaceState({
  state,
  title,
  detail,
  action,
  compact = false,
}: {
  state: "loading" | "empty" | "degraded" | "offline";
  title: string;
  detail?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  const continuity = continuityModeEnabled && state !== "loading";
  const meta = continuity
    ? { icon: Radio, tone: "text-info", label: "VERIFIED CONTEXT" }
    : {
        loading: { icon: Radio, tone: "text-info", label: "LIVE CHECK" },
        empty: { icon: CircleDotDashed, tone: "text-muted-foreground", label: "WAITING" },
        degraded: { icon: TriangleAlert, tone: "text-warn", label: "PARTIAL" },
        offline: { icon: TriangleAlert, tone: "text-neg", label: "OFFLINE" },
      }[state];
  const Icon = meta.icon;
  const displayTitle = continuity ? "Verified Context / Проверенный контекст" : title;
  const displayDetail = continuity
    ? "Nearest verified VETO evidence remains visible / Показывается ближайший подтверждённый VETO-контекст. Live source stays excluded until verified; no synthetic value is created."
    : detail;
  return (
    <div
      className={cn(
        "veto-surface-state relative overflow-hidden rounded-2xl border border-white/[.08] bg-white/[.015]",
        compact ? "p-4" : "px-5 py-7",
      )}
      data-state={state}
    >
      <div className="flex items-start gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-black/25">
          <Icon className={cn("size-4", meta.tone, state === "loading" && "veto-state-pulse")} />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-[8px] font-semibold uppercase tracking-[.16em] text-muted-foreground/70">
            {meta.label}
          </span>
          <p className="mt-1 text-sm font-medium text-foreground/90">{displayTitle}</p>
          {displayDetail ? (
            <p className="mt-1 max-w-2xl text-[11px] leading-5 text-muted-foreground">
              {displayDetail}
            </p>
          ) : null}
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}
