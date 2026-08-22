import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, CircleAlert, Database, MousePointerClick, RefreshCw, Trash2 } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { clearLocalProductEvents, productAnalyticsEndpointConfigured, readLocalProductEvents, type ProductEvent, type ProductEventName } from "@/lib/product-analytics";

export const Route = createFileRoute("/_shell/growth")({
  head: () => ({ meta: [
    { title: "Growth Funnel — VETO" },
    { name: "description", content: "Local conversion diagnostics for the VETO buyer funnel." },
  ]}),
  component: GrowthDashboard,
});

const FUNNEL: { name: ProductEventName; label: string }[] = [
  { name: "page_view", label: "Home / public entry" },
  { name: "view_why_veto", label: "Why VETO" },
  { name: "view_pricing", label: "Pricing" },
  { name: "signup_start", label: "Signup started" },
  { name: "signup_complete", label: "Signup completed" },
  { name: "policy_complete", label: "Risk policy completed" },
  { name: "first_decision_start", label: "First decision started" },
];

function GrowthDashboard() {
  const [revision, setRevision] = useState(0);
  const events = useMemo(() => readLocalProductEvents(), [revision]);
  const sessions = useMemo(() => new Set(events.map((e) => e.sessionId)), [events]);
  const counts = useMemo(() => Object.fromEntries(FUNNEL.map((step) => [step.name, uniqueSessions(events, step.name)])), [events]);
  const first = counts.page_view || Math.max(1, sessions.size);
  const final = counts.first_decision_start || 0;
  const conversion = first ? (final / first) * 100 : 0;
  const configured = productAnalyticsEndpointConfigured();
  const recent = [...events].sort((a,b)=>b.timestamp.localeCompare(a.timestamp)).slice(0,30);

  return <div className="space-y-4">
    <section className="veto-command-hero p-5 md:p-7">
      <div className="relative z-[1] grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end">
        <div>
          <div className="veto-eyebrow">VETO / GROWTH INTELLIGENCE</div>
          <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">See where interest becomes a decision — and where it dies.</h1>
          <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">This dashboard is deliberately honest: without a server collector it shows only local browser diagnostics. Aggregate customer analytics should come from the configured analytics endpoint.</p>
          <div className="mt-6 flex flex-wrap gap-2"><Tag tone={configured?"pos":"warn"}>{configured?"COLLECTOR CONFIGURED":"LOCAL DIAGNOSTIC"}</Tag><Tag tone="info">{events.length} EVENTS</Tag><Tag tone="neutral">{sessions.size} LOCAL SESSIONS</Tag></div>
        </div>
        <div className="veto-glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between"><span className="veto-eyebrow">FUNNEL HEALTH</span><BarChart3 className="size-4 text-primary"/></div>
          <div className="mt-6"><div className="num text-5xl font-semibold">{conversion.toFixed(1)}%</div><div className="mt-1 text-xs text-muted-foreground">entry → first decision</div></div>
          <div className="mt-5 grid grid-cols-2 gap-3"><Stat label="Sessions" value={sessions.size}/><Stat label="First decisions" value={final}/></div>
        </div>
      </div>
    </section>

    <section className="grid gap-3 xl:grid-cols-7">
      {FUNNEL.map((step,index)=>{
        const value = counts[step.name] || 0;
        const previous = index === 0 ? value : counts[FUNNEL[index-1]!.name] || 0;
        const stepRate = previous ? (value/previous)*100 : 0;
        return <Panel key={step.name} bodyClassName="p-4"><div className="label-xs">0{index+1}</div><div className="mt-3 text-xs font-semibold">{step.label}</div><div className="num mt-4 text-3xl font-semibold">{value}</div><div className="mt-1 text-[10px] text-muted-foreground">{index===0?"local sessions":`${stepRate.toFixed(0)}% of previous`}</div></Panel>;
      })}
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.12fr_.88fr]">
      <Panel title="Funnel diagnostics" subtitle="Session-level local evidence only" action={<MousePointerClick className="size-4 text-primary"/>}>
        <div className="space-y-3">{FUNNEL.map((step,index)=>{
          const value=counts[step.name]||0, max=Math.max(1, first), pct=(value/max)*100;
          return <div key={step.name}><div className="flex items-center justify-between gap-3 text-xs"><span>{step.label}</span><span className="num text-muted-foreground">{value}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-primary/75" style={{width:`${Math.max(value?3:0,pct)}%`}}/></div></div>;
        })}</div>
      </Panel>
      <Panel title="Instrumentation state" subtitle="What this dashboard can and cannot claim" action={<Database className="size-4 text-info"/>}>
        <div className="space-y-3 text-xs leading-5 text-muted-foreground">
          <div className="rounded-xl border border-white/[.07] bg-black/15 p-4"><div className="font-semibold text-foreground">Local persistence</div><p className="mt-1">Up to 500 recent events are retained in this browser for QA and funnel debugging.</p></div>
          <div className={`rounded-xl border p-4 ${configured?"border-pos/20 bg-pos/[.035]":"border-warn/20 bg-warn/[.03]"}`}><div className="flex items-center gap-2 font-semibold text-foreground">{configured?"Collector delivery enabled":"Aggregate analytics not configured"}</div><p className="mt-1">{configured?"Events are also delivered to VITE_PRODUCT_ANALYTICS_ENDPOINT.":"Do not interpret local counts as total users. Configure a collector before making business decisions from conversion rates."}</p></div>
        </div>
      </Panel>
    </section>

    <Panel title="Recent event tape" subtitle="Latest local product events" bodyClassName="p-0" action={<div className="flex gap-2"><button onClick={()=>setRevision(v=>v+1)} className="grid size-8 place-items-center rounded-lg border border-white/[.08]" title="Refresh"><RefreshCw className="size-3.5"/></button><button onClick={()=>{clearLocalProductEvents();setRevision(v=>v+1)}} className="grid size-8 place-items-center rounded-lg border border-neg/20 text-neg" title="Clear local diagnostics"><Trash2 className="size-3.5"/></button></div>}>
      {recent.length?<div className="overflow-x-auto"><table className="w-full min-w-[860px] text-xs"><thead className="border-b border-hairline text-left text-muted-foreground"><tr><th className="px-4 py-3">Time</th><th>Event</th><th>Path</th><th>Session</th><th>Properties</th></tr></thead><tbody>{recent.map((event,index)=><EventRow key={`${event.timestamp}-${index}`} event={event}/>)}</tbody></table></div>:<div className="p-8 text-center"><CircleAlert className="mx-auto size-5 text-muted-foreground"/><div className="mt-3 text-sm font-semibold">No local funnel events yet</div><p className="mt-2 text-xs text-muted-foreground">Visit the public funnel or run onboarding to populate diagnostics.</p></div>}
    </Panel>
  </div>;
}

function uniqueSessions(events: ProductEvent[], name: ProductEventName) {
  if (name === "page_view") return new Set(events.filter(e=>e.name==="page_view" && e.path==="/").map(e=>e.sessionId)).size;
  return new Set(events.filter(e=>e.name===name).map(e=>e.sessionId)).size;
}

function EventRow({event}:{event:ProductEvent}) {
  return <tr className="border-b border-hairline/70"><td className="px-4 py-3 num text-muted-foreground">{new Date(event.timestamp).toLocaleString()}</td><td className="font-semibold">{event.name}</td><td>{event.path}</td><td className="num text-muted-foreground">{event.sessionId.slice(0,8)}</td><td className="max-w-[320px] truncate text-muted-foreground">{JSON.stringify(event.properties)}</td></tr>;
}