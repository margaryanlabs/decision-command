import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowUpRight, DatabaseZap, Gauge, ReceiptText } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { calculateFeeDrag, calculateObservedWinRate, performanceByAsset, performanceByDay, performanceByVenue } from "@/domain/consolidated-performance";
import { reconstructTrades, summarizeReconstructedTrades } from "@/domain/trade-reconstruction";
import { useI18n } from "@/lib/i18n";
import { fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/analytics")({
  head: () => ({ meta: [
    { title: "Observed Performance — VETO" },
    { name: "description", content: "Observed cross-venue P&L, fees, funding and account performance inside VETO." },
    { property: "og:title", content: "Observed Performance — VETO" },
  ]}),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const state = useConsolidatedLedger();
  const byAsset = performanceByAsset(state.events);
  const byVenue = performanceByVenue(state.events);
  const byDay = performanceByDay(state.events);
  const feeDrag = calculateFeeDrag(state.events);
  const observedWinRate = calculateObservedWinRate(state.events);
  const hyperTrades = reconstructTrades(state.hyper.snapshot?.fills ?? []);
  const hyper = summarizeReconstructedTrades(hyperTrades);
  const recentDays = byDay.slice(-14);
  const best = byAsset[0]; const worst = [...byAsset].sort((a,b)=>a.netPnlUsd-b.netPnlUsd)[0];

  return <div className="space-y-3">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#08090b] p-5"><div className="absolute right-[-6rem] top-[-9rem] size-72 rounded-full border border-pos/10"/><div className="relative flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">VETO / OBSERVED PERFORMANCE</div><h1 className="mt-2 text-2xl font-semibold">{ru?"Никаких придуманных метрик. Только наблюдаемый результат.":"No invented metrics. Only observed outcomes."}</h1><p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"P&L, комиссии, funding и execution history собираются по подключённым площадкам. R-multiple, Sharpe и strategy expectancy появляются только когда у VETO есть корректная семантика входа, stop и закрытия сделки.":"P&L, fees, funding and execution history come from connected venues. R-multiple, Sharpe and strategy expectancy appear only when VETO has reliable entry, stop and close semantics."}</p></div><div className="flex gap-2"><Tag tone="pos">READ ONLY</Tag><Tag tone={state.ledgerStatus==="ERROR"?"neg":state.ledgerStatus==="LOADING"?"warn":"pos"}>{state.ledgerStatus}</Tag></div></div></section>

    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      <Panel bodyClassName="p-4"><Stat label="Net P&L" value={fmtSigned(state.summary.netPnlUsd)} tone={toneFor(state.summary.netPnlUsd)}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Realized":"Realized"} value={fmtSigned(state.summary.realizedPnlUsd)} tone={toneFor(state.summary.realizedPnlUsd)}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Funding" value={fmtSigned(state.summary.fundingUsd)} tone={toneFor(state.summary.fundingUsd)}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Комиссии":"Fees"} value={fmtUsd(state.summary.feesUsd)} tone={state.summary.feesUsd>0?"text-warn":undefined}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Fee drag" value={`${feeDrag.toFixed(1)}%`} sub={ru?"fees / positive gross outcome":"fees / positive gross outcome"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Наблюд. win rate":"Observed win rate"} value={observedWinRate==null?"—":`${observedWinRate.toFixed(0)}%`} sub={ru?"только events с realized P&L":"realized-P&L events only"}/></Panel>
    </section>

    <section className="grid gap-3 xl:grid-cols-[1.15fr_.85fr]">
      <Panel title={ru?"Результат по площадкам":"Performance by venue"} subtitle={ru?"Realized + funding − fees":"Realized + funding − fees"} bodyClassName="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm"><thead><tr className="border-b border-hairline text-left">{(ru?["Площадка","Events","Realized","Fees","Funding","Net"]:["Venue","Events","Realized","Fees","Funding","Net"]).map(h=><th key={h} className="label-xs px-4 py-3 font-normal">{h}</th>)}</tr></thead><tbody>{byVenue.map(row=><tr key={row.key} className="border-b border-hairline last:border-0"><td className="px-4 py-3 capitalize font-medium">{row.key}</td><td className="num px-4 py-3 text-muted-foreground">{row.events}</td><td className={`num px-4 py-3 ${toneFor(row.realizedPnlUsd)}`}>{fmtSigned(row.realizedPnlUsd)}</td><td className="num px-4 py-3 text-warn">{fmtUsd(row.feesUsd)}</td><td className={`num px-4 py-3 ${toneFor(row.fundingUsd)}`}>{fmtSigned(row.fundingUsd)}</td><td className={`num px-4 py-3 font-semibold ${toneFor(row.netPnlUsd)}`}>{fmtSigned(row.netPnlUsd)}</td></tr>)}</tbody></table></div></Panel>
      <Panel title={ru?"Data confidence":"Data confidence"} subtitle={ru?"Что VETO действительно может утверждать":"What VETO can actually claim"}><div className="space-y-2"><div className="rounded-xl border border-pos/20 bg-pos/[.04] p-3"><div className="flex items-center gap-2 text-sm font-semibold text-pos"><ReceiptText className="size-4"/>{ru?"Надёжно наблюдается":"Reliably observed"}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">P&L ledger · fees · funding · venue exposure · account equity</p></div><div className="rounded-xl border border-info/20 bg-info/[.04] p-3"><div className="flex items-center gap-2 text-sm font-semibold text-info"><Gauge className="size-4"/>{ru?"Частично наблюдается":"Partially observed"}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{ru?"Round-trip stats сейчас наиболее надёжны для Hyperliquid fills.":"Round-trip statistics are currently most reliable for Hyperliquid fills."}</p></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="flex items-center gap-2 text-sm font-semibold"><DatabaseZap className="size-4 text-muted-foreground"/>{ru?"Не рассчитываем без контекста":"Not calculated without context"}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">Sharpe · R distribution · strategy expectancy · edge decay</p></div></div></Panel>
    </section>

    <section className="grid gap-3 lg:grid-cols-3">
      <Panel title={ru?"Лучший наблюдаемый актив":"Best observed asset"}><Activity className="size-4 text-pos"/><div className="mt-3 num text-3xl font-semibold">{best?.key??"—"}</div><div className={`num mt-1 text-sm ${toneFor(best?.netPnlUsd??0)}`}>{best?fmtSigned(best.netPnlUsd):"—"}</div></Panel>
      <Panel title={ru?"Слабейший наблюдаемый актив":"Weakest observed asset"}><Activity className="size-4 text-neg"/><div className="mt-3 num text-3xl font-semibold">{worst?.key??"—"}</div><div className={`num mt-1 text-sm ${toneFor(worst?.netPnlUsd??0)}`}>{worst?fmtSigned(worst.netPnlUsd):"—"}</div></Panel>
      <Panel title={ru?"Hyperliquid reconstruction":"Hyperliquid reconstruction"}><div className="num text-3xl font-semibold">{hyper.total}</div><div className="mt-1 text-xs text-muted-foreground">{ru?"закрытых round-trip сделок":"closed round-trip trades"}</div><div className="mt-3 grid grid-cols-2 gap-3"><Stat label="Win rate" value={hyper.total?`${hyper.winRate.toFixed(0)}%`:"—"}/><Stat label="Expectancy" value={hyper.total?fmtSigned(hyper.expectancy):"—"} tone={toneFor(hyper.expectancy)}/></div></Panel>
    </section>

    <section className="grid gap-3 xl:grid-cols-[1.2fr_.8fr]">
      <Panel title={ru?"Результат по активам":"Observed performance by asset"} bodyClassName="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b border-hairline text-left">{(ru?["Актив","Events","Realized","Fees","Funding","Net"]:["Asset","Events","Realized","Fees","Funding","Net"]).map(h=><th key={h} className="label-xs px-4 py-3 font-normal">{h}</th>)}</tr></thead><tbody>{byAsset.slice(0,20).map(row=><tr key={row.key} className="border-b border-hairline last:border-0"><td className="num px-4 py-3 font-semibold">{row.key}</td><td className="num px-4 py-3 text-muted-foreground">{row.events}</td><td className={`num px-4 py-3 ${toneFor(row.realizedPnlUsd)}`}>{fmtSigned(row.realizedPnlUsd)}</td><td className="num px-4 py-3 text-warn">{fmtUsd(row.feesUsd)}</td><td className={`num px-4 py-3 ${toneFor(row.fundingUsd)}`}>{fmtSigned(row.fundingUsd)}</td><td className={`num px-4 py-3 font-semibold ${toneFor(row.netPnlUsd)}`}>{fmtSigned(row.netPnlUsd)}</td></tr>)}</tbody></table></div></Panel>
      <Panel title={ru?"Последние дни":"Recent observed days"} subtitle={ru?"Net ledger outcome по UTC дням":"Net ledger outcome by UTC day"}><div className="space-y-2">{recentDays.length?recentDays.map(day=><div key={day.key} className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs"><span className="num text-muted-foreground">{day.key}</span><div className="text-right"><div className={`num font-semibold ${toneFor(day.netPnlUsd)}`}>{fmtSigned(day.netPnlUsd)}</div><div className="text-[10px] text-muted-foreground">{day.events} events</div></div></div>):<div className="text-xs text-muted-foreground">{ru?"Пока нет observed history.":"No observed history yet."}</div>}</div></Panel>
    </section>

    <Panel title="Decision ≠ Outcome" subtitle={ru?"Performance — это результат. VETO отдельно хранит качество решения до исполнения.":"Performance is outcome. VETO stores decision quality separately before execution."}><div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"Следующий уровень качества — расширить Decision Attribution с Hyperliquid на venue, где мы сможем надёжно связать сохранённый decisionId с lifecycle конкретного ордера.":"The next confidence step is extending Decision Attribution beyond Hyperliquid only where a saved decisionId can be reliably linked to an order lifecycle."}</p><Link to="/journal" className="inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2">{ru?"Открыть Journal":"Open Journal"}<ArrowUpRight className="size-3"/></Link></div></Panel>
  </div>;
}
