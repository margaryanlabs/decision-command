import { Database, GitCommitHorizontal, Radio, Server, ShieldAlert } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { usePaperSandbox } from "@/data/account/use-paper-sandbox";
import { useServerPaperPortfolio } from "@/data/account/use-server-paper-portfolio";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { capitalAuthorityReason, resolveCapitalAuthority } from "@/domain/capital-authority";
import { getReleaseMeta } from "@/lib/release-meta";
import { useI18n } from "@/lib/i18n";

export function SystemStatusPanel() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const release = getReleaseMeta();
  const runtime = useRuntimeHealth();
  const portfolio = useConsolidatedAccounts();
  const localPaper = usePaperSandbox();
  const serverPaper = useServerPaperPortfolio();
  const worker = runtime.effective;
  const dbTransport = runtime.transport;
  const authority = resolveCapitalAuthority({
    observedAccountCount: portfolio.accounts.length,
    hasServerPaper: Boolean(serverPaper.portfolio),
    hasLocalPaper: Boolean(localPaper.sandbox),
  });
  const capitalTone = authority === "OBSERVED" ? "pos" as const : authority === "NONE" ? "warn" as const : "info" as const;

  const rows = [
    { label: "Frontend", value: `${release.release} · ${release.gitSha}`, detail: release.environment, tone: "pos" as const, Icon: GitCommitHorizontal },
    { label: "Supabase env", value: release.supabaseConfigured ? "CONFIGURED" : "MISSING", detail: release.supabaseConfigured ? "publishable browser contract present" : "public mode only until env is configured", tone: release.supabaseConfigured ? "pos" as const : "neg" as const, Icon: Database },
    { label: "DB / read models", value: dbTransport, detail: dbTransport === "LIVE" ? "REST read model reachable" : "runtime read model unavailable", tone: dbTransport === "LIVE" ? "pos" as const : "neg" as const, Icon: Server },
    { label: "Intelligence worker", value: worker, detail: runtime.current?.worker_id ?? "no fresh heartbeat", tone: worker === "LIVE" ? "pos" as const : worker === "DEGRADED" ? "warn" as const : "neg" as const, Icon: Radio },
    { label: "Capital authority", value: authority, detail: `${capitalAuthorityReason(authority)}${authority === "OBSERVED" ? ` · ${portfolio.liveVenues} live venue(s)` : " · simulated capital never satisfies observed-equity gates"}`, tone: capitalTone, Icon: ShieldAlert },
  ];

  return (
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
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Stat label="Release" value={release.release}/>
        <Stat label="Git SHA" value={release.gitSha}/>
        <Stat label="Built at" value={release.builtAt ? new Date(release.builtAt).toLocaleString() : "not embedded"}/>
      </div>
    </Panel>
  );
}
