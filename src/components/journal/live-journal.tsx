import { Link } from "@tanstack/react-router";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { ArrowRight, RefreshCw } from "lucide-react";
import { EmptyState, Panel, Stat, Tag } from "@/components/shared/primitives";
import { DecisionAttributionPanel } from "@/components/journal/decision-attribution-panel";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { reconstructTrades, summarizeReconstructedTrades } from "@/domain/trade-reconstruction";
import { useI18n } from "@/lib/i18n";

function usd(value: number, digits = 2) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits }).format(value);
}
function tone(value: number) { return value > 0 ? "text-pos" : value < 0 ? "text-neg" : undefined; }
function ledgerState(status: string, ru: boolean) {
  if (status === "LOADING") return ru ? "Синхронизация" : "Syncing";
  if (status === "ERROR") return ru ? "Источник требует проверки" : "Source needs attention";
  return ru ? "Журнал актуален" : "Journal current";
}
function duration(minutes: number) { if (minutes < 60) return `${Math.round(minutes)}m`; if (minutes < 1440) return `${(minutes / 60).toFixed(1)}h`; return `${(minutes / 1440).toFixed(1)}d`; }

export function LiveJournal() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const ledger = useConsolidatedLedger();
  const hyperTrades = reconstructTrades(ledger.hyper.snapshot?.fills ?? []);
  const hyperSummary = summarizeReconstructedTrades(hyperTrades);
  const s = ledger.summary;

  if (!ledger.accounts.length && !ledger.events.length) {
    return <div className="veto-journal-workspace space-y-4"><div><div className="veto-kicker">VETO / CONSOLIDATED JOURNAL</div><h1 className="mt-2 text-xl font-semibold tracking-tight">{ru?"Журнал решений и исполнений":"Decision & execution journal"}</h1></div><EmptyState title={ru?"Подключите хотя бы один read-only account":"Connect at least one read-only account"} hint={ru?"Hyperliquid — публичный адрес. Binance, Bybit и OKX — server-side read-only credentials. VETO не требует торговых разрешений.":"Hyperliquid uses a public address. Binance, Bybit and OKX use server-side read-only credentials. VETO does not require trading permissions."}/><div className="flex justify-center"><Link to="/connections" className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/[.08] px-4 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary/[.13]">{ru?"Подключить read-only источник":"Connect read-only source"}<ArrowRight className="size-3.5"/></Link></div></div>;
  }

  return <div className="veto-journal-workspace space-y-4">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5"><div className="absolute right-[-6rem] top-[-9rem] size-72 rounded-full border border-primary/10"/><div className="relative flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">VETO / CONSOLIDATED JOURNAL</div><h1 className="mt-2 text-2xl font-semibold">{ru?"Результат отдельно. Качество решения отдельно.":"Outcome separate. Decision quality separate."}</h1><p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"Единый execution ledger по подключённым площадкам. Hyperliquid дополнительно поддерживает round-trip reconstruction и Decision Attribution; остальные venue добавляются как нормализованные execution/P&L события.":"One execution ledger across connected venues. Hyperliquid additionally supports round-trip reconstruction and Decision Attribution; other venues enter as normalized execution/P&L events."}</p></div><div className="flex gap-2"><Tag tone="pos">{ru?"Только чтение":"Read only"}</Tag><Tag tone="info">{s.venues.length} {ru?"площадок":"venues"}</Tag><Tag tone={ledger.ledgerStatus==="ERROR"?"neg":ledger.ledgerStatus==="LOADING"?"warn":"pos"}>{ledgerState(ledger.ledgerStatus,ru)}</Tag></div></div></section>

    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Panel bodyClassName="p-3"><Stat label={ru?"Net P&L ledger":"Net P&L ledger"} value={usd(s.netPnlUsd)} tone={tone(s.netPnlUsd)}/></Panel>
      <Panel bodyClassName="p-3"><Stat label={ru?"Realized P&L":"Realized P&L"} value={usd(s.realizedPnlUsd)} tone={tone(s.realizedPnlUsd)}/></Panel>
      <Panel bodyClassName="p-3"><Stat label={ru?"Funding":"Funding"} value={usd(s.fundingUsd)} tone={tone(s.fundingUsd)}/></Panel>
      <Panel bodyClassName="p-3"><Stat label={ru?"Комиссии":"Fees"} value={usd(s.feesUsd)} tone={s.feesUsd>0?"text-warn":undefined}/></Panel>
      <Panel bodyClassName="p-3"><Stat label={ru?"События":"Events"} value={s.eventCount}/></Panel>
      <Panel bodyClassName="p-3"><Stat label={ru?"HL closed trades":"HL closed trades"} value={hyperSummary.total}/></Panel>
    </section>

    <Panel title={ru?"P&L по площадкам":"P&L by venue"} subtitle={ru?"Единая нормализация realized, fees и funding":"Unified normalization of realized P&L, fees and funding"}><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{s.byVenue.map(row=><div key={row.venue} className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="flex items-center justify-between"><span className="text-sm font-semibold capitalize">{row.venue}</span><Tag tone={row.netPnlUsd>=0?"pos":"neg"}>{row.events} EVT</Tag></div><div className={`num mt-3 text-2xl font-semibold ${tone(row.netPnlUsd)??""}`}>{usd(row.netPnlUsd)}</div><div className="mt-2 grid grid-cols-2 gap-y-1 text-[10px] text-muted-foreground"><span>Realized</span><span className="num text-right">{usd(row.realizedPnlUsd)}</span><span>Fees</span><span className="num text-right">{usd(row.feesUsd)}</span><span>Funding</span><span className="num text-right">{usd(row.fundingUsd)}</span></div></div>)}</div></Panel>

    {hyperTrades.length>0 && <DecisionAttributionPanel trades={hyperTrades}/>} 

    <Panel title={ru?"Execution & P&L ledger":"Execution & P&L ledger"} subtitle={ru?"Последние нормализованные события со всех доступных источников":"Latest normalized events across all available sources"} action={<button onClick={()=>void ledger.refreshLedger()} className="rounded-lg border border-hairline p-1.5 hover:bg-surface-2"><RefreshCw size={13} className={ledger.ledgerStatus==="LOADING"?"animate-spin text-info":"text-muted-foreground"}/></button>} bodyClassName="p-0">
      <div className="overflow-x-auto"><table className="w-full min-w-[960px] text-left text-xs"><thead className="border-b border-hairline text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{(ru?["Время","Площадка","Тип","Актив","Сторона","Цена","Notional","Realized","Fee","Funding"]:["Time","Venue","Type","Asset","Side","Price","Notional","Realized","Fee","Funding"]).map(h=><th key={h} className="px-3 py-2">{h}</th>)}</tr></thead><tbody>{ledger.events.slice(0,250).map(event=><tr key={event.id} className="border-b border-hairline/70 hover:bg-surface-2/50"><td className="num px-3 py-2.5 text-muted-foreground">{new Date(event.at).toLocaleString()}</td><td className="px-3 py-2.5 capitalize">{event.venue}</td><td className="px-3 py-2.5"><Tag tone={event.type==="FUNDING"?"info":event.type==="FEE"?"warn":"neutral"}>{event.type}</Tag></td><td className="num px-3 py-2.5 font-medium">{event.symbol ? <AssetIdentity symbol={event.symbol} size={24} compact /> : "—"}</td><td className="px-3 py-2.5">{event.side?<Tag tone={event.side==="BUY"?"pos":"neg"}>{event.side}</Tag>:"—"}</td><td className="num px-3 py-2.5">{event.price?`$${event.price.toLocaleString(undefined,{maximumFractionDigits:4})}`:"—"}</td><td className="num px-3 py-2.5">{event.notionalUsd?usd(event.notionalUsd,0):"—"}</td><td className={`num px-3 py-2.5 ${tone(event.realizedPnlUsd)??""}`}>{event.realizedPnlUsd?usd(event.realizedPnlUsd):"—"}</td><td className="num px-3 py-2.5 text-warn">{event.feeUsd?usd(event.feeUsd):"—"}</td><td className={`num px-3 py-2.5 ${tone(event.fundingUsd)??""}`}>{event.fundingUsd?usd(event.fundingUsd):"—"}</td></tr>)}</tbody></table></div>
    </Panel>

    {hyperTrades.length>0 && <Panel title={ru?"Hyperliquid round-trip reconstruction":"Hyperliquid round-trip reconstruction"} subtitle={ru?"Scale-aware closed position cycles":"Scale-aware closed position cycles"} bodyClassName="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-xs"><thead><tr className="border-b border-hairline text-left">{["Closed","Asset","Side","Avg entry","Avg exit","Duration","Fills","Fees","Net P&L"].map(h=><th key={h} className="label-xs px-3 py-2 font-normal">{h}</th>)}</tr></thead><tbody>{hyperTrades.slice(0,100).map(t=><tr key={t.id} className="border-b border-hairline last:border-0"><td className="num px-3 py-2.5 text-muted-foreground">{new Date(t.closedAt).toLocaleString()}</td><td className="px-3 py-2.5 font-semibold"><Link to="/journal/$trade" params={{ trade: t.id }} className="inline-flex items-center rounded-lg hover:text-primary"><AssetIdentity symbol={t.coin} size={24} compact /></Link></td><td className="px-3 py-2.5"><Tag tone={t.side==="LONG"?"pos":"neg"}>{t.side}</Tag></td><td className="num px-3 py-2.5">{t.averageEntry.toFixed(t.averageEntry<1000?3:1)}</td><td className="num px-3 py-2.5">{t.averageExit.toFixed(t.averageExit<1000?3:1)}</td><td className="num px-3 py-2.5">{duration(t.durationMin)}</td><td className="num px-3 py-2.5">{t.fillCount}</td><td className="num px-3 py-2.5 text-muted-foreground">{usd(t.fees)}</td><td className={`num px-3 py-2.5 ${tone(t.netPnl)??""}`}>{usd(t.netPnl)}</td></tr>)}</tbody></table></div></Panel>}

    <p className="text-[11px] leading-5 text-muted-foreground">{ru?"Важно: Binance income history отражает realized P&L, комиссии и funding как ledger events; Bybit/OKX дают execution fills. Поэтому VETO не притворяется, что все venue имеют одинаковую глубину реконструкции. Round-trip attribution остаётся включён только там, где входные данные достаточно надёжны.":"Important: Binance income history contributes realized P&L, fees and funding as ledger events; Bybit/OKX contribute execution fills. VETO does not pretend every venue has identical reconstruction depth. Round-trip attribution stays enabled only where input semantics are reliable enough."}</p>
  </div>;
}
