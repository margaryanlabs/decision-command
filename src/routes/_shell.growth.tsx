import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BarChart3, CircleAlert, Database, MousePointerClick, RefreshCw, Trash2 } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { clearLocalProductEvents, getProductAnalyticsEndpoint, productAnalyticsEndpointConfigured, readLocalProductEvents, type ProductEvent, type ProductEventName } from "@/lib/product-analytics";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/_shell/growth")({
  head: () => ({ meta: [
    { title: "Growth Funnel — VETO" },
    { name: "description", content: "Conversion diagnostics for the VETO buyer funnel." },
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

type AggregateRow = {
  day: string;
  home_views: number;
  buyer_proof_views: number;
  signup_starts: number;
  signup_completes: number;
  policy_completes: number;
  first_decision_starts: number;
  sessions: number;
};

type AggregateState =
  | { status: "idle" | "loading" | "unavailable"; rows: AggregateRow[] }
  | { status: "ready"; rows: AggregateRow[] };

function GrowthDashboard() {
  const [revision, setRevision] = useState(0);
  const [aggregate, setAggregate] = useState<AggregateState>({ status: "idle", rows: [] });
  const events = useMemo(() => readLocalProductEvents(), [revision]);
  const sessions = useMemo(() => new Set(events.map((e) => e.sessionId)), [events]);
  const counts = useMemo(() => Object.fromEntries(FUNNEL.map((step) => [step.name, uniqueSessions(events, step.name)])), [events]);
  const first = counts.page_view || Math.max(1, sessions.size);
  const final = counts.first_decision_start || 0;
  const localConversion = first ? (final / first) * 100 : 0;
  const configured = productAnalyticsEndpointConfigured();
  const recent = [...events].sort((a,b)=>b.timestamp.localeCompare(a.timestamp)).slice(0,30);

  useEffect(() => {
    if (!configured || !supabase) {
      setAggregate({ status: "unavailable", rows: [] });
      return;
    }
    let cancelled = false;
    setAggregate((value) => ({ status: "loading", rows: value.rows }));
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("auth_required");
        const endpoint = getProductAnalyticsEndpoint();
        const response = await fetch(`${endpoint}${endpoint.includes("?") ? "&" : "?"}days=30`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`aggregate_${response.status}`);
        const payload = await response.json() as { rows?: AggregateRow[] };
        if (!cancelled) setAggregate({ status: "ready", rows: Array.isArray(payload.rows) ? payload.rows : [] });
      } catch {
        if (!cancelled) setAggregate({ status: "unavailable", rows: [] });
      }
    })();
    return () => { cancelled = true; };
  }, [configured, revision]);

  const totals = useMemo(() => aggregate.rows.reduce((acc, row) => ({
    home: acc.home + Number(row.home_views || 0),
    proof: acc.proof + Number(row.buyer_proof_views || 0),
    signup: acc.signup + Number(row.signup_starts || 0),
    signupComplete: acc.signupComplete + Number(row.signup_completes || 0),
    policy: acc.policy + Number(row.policy_completes || 0),
    decision: acc.decision + Number(row.first_decision_starts || 0),
    sessions: acc.sessions + Number(row.sessions || 0),
  }), { home: 0, proof: 0, signup: 0, signupComplete: 0, policy: 0, decision: 0, sessions: 0 }), [aggregate.rows]);

  const aggregateReady = aggregate.status === "ready" && aggregate.rows.length > 0;
  const primaryConversion = aggregateReady && totals.home ? (totals.decision / totals.home) * 100 : localConversion;

  return <div className="space-y-4">
    <section className="veto-command-hero p-5 md:p-7">
      <div className="relative z-[1] grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end">
        <div>
          <div className="veto-eyebrow">VETO / GROWTH INTELLIGENCE</div>
          <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">See where interest becomes a decision — and where it dies.</h1>
          <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">Aggregate mode uses the private server collector. If that backend is unavailable, VETO falls back to local browser diagnostics and labels the limitation explicitly.</p>
          <div className="mt-6 flex flex-wrap gap-2"><Tag tone={aggregateReady?"pos":configured?"warn":"neutral"}>{aggregateReady?"AGGREGATE / 30D":configured?"COLLECTOR WAITING":"LOCAL DIAGNOSTIC"}</Tag><Tag tone="info">{events.length} LOCAL EVENTS</Tag><Tag tone="neutral">{sessions.size} LOCAL SESSIONS</Tag></div>
        </div>
        <div className="veto-glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between"><span className="veto-eyebrow">FUNNEL HEALTH</span><BarChart3 className="size-4 text-primary"/></div>
          <div className="mt-6"><div className="num text-5xl font-semibold">{primaryConversion.toFixed(1)}%</div><div className="mt-1 text-xs text-muted-foreground">entry → first decision {aggregateReady?"· aggregate 30d":"· local"}</div></div>
          <div className="mt-5 grid grid-cols-2 gap-3"><Stat label={aggregateReady?"30d sessions":"Local sessions"} value={aggregateReady?totals.sessions:sessions.size}/><Stat label="First decisions" value={aggregateReady?totals.decision:final}/></div>
        </div>
      </div>
    </section>

    {aggregateReady ? <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <AggregateCard label="Home views" value={totals.home}/><AggregateCard label="Buyer proof" value={totals.proof}/><AggregateCard label="Signup starts" value={totals.signup}/><AggregateCard label="Signup complete" value={totals.signupComplete}/><AggregateCard label="Policy complete" value={totals.policy}/><AggregateCard label="First decisions" value={totals.decision}/>
    </section> : null}

    <section className="grid gap-3 xl:grid-cols-7">
      {FUNNEL.map((step,index)=>{
        const value = counts[step.name] || 0;
        const previous = index === 0 ? value : counts[FUNNEL[index-1]!.name] || 0;
        const stepRate = previous ? (value/previous)*100 : 0;
        return <Panel key={step.name} bodyClassName="p-4"><div className="label-xs">0{index+1}</div><div className="mt-3 text-xs font-semibold">{step.label}</div><div className="num mt-4 text-3xl font-semibold">{value}</div><div className="mt-1 text-[10px] text-muted-foreground">{index===0?"local sessions":`${stepRate.toFixed(0)}% of previous`}</div></Panel>;
      })}
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.12fr_.88fr]">
      <Panel title="Local funnel diagnostics" subtitle="Session-level browser evidence for QA" action={<MousePointerClick className="size-4 text-primary"/>}>
        <div className="space-y-3">{FUNNEL.map((step)=>{
          const value=counts[step.name]||0, max=Math.max(1, first), pct=(value/max)*100;
          return <div key={step.name}><div className="flex items-center justify-between gap-3 text-xs"><span>{step.label}</span><span className="num text-muted-foreground">{value}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-primary/75" style={{width:`${Math.max(value?3:0,pct)}%`}}/></div></div>;
        })}</div>
      </Panel>
      <Panel title="Instrumentation state" subtitle="What this dashboard can and cannot claim" action={<Database className="size-4 text-info"/>}>
        <div className="space-y-3 text-xs leading-5 text-muted-foreground">
          <div className="rounded-xl border border-white/[.07] bg-black/15 p-4"><div className="font-semibold text-foreground">Local persistence</div><p className="mt-1">Up to 500 recent events are retained in this browser for QA and funnel debugging.</p></div>
          <div className={`rounded-xl border p-4 ${aggregateReady?"border-pos/20 bg-pos/[.035]":configured?"border-warn/20 bg-warn/[.03]":"border-white/[.07] bg-black/15"}`}><div className="font-semibold text-foreground">{aggregateReady?"Aggregate collector live":configured?"Collector configured, aggregate unavailable":"Aggregate analytics not configured"}</div><p className="mt-1">{aggregateReady?"The headline and aggregate cards use authenticated 30-day server data. Raw customer events remain private.":configured?"Events can be delivered, but this session could not obtain an authenticated aggregate snapshot. Local diagnostics remain active.":"Do not interpret local counts as total users. Configure and deploy the server collector before making business decisions from conversion rates."}</p></div>
        </div>
      </Panel>
    </section>

    <Panel title="Recent event tape" subtitle="Latest local product events" bodyClassName="p-0" action={<div className="flex gap-2"><button onClick={()=>setRevision(v=>v+1)} className="grid size-8 place-items-center rounded-lg border border-white/[.08]" title="Refresh"><RefreshCw className="size-3.5"/></button><button onClick={()=>{clearLocalProductEvents();setRevision(v=>v+1)}} className="grid size-8 place-items-center rounded-lg border border-neg/20 text-neg" title="Clear local diagnostics"><Trash2 className="size-3.5"/></button></div>}>
      {recent.length?<div className="overflow-x-auto"><table className="w-full min-w-[860px] text-xs"><thead className="border-b border-hairline text-left text-muted-foreground"><tr><th className="px-4 py-3">Time</th><th>Event</th><th>Path</th><th>Session</th><th>Properties</th></tr></thead><tbody>{recent.map((event,index)=><EventRow key={`${event.timestamp}-${index}`} event={event}/>)}</tbody></table></div>:<div className="p-8 text-center"><CircleAlert className="mx-auto size-5 text-muted-foreground"/><div className="mt-3 text-sm font-semibold">No local funnel events yet</div><p className="mt-2 text-xs text-muted-foreground">Visit the public funnel or run onboarding to populate diagnostics.</p></div>}
    </Panel>
  </div>;
}

function AggregateCard({label,value}:{label:string;value:number}) { return <Panel bodyClassName="p-4"><div className="label-xs">30D AGGREGATE</div><div className="mt-3 text-xs font-semibold">{label}</div><div className="num mt-4 text-3xl font-semibold">{value}</div></Panel>; }

function uniqueSessions(events: ProductEvent[], name: ProductEventName) {
  if (name === "page_view") return new Set(events.filter(e=>e.name==="page_view" && e.path==="/").map(e=>e.sessionId)).size;
  return new Set(events.filter(e=>e.name===name).map(e=>e.sessionId)).size;
}

function EventRow({event}:{event:ProductEvent}) {
  return <tr className="border-b border-hairline/70"><td className="px-4 py-3 num text-muted-foreground">{new Date(event.timestamp).toLocaleString()}</td><td className="font-semibold">{event.name}</td><td>{event.path}</td><td className="num text-muted-foreground">{event.sessionId.slice(0,8)}</td><td className="max-w-[320px] truncate text-muted-foreground">{JSON.stringify(event.properties)}</td></tr>;
}