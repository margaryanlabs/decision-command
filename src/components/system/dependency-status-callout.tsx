import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Info } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { dependencyDiagnostic } from "@/domain/dependency-diagnostics";
import { useI18n } from "@/lib/i18n";

export function DependencyStatusCallout({
  reasonCode,
  label = "INTELLIGENCE DEPENDENCY",
  publicFeedLive,
}: {
  reasonCode: string;
  label?: string;
  publicFeedLive?: boolean;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  if (reasonCode.endsWith("_FRESH") || reasonCode === "RUNTIME_HEALTHY" || reasonCode.endsWith("_LIVE")) return null;
  const item = dependencyDiagnostic(reasonCode);
  const tone = item.severity === "BLOCKED" ? "neg" as const : item.severity === "WARN" ? "warn" as const : "info" as const;
  const Icon = item.severity === "BLOCKED" ? AlertTriangle : item.severity === "WARN" ? Info : CheckCircle2;

  return (
    <div className={`rounded-2xl border p-4 ${item.severity === "BLOCKED" ? "border-neg/25 bg-neg/[.035]" : "border-warn/20 bg-warn/[.025]"}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.07] bg-black/20"><Icon className={`size-4 ${item.severity === "BLOCKED" ? "text-neg" : "text-warn"}`}/></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><span className="label-xs">{label}</span><Tag tone={tone}>{reasonCode}</Tag>{publicFeedLive === true && <Tag tone="pos">PUBLIC MARKET LIVE</Tag>}{publicFeedLive === false && <Tag tone="warn">PUBLIC MARKET WAIT</Tag>}</div>
          <div className="mt-2 text-sm font-semibold">{item.title}</div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.explanation}</p>
          <div className="mt-3 rounded-xl border border-white/[.06] bg-black/20 p-3 text-[11px] leading-5 text-muted-foreground"><span className="font-semibold text-foreground">{ru ? "Что делать: " : "Required action: "}</span>{item.action}</div>
          <Link to="/runtime" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">{ru ? "Открыть System Status" : "Open System Status"}<ArrowUpRight className="size-3"/></Link>
        </div>
      </div>
    </div>
  );
}
