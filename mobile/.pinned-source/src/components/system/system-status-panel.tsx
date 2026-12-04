import { Database, GitCommitHorizontal, Radio, Server, ShieldAlert } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { ReleaseReadinessPanel } from "@/components/system/release-readiness-panel";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { usePaperSandbox } from "@/data/account/use-paper-sandbox";
import { useServerPaperPortfolio } from "@/data/account/use-server-paper-portfolio";
import { useDataHealth, type DataHealthStatus } from "@/data/intelligence/use-data-health";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { capitalAuthorityReason, resolveCapitalAuthority } from "@/domain/capital-authority";
import { dependencyDiagnostic } from "@/domain/dependency-diagnostics";
import { getReleaseMeta } from "@/lib/release-meta";
import { useI18n } from "@/lib/i18n";

function dataHealthTone(status: DataHealthStatus) {
  if (status === "LIVE") return "pos" as const;
  if (status === "PENDING") return "info" as const;
  if (status === "DEGRADED") return "warn" as const;
  return "neg" as const;
}

export function SystemStatusPanel() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const release = getReleaseMeta();
  const runtime = useRuntimeHealth();
  const dataHealth = useDataHealth();
  const portfolio = useConsolidatedAccounts();
  const localPaper = usePaperSandbox();
  const serverPaper = useServerPaperPortfolio();
  const worker = runtime.effective;
  const dbTransport = runtime.transport;
  const runtimeDiagnostic = dependencyDiagnostic(runtime.reasonCode);
  const authority = resolveCapitalAuthority({
    observedAccountCount: portfolio.accounts.length,
    hasServerPaper: Boolean(serverPaper.portfolio),
    hasLocalPaper: Boolean(localPaper.sandbox),
  });
  const capitalTone = authority === "OBSERVED" ? "pos" as const : authority === "NONE" ? "warn" as const : "info" as const;

  const rows = [
    { label: "Frontend", value: `${release.release} · ${release.gitSha}`, detail: release.environment, tone: "pos" as const, Icon: GitCommitHorizontal },
    { label: "Supabase env", value: release.supabaseConfigured ? "CONFIGURED" : "MISSING", detail: release.supabaseConfigured ? "publishable browser contract present" : "VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY missing", tone: release.supabaseConfigured ? "pos" as const : "neg" as const, Icon: Database },
    { label: "DB / read models", value: dbTransport, detail: `${runtime.transportReason} · ${runtime.error ?? "no transport error"}`, tone: dbTransport === "LIVE" ? "pos" as const : "neg" as const, Icon: Server },
    { label: "Intelligence worker", value: worker, detail: `${runtime.reasonCode} · ${runtime.current?.worker_id ?? "no fresh heartbeat"}`, tone: worker === "LIVE" ? "pos" as const : worker === "DEGRADED" ? "warn" as const : "neg" as const, Icon: Radio },
    { label: "Capital authority", value: authority, detail: `${capitalAuthorityReason(authority)}${authority === "OBSERVED" ? ` · ${portfolio.liveVenues} live venue(s)` : " · simulated capital never satisfies observed-equity gates"}`, tone: capitalTone, Icon: ShieldAlert },
  ];

  return (
    <div className="space-y-4">
      <Panel title={ru ? "System Status / Release" : "System Status / Release"} subtitle={ru ? "Что реально работает в этой сборке — без догадок по WAITING и прочеркам" : "What is actually alive in this build — no guessing from WAITING states"}>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
          {rows.map(({ label, value, detail, tone, Icon }) => (
            <div key={label} className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <div className="flex items-center justify-between gap-2"><span className="label-xs">{label}</span><Icon className="size-3.5 text-primary"/></div>
              <div className="mt-3"><Tag tone={tone}>{value}</Tag></div>
              <p className="mt-2 break-words text-[10px] leading-4 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </div>
        {runtime.reasonCode !== "RUNTIME_HEALTHY" && (
          <div className="mt-3 rounded-xl border border-neg/20 bg-neg/[.025] p-3 text-xs leading-5 text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2"><Tag tone="neg">{runtime.reasonCode}</Tag><span className="font-semibold text-foreground">{runtimeDiagnostic.title}</span></div>
            <p className="mt-2">{runtimeDiagnostic.explanation}</p>
            <p className="mt-1"><span className="font-semibold text-foreground">{ru ? "Следующий шаг: " : "Next action: "}</span>{runtimeDiagnostic.action}</p>
          </div>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Stat label="Release" value={release.release}/>
          <Stat label="Git SHA" value={release.gitSha}/>
          <Stat label="Built at" value={release.builtAt ? new Date(release.builtAt).toLocaleString() : "not embedded"}/>
        </div>
      </Panel>

      <Panel
        title={ru ? "Здоровье данных" : "Dataset Health"}
        subtitle={ru ? "Свежесть и доступность каждого канонического слоя данных — из persisted evidence, а не из UI-догадок" : "Freshness and availability of each canonical dataset from persisted evidence, not UI inference"}
      >
        {dataHealth.transport !== "LIVE" ? (
          <div className="rounded-xl border border-hairline bg-[#09090b] p-4 text-xs leading-5 text-muted-foreground">
            <div className="flex items-center gap-2"><Tag tone={dataHealth.transport === "CONNECTING" ? "info" : "neg"}>{dataHealth.transport}</Tag><span className="font-semibold text-foreground">veto_data_health_latest</span></div>
            <p className="mt-2">{dataHealth.error ?? (ru ? "Read model пока не вернул dataset health." : "The read model has not returned dataset health yet.")}</p>
          </div>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
            {dataHealth.datasets.map((dataset) => {
              const instruments = dataset.rows.map((row) => `${row.instrument_id} ${row.effectiveStatus}`).join(" · ");
              const detail = dataset.rows.find((row) => row.detail)?.detail;
              const sourceCount = new Set(dataset.rows.map((row) => row.source)).size;
              return (
                <div key={dataset.dataset} className="rounded-xl border border-hairline bg-[#09090b] p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="label-xs uppercase">{dataset.dataset}</span>
                    <Tag tone={dataHealthTone(dataset.status)}>{dataset.status}</Tag>
                  </div>
                  <p className="mt-3 font-mono text-[10px] leading-4 text-foreground/80">{dataset.liveCount}/{dataset.totalCount} LIVE</p>
                  <p className="mt-2 break-words text-[10px] leading-4 text-muted-foreground">{instruments}</p>
                  {detail ? <p className="mt-2 break-words text-[10px] leading-4 text-muted-foreground">{detail}</p> : null}
                  <p className="mt-2 text-[9px] uppercase tracking-[.08em] text-muted-foreground/70">{sourceCount} source{sourceCount === 1 ? "" : "s"}</p>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <ReleaseReadinessPanel />
    </div>
  );
}
