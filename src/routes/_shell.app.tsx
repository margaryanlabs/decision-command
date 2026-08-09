import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowUpRight, DatabaseZap, Radar, ShieldAlert, WalletCards } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { aggregateAssetExposure, simulateVenueOutages } from "@/domain/cross-venue-risk";
import { useI18n } from "@/lib/i18n";
import { fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Command — VETO" },
      { name: "description", content: "Cross-venue decision, portfolio and infrastructure intelligence." },
      { property: "og:title", content: "Command — VETO" },
    ],
  }),
  component: VetoCommandCenter,
});

const riskTone = (risk: string) => risk === "CRITICAL" ? "neg" : risk === "HIGH" || risk === "ELEVATED" ? "warn" : "pos";

function VetoCommandCenter() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const state = useConsolidatedLedger();
  const btc = useVenueComparison("BTC");
  const assets = aggregateAssetExposure(state.accounts);
  const outages = simulateVenueOutages(state.accounts);
  const duplicates = assets.filter((asset) => asset.sameDirectionDuplicate);
  const worstOutage = outages[0];
  const primaryQuote = btc.quotes.find((q) => q.venue === btc.routing.primary);
  const topPosition = state.accounts.flatMap((a) => a.positions).sort((a,b)=>Math.abs(b.notionalUsd)-Math.abs(a.notionalUsd))[0];
  const attention = [
    duplicates[0] ? { tone: "warn", title: `${duplicates[0].symbol} ${ru?"дублируется":"duplicated"}`, body: ru?`Одинаковое направление на ${duplicates[0].venues.length} площадках создаёт скрытый единый риск.`:`Same-direction exposure across ${duplicates[0].venues.length} venues is one hidden risk object.` } : null,
    worstOutage && worstOutage.trappedExposurePct >= 35 ? { tone: "neg", title: `${worstOutage.venue} ${ru?"концентрация":"concentration"}`, body: ru?`Сбой площадки заблокирует ${worstOutage.trappedExposurePct.toFixed(0)}% gross exposure.`:`Venue outage would trap ${worstOutage.trappedExposurePct.toFixed(0)}% of gross exposure.` } : null,
    btc.routing.degraded ? { tone: "warn", title: ru?"Маршрутизация деградирована":"Routing degraded", body: ru?"Недостаточно независимых здоровых котировок для уверенного primary/backup выбора.":"Insufficient independent healthy quotes for a confident primary/backup route." } : null,
  ].filter(Boolean) as Array<{tone:string;title:string;body:string}>;

  return <div className="space-y-3">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#08090b] p-5 md:p-6">
      <div className="absolute -right-24 -top-40 size-[28rem] rounded-full border border-primary/10"/><div className="absolute right-10 top-10 size-32 rounded-full border border-primary/[.06]"/>
      <div className="relative flex flex-wrap items-end justify-between gap-5"><div><div className="veto-kicker">VETO / DECISION COMMAND</div><h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight md:text-4xl">{ru?"Рынок шумит. VETO решает, что заслуживает действия.":"The market makes noise. VETO decides what deserves action."}</h1><p className="mt-3 max-w-2xl text-xs leading-5 text-muted-foreground">{ru?"Единый контекст: рынок, портфель, инфраструктура и результат. Никаких synthetic portfolio cards на главном экране.":"One context: market, portfolio, infrastructure and outcome. No synthetic portfolio cards on the command surface."}</p></div><div className="flex flex-wrap gap-2"><Tag tone={riskTone(state.risk.riskLevel)}>{state.risk.riskLevel} RISK</Tag><Tag tone={state.liveVenues>=2?"pos":state.liveVenues?"warn":"neutral"}>{state.liveVenues}/4 ACCOUNT VENUES</Tag><Tag tone={btc.routing.degraded?"warn":"pos"}>{btc.routing.degraded?"ROUTING DEGRADED":"ROUTING READY"}</Tag></div></div>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Panel bodyClassName="p-4"><Stat label={ru?"Капитал":"Equity"} value={fmtUsd(state.risk.equityUsd)} /></Panel>
      <Panel bodyClassName="p-4"><Stat label="Gross exposure" value={fmtUsd(state.risk.grossExposureUsd)} /></Panel>
      <Panel bodyClassName="p-4"><Stat label="Net exposure" value={fmtSigned(state.risk.netExposureUsd)} tone={toneFor(state.risk.netExposureUsd)} /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Gross leverage":"Gross leverage"} value={`${state.risk.grossLeverage.toFixed(2)}×`} tone={state.risk.grossLeverage>=3?"text-warn":"text-pos"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Ledger P&L":"Ledger P&L"} value={fmtSigned(state.summary.netPnlUsd)} tone={toneFor(state.summary.netPnlUsd)} sub={`${state.summary.eventCount} events`}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Дубли риска":"Risk duplicates"} value={duplicates.length} tone={duplicates.length?"text-warn":"text-pos"}/></Panel>
    </section>

    <section className="grid gap-3 xl:grid-cols-[1.15fr_.85fr]">
      <Panel title={ru?"VETO Attention":"VETO Attention"} subtitle={ru?"Только то, что может изменить следующее решение":"Only what can change the next decision"}>
        {attention.length ? <div className="space-y-2">{attention.map((item,i)=><div key={`${item.title}-${i}`} className={`rounded-xl border p-3 ${item.tone==="neg"?"border-neg/20 bg-neg/[.04]": "border-warn/20 bg-warn/[.04]"}`}><div className="flex gap-3"><ShieldAlert className={`mt-0.5 size-4 shrink-0 ${item.tone==="neg"?"text-neg":"text-warn"}`}/><div><div className="text-sm font-semibold">{item.title}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.body}</p></div></div></div>)}</div> : <div className="rounded-xl border border-pos/20 bg-pos/[.04] p-4"><div className="text-sm font-semibold text-pos">{ru?"Критических ограничений сейчас нет":"No critical constraint right now"}</div><p className="mt-1 text-xs text-muted-foreground">{ru?"Портфель и инфраструктура не показывают явного veto-сигнала.":"Portfolio and infrastructure show no obvious veto condition."}</p></div>}
      </Panel>
      <Panel title={ru?"Next best action":"Next best action"} subtitle={ru?"Системная рекомендация, не торговый сигнал":"System recommendation, not a trading signal"}>
        <div className="grid size-12 place-items-center rounded-xl border border-primary/20 bg-primary/[.05] text-primary"><Radar className="size-5"/></div>
        <div className="mt-4 text-lg font-semibold">{duplicates.length? (ru?`Сначала разберите дублирование ${duplicates[0].symbol}`:`Resolve ${duplicates[0].symbol} duplicate exposure first`) : btc.routing.degraded ? (ru?"Не увеличивать риск при деградированной маршрутизации":"Do not add risk while routing is degraded") : (ru?"Инфраструктура готова к review следующего решения":"Infrastructure is ready for the next decision review")}</div>
        <div className="mt-4 flex flex-wrap gap-2"><Link to="/risk" className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">{ru?"Открыть Risk Gate":"Open Risk Gate"}</Link><Link to="/portfolio" className="rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">{ru?"Портфель":"Portfolio"}</Link></div>
      </Panel>
    </section>

    <section className="grid gap-3 xl:grid-cols-[.8fr_1.2fr]">
      <Panel title={ru?"BTC venue routing":"BTC venue routing"} subtitle={ru?"Quote consistency · spread · latency · health":"Quote consistency · spread · latency · health"}>
        <div className="flex items-end justify-between"><div><div className="label-xs">REFERENCE</div><div className="num mt-1 text-3xl font-semibold">{btc.routing.referencePrice?`$${fmtPrice(btc.routing.referencePrice)}`:"—"}</div></div><div className="text-right"><div className="label-xs">PRIMARY</div><div className="mt-1 text-lg font-semibold capitalize text-primary">{btc.routing.primary??"—"}</div><div className="text-[10px] text-muted-foreground">backup: {btc.routing.backup??"—"}</div></div></div>
        {primaryQuote && <div className="mt-4 grid grid-cols-3 gap-2"><div className="rounded-lg border border-hairline bg-[#09090b] p-2"><div className="label-xs">Spread</div><div className="num mt-1">{primaryQuote.spreadBps.toFixed(2)} bps</div></div><div className="rounded-lg border border-hairline bg-[#09090b] p-2"><div className="label-xs">Latency</div><div className="num mt-1">{primaryQuote.latencyMs}ms</div></div><div className="rounded-lg border border-hairline bg-[#09090b] p-2"><div className="label-xs">24h</div><div className={`num mt-1 ${toneFor(primaryQuote.change24hPct)}`}>{primaryQuote.change24hPct>=0?"+":""}{primaryQuote.change24hPct.toFixed(2)}%</div></div></div>}
        <div className="mt-3 space-y-1.5">{btc.routing.ranked.slice(0,4).map((venue,index)=><div key={venue.venue} className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs"><div className="flex items-center gap-2"><span className="num text-muted-foreground">0{index+1}</span><span className="capitalize">{venue.venue}</span><Tag tone={venue.status==="HEALTHY"?"pos":venue.status==="DEGRADED"?"warn":"neg"}>{venue.status}</Tag></div><div className="num font-semibold">{venue.score}/100</div></div>)}</div>
        <Link to="/connections" className="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">{ru?"Открыть Connector Control Plane":"Open Connector Control Plane"}<ArrowUpRight className="size-3"/></Link>
      </Panel>

      <Panel title={ru?"Aggregated exposure":"Aggregated exposure"} subtitle={ru?"Одинаковый актив объединяется между всеми venue":"Same asset collapsed across every venue"} bodyClassName="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-xs"><thead><tr className="border-b border-hairline text-left">{(ru?["Актив","Площадки","Long","Short","Gross","Net","Флаг"]:["Asset","Venues","Long","Short","Gross","Net","Flag"]).map(h=><th key={h} className="label-xs px-3 py-2 font-normal">{h}</th>)}</tr></thead><tbody>{assets.slice(0,8).map(asset=><tr key={asset.symbol} className="border-b border-hairline last:border-0"><td className="num px-3 py-2.5 font-semibold">{asset.symbol}</td><td className="px-3 py-2.5 text-muted-foreground">{asset.venues.join(" · ")}</td><td className="num px-3 py-2.5 text-pos">{fmtUsd(asset.longUsd,0)}</td><td className="num px-3 py-2.5 text-neg">{fmtUsd(asset.shortUsd,0)}</td><td className="num px-3 py-2.5">{fmtUsd(asset.grossUsd,0)}</td><td className={`num px-3 py-2.5 ${asset.netUsd>=0?"text-pos":"text-neg"}`}>{fmtSigned(asset.netUsd)}</td><td className="px-3 py-2.5"><Tag tone={asset.sameDirectionDuplicate?"warn":asset.duplicateExposure?"info":"neutral"}>{asset.sameDirectionDuplicate?"DUPLICATED":asset.duplicateExposure?"HEDGED":"SINGLE"}</Tag></td></tr>)}</tbody></table></div></Panel>
    </section>

    <section className="grid gap-3 lg:grid-cols-3">
      <Panel title={ru?"Infrastructure concentration":"Infrastructure concentration"}><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-warn/20 bg-warn/[.05] text-warn"><DatabaseZap className="size-4"/></div><div><div className="num text-2xl font-semibold">{worstOutage?`${worstOutage.trappedExposurePct.toFixed(1)}%`:"0%"}</div><div className="text-[11px] text-muted-foreground">{worstOutage?`${worstOutage.venue} ${ru?"outage exposure":"outage exposure"}`:(ru?"нет live exposure":"no live exposure")}</div></div></div></Panel>
      <Panel title={ru?"Largest position":"Largest position"}><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-info/20 bg-info/[.05] text-info"><WalletCards className="size-4"/></div><div>{topPosition?<><div className="flex items-center gap-2"><span className="num text-xl font-semibold">{topPosition.symbol}</span><Tag tone={topPosition.side==="LONG"?"pos":"neg"}>{topPosition.side}</Tag></div><div className="mt-1 text-[11px] text-muted-foreground">{fmtUsd(topPosition.notionalUsd,0)} · {topPosition.leverage.toFixed(1)}× · {topPosition.venue}</div></>:<div className="text-xs text-muted-foreground">{ru?"Нет открытых позиций":"No open positions"}</div>}</div></div></Panel>
      <Panel title={ru?"Ledger state":"Ledger state"}><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl border border-primary/20 bg-primary/[.05] text-primary"><Activity className="size-4"/></div><div><div className={`num text-2xl font-semibold ${toneFor(state.summary.netPnlUsd)}`}>{fmtSigned(state.summary.netPnlUsd)}</div><div className="text-[11px] text-muted-foreground">{state.summary.venues.length} venues · {state.summary.eventCount} events</div></div></div><Link to="/journal" className="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">{ru?"Открыть Consolidated Journal":"Open Consolidated Journal"}<ArrowUpRight className="size-3"/></Link></Panel>
    </section>
  </div>;
}
