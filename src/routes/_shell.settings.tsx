import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Database, KeyRound, LockKeyhole, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { loadRiskRules } from "@/domain/risk-rules";
import { LIVE_EXECUTION_ENABLED } from "@/security/credential-boundary";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/settings")({
  head: () => ({ meta: [
    { title: "Settings & Security — VETO" },
    { name: "description", content: "VETO workspace, risk policy, account data boundaries and security settings." },
    { property: "og:title", content: "Settings & Security — VETO" },
  ]}),
  component: SettingsPage,
});

function SettingsPage() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const state = useConsolidatedAccounts();
  const rules = loadRiskRules();
  const activeRules = rules.filter((rule) => rule.enabled);
  const blockingRules = activeRules.filter((rule) => rule.mode === "BLOCK");
  const venueRows = ["hyperliquid", "binance", "bybit", "okx"].map((venue) => {
    const account = state.accounts.find((account) => account.venue === venue);
    const server = state.serverAccounts.find((row) => row.venue === venue);
    return { venue, live: Boolean(account), configured: venue === "hyperliquid" ? state.hyper.valid : Boolean(server?.configured), error: venue === "hyperliquid" ? state.hyper.error : server?.error };
  });

  return <div className="veto-settings-workspace space-y-4">
    <section className="veto-settings-hero relative overflow-hidden rounded-[1.7rem] border border-hairline p-5 md:p-7"><div className="relative grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end"><div><div className="veto-eyebrow">VETO / SETTINGS & SECURITY</div><h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">{ru?"Контроль важнее удобства, когда речь идёт о капитале.":"Control matters more than convenience when capital is involved."}</h1><p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">{ru?"Здесь видно, что реально подключено, какие ограничения активны и какие права система принципиально не принимает.":"See what is actually connected, which constraints are active, and which permissions the system refuses by design."}</p><div className="mt-6 flex gap-2"><Tag tone="pos">READ-ONLY FIRST</Tag><Tag tone={LIVE_EXECUTION_ENABLED?"warn":"pos"}>{LIVE_EXECUTION_ENABLED?"LIVE EXECUTION ON":"LIVE EXECUTION LOCKED"}</Tag></div></div><div className="veto-security-boundary rounded-2xl border border-white/[.08] p-5"><div className="flex items-center justify-between"><span className="veto-eyebrow">SECURITY BOUNDARY</span><ShieldCheck className="size-4 text-pos"/></div><div className="mt-6 text-3xl font-semibold tracking-[-.04em]">Read-only by architecture.</div><p className="mt-3 text-xs leading-5 text-muted-foreground">Raw secrets stay server-side. Withdrawal permissions are rejected. Live execution remains behind a separate control plane.</p></div></div></section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Panel bodyClassName="p-4"><Stat label={ru?"Live accounts":"Live accounts"} value={`${state.liveVenues}/4`} /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Настроено":"Configured"} value={`${state.configuredVenues}/4`} /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Активные правила":"Active rules"} value={activeRules.length} /></Panel>
      <Panel bodyClassName="p-4"><Stat label="BLOCK rules" value={blockingRules.length} tone={blockingRules.length?"text-neg":"text-pos"}/></Panel>
    </section>

    <section className="grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
      <Panel title={ru?"Data connections":"Data connections"} subtitle={ru?"Что VETO реально видит сейчас":"What VETO can actually observe right now"}><div className="grid gap-2 sm:grid-cols-2">{venueRows.map((row)=><div key={row.venue} className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><Database className="size-4 text-primary"/><span className="text-sm font-semibold capitalize">{row.venue}</span></div><Tag tone={row.live?"pos":row.configured?"warn":"neutral"}>{row.live?"LIVE":row.configured?"DEGRADED":"NOT CONFIGURED"}</Tag></div>{row.error&&<p className="mt-2 text-[10px] leading-4 text-muted-foreground">{row.error}</p>}</div>)}</div><Link to="/connections" className="mt-4 inline-flex items-center gap-1 text-xs text-primary hover:underline">Connector Control Plane <ArrowUpRight className="size-3"/></Link></Panel>
      <Panel title={ru?"Risk policy":"Risk policy"} subtitle={ru?"Персональные ограничения применяются до paper approval":"Personal constraints are evaluated before paper approval"}><div className="space-y-2">{activeRules.map(rule=><div key={rule.key} className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs"><span>{rule.key}</span><div className="flex items-center gap-2"><span className="num text-muted-foreground">{rule.value}</span><Tag tone={rule.mode==="BLOCK"?"neg":rule.mode==="CONFIRM"?"warn":"info"}>{rule.mode}</Tag></div></div>)}</div><Link to="/automations" className="mt-4 inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2"><SlidersHorizontal className="size-3"/>{ru?"Изменить Risk Policy":"Edit Risk Policy"}</Link></Panel>
    </section>

    <section className="grid gap-3 lg:grid-cols-3">
      <Panel title={ru?"Секреты":"Credentials"}><div className="grid size-10 place-items-center rounded-xl border border-pos/20 bg-pos/[.04] text-pos"><KeyRound className="size-4"/></div><div className="mt-3 text-sm font-semibold">{ru?"Только server-side":"Server-side only"}</div><p className="mt-2 text-xs leading-5 text-muted-foreground">{ru?"Binance, Bybit и OKX ключи читаются из server environment. React не получает raw API secrets.":"Binance, Bybit and OKX credentials are read from the server environment. React never receives raw API secrets."}</p></Panel>
      <Panel title={ru?"Запрещённые права":"Forbidden permissions"}><div className="grid size-10 place-items-center rounded-xl border border-neg/20 bg-neg/[.04] text-neg"><LockKeyhole className="size-4"/></div><div className="mt-3 text-sm font-semibold">{ru?"Withdrawal — никогда":"Withdrawal — never"}</div><p className="mt-2 text-xs leading-5 text-muted-foreground">{ru?"VETO архитектурно не принимает withdrawal permissions. Live trading feature gate также выключен.":"VETO refuses withdrawal permissions by architecture. The live-trading feature gate is also disabled."}</p></Panel>
      <Panel title={ru?"Клиентское хранение":"Browser storage"}><div className="grid size-10 place-items-center rounded-xl border border-info/20 bg-info/[.04] text-info"><ShieldCheck className="size-4"/></div><div className="mt-3 text-sm font-semibold">{ru?"Без raw secrets":"No raw secrets"}</div><p className="mt-2 text-xs leading-5 text-muted-foreground">{ru?"В браузере могут храниться публичный Hyperliquid address, risk rules и paper audit data — не API secrets и не seed phrases.":"The browser may store a public Hyperliquid address, risk rules and paper audit data — never API secrets or seed phrases."}</p></Panel>
    </section>

    <Panel title={ru?"Production readiness":"Production readiness"} subtitle={ru?"Что требуется перед любым controlled live execution":"What must exist before any controlled live execution"}><div className="grid gap-2 md:grid-cols-4">{[["01",ru?"KMS-backed credential vault":"KMS-backed credential vault"],["02",ru?"Venue-specific reconciliation tests":"Venue-specific reconciliation tests"],["03",ru?"Idempotent order lifecycle":"Idempotent order lifecycle"],["04",ru?"Explicit live feature gate":"Explicit live feature gate"]].map(([n,label])=><div key={n} className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="num text-xs text-primary">{n}</div><div className="mt-2 text-xs font-semibold">{label}</div></div>)}</div></Panel>
  </div>;
}