import { createFileRoute } from "@tanstack/react-router";
import { DatabaseZap, KeyRound, LockKeyhole, Radio, RefreshCw, ShieldCheck, Workflow } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { VENUE_CAPABILITIES } from "@/domain/execution-infra";
import { LIVE_EXECUTION_ENABLED } from "@/security/credential-boundary";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/connections")({
  head: () => ({ meta: [{ title: "VETO — Connector Control Plane" }, { name: "description", content: "Exchange connector capabilities, security boundaries, reconciliation and execution readiness." }] }),
  component: ConnectionsPage,
});

function ConnectionsPage() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const hyper = VENUE_CAPABILITIES.find(v => v.id === "hyperliquid")!;
  return <div className="space-y-4">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
      <div className="absolute right-[-8rem] top-[-10rem] size-80 rounded-full border border-primary/10"/>
      <div className="relative flex flex-wrap items-center justify-between gap-4"><div><div className="veto-kicker">VETO / CONNECTOR CONTROL PLANE</div><h1 className="mt-1 text-2xl font-semibold">{ru?"Подключения без передачи контроля":"Connect data without surrendering control"}</h1><p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"Единый слой для рыночных данных, read-only аккаунтов и будущего execution. Withdrawal permissions никогда не поддерживаются.":"One normalized layer for market data, read-only accounts and future execution. Withdrawal permissions are never supported."}</p></div><Tag tone={LIVE_EXECUTION_ENABLED?"neg":"pos"}>{LIVE_EXECUTION_ENABLED?"LIVE EXECUTION ON":"LIVE EXECUTION LOCKED"}</Tag></div>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Panel bodyClassName="p-4"><Stat label={ru?"Площадки":"Venues"} value={VENUE_CAPABILITIES.length}/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Live market":"Live market"} value="Hyperliquid" tone="text-pos"/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Account read":"Account read"} value="1 / 4" tone="text-info"/></Panel><Panel bodyClassName="p-4"><Stat label={ru?"Live trading":"Live trading"} value="0 / 4" sub={ru?"Feature gate закрыт":"Feature gate locked"} tone="text-warn"/></Panel></section>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{VENUE_CAPABILITIES.map(v=><Panel key={v.id} title={v.label} action={<Tag tone={v.id==="hyperliquid"?"pos":"neutral"}>{v.id==="hyperliquid"?"ACTIVE":"ADAPTER READY"}</Tag>}><div className="space-y-2 text-xs"><div className="flex justify-between"><span className="text-muted-foreground">Market data</span><span>{v.marketData?"YES":"NO"}</span></div><div className="flex justify-between"><span className="text-muted-foreground">Account read</span><span>{v.accountRead?"YES":"NOT WIRED"}</span></div><div className="flex justify-between"><span className="text-muted-foreground">Trading</span><span className="text-warn">LOCKED</span></div><div className="flex justify-between"><span className="text-muted-foreground">Withdrawals</span><span className="text-pos">NEVER</span></div></div></Panel>)}</div>

    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title={ru?"Security boundary":"Security boundary"} subtitle={ru?"Что VETO принципиально не делает":"What VETO deliberately refuses to do"}><div className="space-y-3">{[
        [LockKeyhole,ru?"Raw secrets не сохраняются в localStorage, analytics или logs":"Raw secrets never enter localStorage, analytics or logs"],
        [KeyRound,ru?"Будущий vault возвращает только opaque credential reference":"Future vault returns only an opaque credential reference"],
        [ShieldCheck,ru?"Withdrawal scopes запрещены архитектурно":"Withdrawal scopes are architecturally forbidden"],
        [DatabaseZap,ru?"Trade scope требует account-read для reconciliation":"Trade scope requires account-read for reconciliation"],
      ].map(([Icon,text],i)=><div key={i} className="flex gap-3 rounded-xl border border-hairline bg-[#09090b] p-3"><Icon className="mt-0.5 size-4 shrink-0 text-primary"/><span className="text-xs leading-5">{String(text)}</span></div>)}</div></Panel>
      <Panel title={ru?"Order integrity":"Order integrity"} subtitle={ru?"Как будущий live execution будет защищён":"How future live execution will be protected"}><div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><Workflow className="size-4 text-info"/><div className="mt-3 label-xs">State machine</div><div className="mt-1 text-sm font-semibold">Draft → Review → Submit → Ack → Fill</div></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><RefreshCw className="size-4 text-warn"/><div className="mt-3 label-xs">Reconciliation</div><div className="mt-1 text-sm font-semibold">Local ↔ venue</div></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><Radio className="size-4 text-pos"/><div className="mt-3 label-xs">Idempotency</div><div className="mt-1 text-sm font-semibold">Duplicate-submit protection</div></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><ShieldCheck className="size-4 text-primary"/><div className="mt-3 label-xs">Current mode</div><div className="mt-1 text-sm font-semibold">Paper / read-only</div></div></div></Panel>
    </div>

    <Panel title={ru?"Текущий production path":"Current production path"}><div className="grid gap-2 md:grid-cols-6">{["Market","Decision","Risk Rules","Portfolio Preflight","Paper Submit","Reconcile"].map((x,i)=><div key={x} className="rounded-xl border border-hairline bg-surface-2/40 p-3"><div className="label-xs">0{i+1}</div><div className="mt-2 text-xs font-semibold">{x}</div></div>)}</div><p className="mt-4 text-xs leading-5 text-muted-foreground">{ru?"Live routing включится только после server-side vault, authenticated adapters, venue-specific reconciliation tests и отдельного production feature gate.":"Live routing will only be enabled after a server-side vault, authenticated adapters, venue-specific reconciliation tests and a separate production feature gate."}</p></Panel>
  </div>;
}
