import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, BellRing, DatabaseZap, ShieldAlert } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { aggregateAssetExposure, simulateVenueOutages } from "@/domain/cross-venue-risk";
import { buildObservedAlerts } from "@/domain/observed-alerts";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/alerts")({
  head: () => ({ meta: [
    { title: "Observed Alerts — VETO" },
    { name: "description", content: "Observed portfolio, infrastructure, routing and ledger alerts inside VETO." },
    { property: "og:title", content: "Observed Alerts — VETO" },
  ]}),
  component: AlertsPage,
});

const TONE = { info: "info", warn: "warn", critical: "neg" } as const;

function AlertsPage() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const state = useConsolidatedLedger();
  const routing = useVenueComparison("BTC");
  const assets = aggregateAssetExposure(state.accounts);
  const outages = simulateVenueOutages(state.accounts);
  const alerts = buildObservedAlerts({ risk: state.risk, assets, outages, routing: routing.routing, ledger: state.summary, ru });
  const critical = alerts.filter((a) => a.severity === "critical").length;
  const warnings = alerts.filter((a) => a.severity === "warn").length;
  const info = alerts.filter((a) => a.severity === "info").length;

  return <div className="space-y-3">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#08090b] p-5"><div className="absolute -right-20 -top-32 size-72 rounded-full border border-primary/10"/><div className="relative flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">VETO / OBSERVED ALERTS</div><h1 className="mt-2 text-2xl font-semibold">{ru?"Не уведомления ради шума. Только ограничения, меняющие решение.":"Not notifications for noise. Only constraints that can change a decision."}</h1><p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"Alerts формируются из реального consolidated portfolio, venue concentration, routing health и ledger — без demo feed.":"Alerts are generated from the consolidated portfolio, venue concentration, routing health and ledger — no demo feed."}</p></div><div className="flex gap-2"><Tag tone={critical?"neg":warnings?"warn":"pos"}>{critical?"ACTION REQUIRED":warnings?"REVIEW":"CLEAR"}</Tag><Tag tone={state.liveVenues>0?"pos":"neutral"}>{state.liveVenues}/4 LIVE</Tag></div></div></section>

    <section className="grid grid-cols-3 gap-3">
      <Panel bodyClassName="p-4"><Stat label={ru?"Критические":"Critical"} value={critical} tone="text-neg" /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Предупреждения":"Warnings"} value={warnings} tone="text-warn" /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Информационные":"Informational"} value={info} tone="text-info" /></Panel>
    </section>

    <section className="grid gap-3 lg:grid-cols-[1.35fr_.65fr]">
      <Panel title={ru?"VETO alert feed":"VETO alert feed"} subtitle={ru?"Что произошло → почему важно → что проверить":"What happened → why it matters → what to review"} bodyClassName="p-0"><ul className="divide-y divide-hairline">{alerts.map((a)=><li key={a.id} className="px-4 py-4"><div className="flex flex-wrap items-center gap-2"><Tag tone={TONE[a.severity]}>{a.severity}</Tag><Tag tone="neutral">{a.source}</Tag><span className="text-sm font-semibold">{a.title}</span></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{a.reason}</p><div className="mt-2 rounded-lg border border-hairline bg-[#09090b] px-3 py-2 text-xs"><span className="text-muted-foreground">{ru?"Review: ":"Review: "}</span>{a.action}</div></li>)}</ul></Panel>
      <div className="space-y-3"><Panel title={ru?"Alert sources":"Alert sources"}><div className="space-y-3">{[[ShieldAlert,ru?"Портфель":"Portfolio",`${state.risk.riskLevel} · ${state.risk.marginUtilizationPct.toFixed(1)}% margin`],[DatabaseZap,ru?"Инфраструктура":"Infrastructure",`${outages[0]?.trappedExposurePct.toFixed(1)??"0.0"}% max outage concentration`],[BellRing,ru?"Маршрутизация":"Routing",routing.routing.degraded?"DEGRADED":"READY"]].map(([Icon,label,value],i)=><div key={String(label)} className="flex items-center gap-3 rounded-xl border border-hairline bg-[#09090b] p-3"><span className="grid size-9 place-items-center rounded-lg border border-hairline"><Icon className={`size-4 ${i===0?"text-warn":i===1?"text-info":"text-primary"}`}/></span><div><div className="text-xs font-semibold">{String(label)}</div><div className="num mt-0.5 text-[11px] text-muted-foreground">{String(value)}</div></div></div>)}</div></Panel><Panel title={ru?"Быстрые действия":"Review paths"}><div className="space-y-2"><Link to="/risk" className="flex items-center justify-between rounded-xl border border-hairline px-3 py-2.5 text-xs hover:bg-surface-2"><span>{ru?"Risk Gate":"Risk Gate"}</span><ArrowUpRight className="size-3"/></Link><Link to="/portfolio" className="flex items-center justify-between rounded-xl border border-hairline px-3 py-2.5 text-xs hover:bg-surface-2"><span>{ru?"Cross-venue Portfolio":"Cross-venue Portfolio"}</span><ArrowUpRight className="size-3"/></Link><Link to="/connections" className="flex items-center justify-between rounded-xl border border-hairline px-3 py-2.5 text-xs hover:bg-surface-2"><span>Connector Control Plane</span><ArrowUpRight className="size-3"/></Link></div></Panel></div>
    </section>
  </div>;
}
