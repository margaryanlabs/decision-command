import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Building2, Clock3, ShieldAlert, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { RestrictedWorkspaceState } from "@/components/shared/restricted-workspace-state";
import { type OperatorAccount, useOperatorToday } from "@/data/operator/use-operator-today";

export const Route = createFileRoute("/_shell/operator-today")({
  head: () => ({ meta: [{ title: "VETO Today — Enterprise Operator Command" }] }),
  component: OperatorTodayPage,
});

const queueTone = (queue: OperatorAccount["operator_queue"]) =>
  queue === "CRITICAL_TODAY" || queue === "SLA_BREACH" ? "neg" :
  queue === "AT_RISK" || queue === "RENEWAL_DUE" ? "warn" :
  queue === "EXPANSION_READY" || queue === "RENEWAL_READY" ? "pos" : "info";

const money = (v: number | null) => v == null ? "—" : `$${Math.round(v).toLocaleString()}`;
const pct = (v: number | null) => v == null ? "—" : `${Math.round(v * 100)}%`;
const bps = (v: number | null) => v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(1)} bps`;

function OperatorTodayPage() {
  const { data, loading, error } = useOperatorToday();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = data?.accounts ?? [];
  const selected = useMemo(() => rows.find((x) => x.contract_id === selectedId) ?? rows[0] ?? null, [rows, selectedId]);
  const s = data?.summary ?? {};

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading operator queue…</div>;
  if (error) return <div className="p-6"><RestrictedWorkspaceState title="Operator workspace unavailable" message="This account is not enabled for cross-client enterprise operations. Operator membership is explicit and deny-by-default." error={error} /></div>;

  return <div className="veto-operator-workspace veto-operator-today space-y-4">
    <section className="rounded-[1.7rem] border border-hairline bg-surface p-5 md:p-7">
      <div className="veto-eyebrow">VETO / ENTERPRISE OPERATIONS / TODAY</div>
      <div className="mt-4 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div><h1 className="veto-section-title text-4xl font-semibold md:text-5xl">What needs attention today.</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">Cross-client command queue ordered by health, SLA, renewal and verified value evidence. Advisory only — no contract or entitlement mutations happen from this workspace.</p></div>
        <Tag tone={(s["critical_today"] ?? 0) > 0 ? "neg" : "pos"}>{s["critical_today"] ?? 0} CRITICAL TODAY</Tag>
      </div>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Panel bodyClassName="p-4"><Stat label="Critical today" value={s["critical_today"] ?? 0} tone={(s["critical_today"] ?? 0) ? "text-neg" : undefined}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="SLA breach" value={s["sla_breach"] ?? 0} tone={(s["sla_breach"] ?? 0) ? "text-neg" : undefined}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="At risk" value={s["at_risk"] ?? 0} tone={(s["at_risk"] ?? 0) ? "text-warn" : undefined}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Renewal due" value={s["renewal_due"] ?? 0}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Expansion ready" value={s["expansion_ready"] ?? 0} tone={(s["expansion_ready"] ?? 0) ? "text-pos" : undefined}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Monitor" value={s["monitor"] ?? 0}/></Panel>
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
      <Panel title="Account queue" bodyClassName="p-0">
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-xs"><thead><tr><th>Priority</th><th>Account</th><th>Queue</th><th>Health</th><th>SLA</th><th>Renewal</th><th>ARR</th></tr></thead><tbody>
          {rows.length ? rows.map((row) => <tr key={row.contract_id} onClick={() => setSelectedId(row.contract_id)} className="cursor-pointer border-t border-hairline hover:bg-white/[.03]"><td className="p-3 num font-semibold">{row.operator_priority}</td><td><a href={`/operator-account/${row.contract_id}`} onClick={(event)=>event.stopPropagation()} className="font-medium hover:text-primary">{row.organization_name}</a><div className="text-muted-foreground">{row.contract_status}</div></td><td><Tag tone={queueTone(row.operator_queue)}>{row.operator_queue.replaceAll("_", " ")}</Tag></td><td>{row.health_state ? <Tag tone={row.health_state === "CRITICAL" ? "neg" : row.health_state === "AT_RISK" || row.health_state === "WATCH" ? "warn" : "pos"}>{row.health_state}</Tag> : "—"}</td><td>{row.sla_state ? <Tag tone={row.sla_state === "BREACH" ? "neg" : row.sla_state === "AT_RISK" ? "warn" : "pos"}>{row.sla_state}</Tag> : "—"}</td><td>{row.renewal_state ?? "—"}</td><td className="num">{money(row.annual_price_usd)}</td></tr>) : <tr><td colSpan={7} className="p-6 text-muted-foreground">No enterprise accounts in the operator queue.</td></tr>}
        </tbody></table></div>
      </Panel>

      <Panel title={selected ? selected.organization_name : "Account drill-down"} action={<Building2 className="size-4 text-primary"/>}>
        {selected ? <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3"><Stat label="Operator priority" value={selected.operator_priority}/><Stat label="Annual contract" value={money(selected.annual_price_usd)}/><Stat label="Verified 24h" value={selected.verified_24h_outcomes ?? "—"}/><Stat label="Net edge" value={bps(selected.mean_realized_net_edge_bps)}/></div>
          <div className="rounded-xl border border-hairline bg-[#09090b] p-4"><div className="flex items-center gap-2"><ShieldAlert className="size-4 text-warn"/><span className="label-xs">WHY NOW</span></div><p className="mt-3 text-sm">{selected.recommended_operator_action ?? selected.health_reasons?.[0] ?? selected.renewal_reasons?.[0] ?? "Continue monitoring."}</p></div>
          <div className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl border border-hairline p-3"><div className="label-xs">VALUE EVIDENCE</div><div className="mt-2 text-xs text-muted-foreground">Positive net edge {pct(selected.positive_net_edge_rate)}</div><div className="mt-1 text-xs text-muted-foreground">True VETO {selected.true_veto_count ?? "—"} · False VETO {selected.false_veto_count ?? "—"}</div></div><div className="rounded-xl border border-hairline p-3"><div className="label-xs">CONTRACT</div><div className="mt-2 text-xs text-muted-foreground">Renewal {selected.renewal_due_at ? new Date(selected.renewal_due_at).toLocaleDateString() : "—"}</div><div className="mt-1 text-xs text-muted-foreground">State {selected.renewal_state ?? "—"}</div></div></div>
          {(selected.breached_metrics?.length ?? 0) > 0 && <div className="rounded-xl border border-neg/20 bg-neg/5 p-3"><div className="flex items-center gap-2 text-neg"><AlertTriangle className="size-4"/><span className="text-xs font-semibold">SLA BREACH</span></div><div className="mt-2 text-xs text-muted-foreground">{selected.breached_metrics?.join(", ")}</div></div>}
          {(selected.expansion_candidates?.length ?? 0) > 0 && <div className="rounded-xl border border-pos/20 bg-pos/5 p-3"><div className="flex items-center gap-2 text-pos"><TrendingUp className="size-4"/><span className="text-xs font-semibold">EXPANSION CANDIDATES</span></div><div className="mt-2 text-xs text-muted-foreground">{selected.expansion_candidates?.join(", ")}</div></div>}
          <a href={`/operator-account/${selected.contract_id}`} className="inline-flex rounded-lg border border-hairline px-3 py-2 text-xs font-semibold hover:bg-white/[.04]">Open Account 360</a>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Clock3 className="size-3"/>Read-only operator surface. Human review required for every commercial action.</div>
        </div> : <p className="text-sm text-muted-foreground">Select an account from the queue.</p>}
      </Panel>
    </section>
  </div>;
}
