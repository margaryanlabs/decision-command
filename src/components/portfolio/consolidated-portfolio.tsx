import { Activity, DatabaseZap, Layers3, RefreshCw, ShieldAlert, WalletCards } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { useI18n } from "@/lib/i18n";
import { fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

const riskTone = (risk: string) => risk === "CRITICAL" ? "neg" : risk === "HIGH" || risk === "ELEVATED" ? "warn" : "pos";

export function ConsolidatedPortfolio() {
  const { locale } = useI18n(); const ru = locale === "ru";
  const state = useConsolidatedAccounts(); const { risk } = state;
  const positions = state.accounts.flatMap((a) => a.positions);
  const venueCards = ["hyperliquid", "binance", "bybit", "okx"].map((venue) => {
    const account = state.accounts.find((a) => a.venue === venue);
    const server = state.serverAccounts.find((a) => a.venue === venue);
    return { venue, account, configured: venue === "hyperliquid" ? state.hyper.valid : Boolean(server?.configured), error: venue === "hyperliquid" ? state.hyper.error : server?.error };
  });

  return <div className="space-y-3">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5">
      <div className="absolute right-[-7rem] top-[-10rem] size-80 rounded-full border border-primary/10"/>
      <div className="relative flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">VETO / CONSOLIDATED PORTFOLIO</div><h1 className="mt-2 text-2xl font-semibold">{ru?"Один риск-объект поверх всех бирж":"One risk object across every venue"}</h1><p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">{ru?"Hyperliquid читается по публичному адресу. Binance, Bybit и OKX — только server-side через read-only environment credentials. Ни один secret не попадает в браузер.":"Hyperliquid is read from a public address. Binance, Bybit and OKX are server-side only through read-only environment credentials. No secret reaches the browser."}</p></div><div className="flex gap-2"><Tag tone={riskTone(risk.riskLevel)}>{risk.riskLevel}</Tag><Tag tone={state.liveVenues>0?"pos":"neutral"}>{state.liveVenues}/4 LIVE</Tag></div></div>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Panel bodyClassName="p-4"><Stat label={ru?"Капитал":"Equity"} value={fmtUsd(risk.equityUsd)} /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Доступно":"Available"} value={fmtUsd(risk.availableUsd)} /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Gross exposure":"Gross exposure"} value={fmtUsd(risk.grossExposureUsd)} /></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Gross leverage":"Gross leverage"} value={`${risk.grossLeverage.toFixed(2)}×`} tone={risk.grossLeverage>=3?"text-warn":"text-pos"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Исп. маржи":"Margin use"} value={`${risk.marginUtilizationPct.toFixed(1)}%`} tone={risk.marginUtilizationPct>=50?"text-warn":"text-pos"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru?"Нереализ. P&L":"Unrealized P&L"} value={fmtSigned(risk.unrealizedPnlUsd)} tone={risk.unrealizedPnlUsd>=0?"text-pos":"text-neg"}/></Panel>
    </section>

    <section className="grid gap-3 lg:grid-cols-[1.2fr_.8fr]">
      <Panel title={ru?"Venue fabric":"Venue fabric"} subtitle={ru?"Состояние всех account-read источников":"State of every account-read source"}>
        <div className="grid gap-2 sm:grid-cols-2">{venueCards.map((v)=><div key={v.venue} className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg border border-hairline bg-surface-2"><DatabaseZap className="size-4 text-primary"/></span><span className="text-sm font-semibold capitalize">{v.venue}</span></div><Tag tone={v.account?"pos":v.configured?"warn":"neutral"}>{v.account?"LIVE":v.configured?"DEGRADED":"NOT CONFIGURED"}</Tag></div>{v.account?<div className="mt-3 grid grid-cols-2 gap-2 text-xs"><span className="text-muted-foreground">Equity</span><span className="num text-right">{fmtUsd(v.account.equityUsd)}</span><span className="text-muted-foreground">Positions</span><span className="num text-right">{v.account.positions.length}</span></div>:<p className="mt-3 text-[11px] leading-4 text-muted-foreground">{v.error || (ru?"Добавьте read-only server credentials для этой площадки.":"Add read-only server credentials for this venue.")}</p>}</div>)}</div>
        <button onClick={()=>void state.refreshServerAccounts()} className="mt-3 flex items-center gap-2 rounded-xl border border-hairline bg-surface px-3 py-2 text-xs hover:bg-surface-2"><RefreshCw className="size-3.5"/>{ru?"Обновить server accounts":"Refresh server accounts"}</button>
      </Panel>
      <Panel title={ru?"Consolidated risk":"Consolidated risk"} subtitle={ru?"Риск считается поверх всех подключённых площадок":"Risk computed across every connected venue"}>
        <div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><Activity className="size-4 text-info"/><div className="mt-3 label-xs">Net exposure</div><div className="num mt-1 text-xl font-semibold">{fmtUsd(risk.netExposureUsd)}</div></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><Layers3 className="size-4 text-warn"/><div className="mt-3 label-xs">Venue concentration</div><div className="num mt-1 text-xl font-semibold">{risk.venueConcentrationPct.toFixed(1)}%</div></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><WalletCards className="size-4 text-primary"/><div className="mt-3 label-xs">Largest position</div><div className="num mt-1 text-xl font-semibold">{risk.largestPositionPct.toFixed(1)}%</div></div><div className="rounded-xl border border-hairline bg-[#09090b] p-3"><ShieldAlert className="size-4 text-neg"/><div className="mt-3 label-xs">Risk flags</div><div className="num mt-1 text-xl font-semibold">{risk.flags.length}</div></div></div>
        <div className="mt-3 space-y-2">{risk.flags.length?risk.flags.map((flag)=><div key={flag} className="rounded-lg border border-warn/20 bg-warn/[.04] px-3 py-2 text-xs text-warn">{flag.replaceAll("_"," ")}</div>):<div className="rounded-lg border border-pos/20 bg-pos/[.04] px-3 py-2 text-xs text-pos">{ru?"Критических межбиржевых ограничений не обнаружено.":"No critical cross-venue constraint detected."}</div>}</div>
      </Panel>
    </section>

    <Panel title={ru?"Открытые позиции — все площадки":"Open positions — all venues"} bodyClassName="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b border-hairline text-left">{(ru?["Площадка","Рынок","Сторона","Notional","Вход","Mark","Плечо","Ликвидация","P&L"]:["Venue","Market","Side","Notional","Entry","Mark","Lev","Liquidation","P&L"]).map(h=><th key={h} className="label-xs px-4 py-3 font-normal">{h}</th>)}</tr></thead><tbody>{positions.length?positions.map((p,i)=><tr key={`${p.venue}-${p.symbol}-${i}`} className="border-b border-hairline last:border-0 hover:bg-surface-2/40"><td className="px-4 py-3 capitalize text-muted-foreground">{p.venue}</td><td className="num px-4 py-3 font-medium">{p.symbol}</td><td className="px-4 py-3"><Tag tone={p.side==="LONG"?"pos":"neg"}>{p.side}</Tag></td><td className="num px-4 py-3">{fmtUsd(p.notionalUsd,0)}</td><td className="num px-4 py-3">${fmtPrice(p.entryPrice)}</td><td className="num px-4 py-3">{p.markPrice?`$${fmtPrice(p.markPrice)}`:"—"}</td><td className="num px-4 py-3">{p.leverage.toFixed(1)}×</td><td className="num px-4 py-3 text-warn">{p.liquidationPrice?`$${fmtPrice(p.liquidationPrice)}`:"—"}</td><td className={`num px-4 py-3 ${toneFor(p.unrealizedPnlUsd)}`}>{fmtSigned(p.unrealizedPnlUsd)}</td></tr>):<tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-muted-foreground">{ru?"Нет подключённых позиций. Подключите публичный Hyperliquid адрес или server-side read-only credentials.":"No connected positions. Connect a public Hyperliquid address or server-side read-only credentials."}</td></tr>}</tbody></table></div></Panel>
  </div>;
}
