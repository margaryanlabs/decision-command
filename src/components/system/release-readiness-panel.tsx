import { CheckCircle2, CircleDashed, OctagonX, Rocket, ShieldCheck } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { usePaperSandbox } from "@/data/account/use-paper-sandbox";
import { useServerPaperPortfolio } from "@/data/account/use-server-paper-portfolio";
import { useBotControlStatus } from "@/data/execution/use-bot-control-status";
import { useDerivativesPolicyStatus } from "@/data/execution/use-derivatives-policy-status";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useTradeAdmission } from "@/data/intelligence/use-trade-admission";
import { resolveCapitalAuthority } from "@/domain/capital-authority";
import { buildReleaseReadiness, summarizeReleaseReadiness, type ReadinessState } from "@/domain/release-readiness";
import { getReleaseMeta } from "@/lib/release-meta";
import { useI18n } from "@/lib/i18n";

const tone = (state: ReadinessState) => state === "PASS" ? "pos" as const : state === "BLOCKED" ? "neg" as const : "warn" as const;
const icon = (state: ReadinessState) => state === "PASS" ? CheckCircle2 : state === "BLOCKED" ? OctagonX : CircleDashed;

export function ReleaseReadinessPanel() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const release = getReleaseMeta();
  const runtime = useRuntimeHealth();
  const safety = useMarketSafety();
  const admission = useTradeAdmission();
  const bot = useBotControlStatus();
  const derivatives = useDerivativesPolicyStatus();
  const accounts = useConsolidatedAccounts();
  const serverPaper = useServerPaperPortfolio();
  const localPaper = usePaperSandbox();
  const capitalAuthority = resolveCapitalAuthority({
    observedAccountCount: accounts.accounts.length,
    hasServerPaper: Boolean(serverPaper.portfolio),
    hasLocalPaper: Boolean(localPaper.sandbox),
  });
  const releaseIdentityEmbedded = release.release !== "DEV" && release.gitSha !== "unknown";
  const admissionFresh = admission.status === "LIVE" && Object.values(admission.trustedByKey).some(Boolean);
  const liveExecutionDisabled = bot.status === "LIVE" && bot.data?.live_execution_enabled === false && bot.data?.live_transport_available === false;
  const checks = buildReleaseReadiness({
    releaseIdentityEmbedded,
    supabaseEnvConfigured: release.supabaseConfigured,
    readModelsLive: runtime.transport === "LIVE",
    workerLive: runtime.effective === "LIVE",
    marketSafetyFresh: safety.reasonCode === "MARKET_SAFETY_FRESH",
    tradeAdmissionFresh: admissionFresh,
    capitalAuthority,
    botControlLive: bot.status === "LIVE",
    derivativesPolicyLive: derivatives.status === "LIVE",
    liveExecutionDisabled,
  });
  const summary = summarizeReleaseReadiness(checks);

  return (
    <Panel
      title={ru ? "RELEASE PREFLIGHT" : "RELEASE PREFLIGHT"}
      subtitle={ru ? "Что уже готово в коде и что ещё физически блокирует production bring-up" : "What is code-ready and what still physically blocks production bring-up"}
      action={<Rocket className="size-4 text-primary" />}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[.07] bg-black/20 p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2"><Tag tone={summary.ready ? "pos" : "warn"}>{summary.ready ? "RELEASE READY" : "PRE-PRODUCTION"}</Tag><Tag tone="pos">{summary.pass} PASS</Tag>{summary.wait > 0 && <Tag tone="warn">{summary.wait} WAIT</Tag>}{summary.blocked > 0 && <Tag tone="neg">{summary.blocked} BLOCKED</Tag>}</div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{ru ? "Покупка инфраструктуры нужна только для пунктов, которые требуют реальной БД/worker/deploy. Кодовые проверки остаются видимыми отдельно." : "Infrastructure spend is needed only for checks that require a real DB/worker/deploy. Code-level readiness remains visible separately."}</p>
        </div>
        <div className="text-right"><div className="num text-3xl font-semibold">{summary.pass}/{summary.total}</div><div className="text-[10px] text-muted-foreground">checks passing</div></div>
      </div>

      <div className="grid gap-2 lg:grid-cols-2">
        {checks.map((check) => {
          const Icon = icon(check.state);
          return (
            <div key={check.id} className={`rounded-xl border p-3 ${check.state === "PASS" ? "border-pos/15 bg-pos/[.02]" : check.state === "BLOCKED" ? "border-neg/20 bg-neg/[.025]" : "border-warn/20 bg-warn/[.02]"}`}>
              <div className="flex items-start gap-3">
                <Icon className={`mt-0.5 size-4 shrink-0 ${check.state === "PASS" ? "text-pos" : check.state === "BLOCKED" ? "text-neg" : "text-warn"}`}/>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold">{check.label}</span><Tag tone={tone(check.state)}>{check.state}</Tag></div>
                  <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{check.detail}</p>
                  {check.requiredAction && <p className="mt-2 text-[10px] leading-4 text-muted-foreground"><span className="font-semibold text-foreground">{ru ? "Нужно: " : "Required: "}</span>{check.requiredAction}</p>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex items-start gap-2 rounded-xl border border-primary/15 bg-primary/[.025] p-3 text-[11px] leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary"/><span>{ru ? "RELEASE READY здесь не означает разрешение на live-money trading. Guarded Live имеет отдельную authority/promotion процедуру и остаётся заблокирован до доказанного PAPER/SHADOW evidence и production adapters." : "RELEASE READY here does not mean permission for live-money trading. Guarded Live has a separate authority/promotion process and remains locked until proven PAPER/SHADOW evidence and production adapters exist."}</span></div>
    </Panel>
  );
}
