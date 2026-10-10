import {useMemo} from "react";
import {ArrowUpRight,Database,FlaskConical,Lock,ShieldAlert,ShieldCheck,Waypoints} from "lucide-react";
import {Link} from "@tanstack/react-router";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {H024_ID,projectH024,type H024ProtocolRow,type H024RawQuote} from "@/domain/research-h024-public-l2";
import type {H021Report} from "@/domain/research-h021-prospective-ledger";

const displayDate=(ts:number|null,ru:boolean)=>ts===null?"—":new Date(ts).toLocaleString(ru?"ru-RU":"en-US",{
 timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",
})+" UTC";
const fmt=(x:number|null)=>x===null?"—":x.toFixed(3)+" bps";
export function H024QuoteWitnessPanel({ru,h021}:{ru:boolean;h021:H021Report|null}){
 const protocol=usePublicEvidence<H024ProtocolRow>(
  "/veto_research_h024_protocol?select=protocol_id,registered_at,first_eligible_created_at,frozen_rules,independent_exchange_signature,executed_order,validated_alpha&protocol_id=eq."+H024_ID+"&limit=1",60_000);
 const quotes=usePublicEvidence<H024RawQuote>(
  "/veto_research_h024_quote?select=proof_id,protocol_id,venue,symbol,provider_time,captured_at,bid_price,ask_price,bid_quantity,ask_quantity,spread_bps,body_sha256,evidence_label,exchange_signed,executed_order,validated_alpha&order=captured_at.desc&limit=500",60_000);
 const data=useMemo(()=>projectH024(protocol.rows[0]??null,quotes.rows,h021),[protocol.rows,quotes.rows,h021]);
 const unavailable=protocol.transport!=="LIVE"||quotes.transport==="DEGRADED"||
   protocol.transport==="DEGRADED"||quotes.transport==="MISSING_ENV"||
   protocol.transport==="MISSING_ENV"||quotes.transport==="CONNECTING";
 const state=unavailable?"SOURCE_NOT_CONFIRMED":data.status;
 const seen=data.witnesses.slice(0,12);
 return <section id="h024" aria-labelledby="h024-title" className="mt-6 rounded-[22px] border border-[#ff9b7a]/25 bg-gradient-to-br from-[#1d1a1b] via-[#101113] to-[#0b0c0e] p-4 sm:p-8">
   <div className="flex flex-wrap items-start justify-between gap-4">
    <div className="max-w-4xl">
     <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[.1em] text-[#ffa58c]">
      <FlaskConical size={16}/> FINANCIAL FRONTIER / H024 · POST-EVENT L2 WITNESS</div>
     <h3 id="h024-title" className="mt-4 text-[clamp(1.5rem,3.6vw,3.1rem)] font-black leading-tight tracking-[-.06em]">
      {ru?"Реальные котировки. Никаких придуманных входов.":"Public order books. No imagined fills."}</h3>
     <p className="mt-3 max-w-3xl text-xs leading-6 text-white/55">{ru
      ?"Теперь новая квитанция H021 может получать собственное наблюдение стакана Binance USDⓈ-M и Hyperliquid. Снимок фиксируется отдельным источником СПУСТЯ 5–180 секунд после публикации решения, с временем биржи, ценами покупки/продажи, спредом и SHA-256 тела ответа."
      :"A newly registered H021 decision can now have public Binance USDⓈ-M and Hyperliquid L2 book evidence. The witness is captured 5–180 seconds AFTER publication and records provider timestamp, bid/ask, spread and SHA-256 of the source body."}</p>
    </div>
    <span className="inline-flex max-w-full items-center gap-2 break-all rounded-full border border-[#ffaf88]/35 bg-[#f38e72]/10 px-3 py-2 text-[10px] font-bold tracking-[.075em] text-[#ffbea7]">
     {data.captured>0?<ShieldCheck size={15}/>:<Lock size={15}/>} {state}</span>
   </div>
   <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {[
     {label:ru?"НОВЫЕ СОБЫТИЯ ПОСЛЕ H024":"POST-REGISTRATION H021 EVENTS",value:unavailable?"—":String(data.eligibleSignals),detail:"NEW ONLY · NO BACKFILL"},
     {label:ru?"ЗАРЕГИСТРИРОВАННЫЕ СТАКАНЫ":"TIMESTAMPED PUBLIC BOOKS",value:unavailable?"—":String(data.captured),detail:"SOURCE REPORTED · NOT EXECUTED"},
     {label:ru?"НЕТ СНИМКОВ":"MISSING / UNOBSERVED VENUES",value:unavailable?"—":String(data.missing),detail:"MISSING ≠ ZERO SPREAD"},
     {label:ru?"ОШИБОЧНЫЕ КВИТАНЦИИ":"INVALID RECEIPTS",value:unavailable?"—":String(data.invalid),detail:"FAIL CLOSED · NO SYNTHETIC"},
    ].map(x=><div key={x.label} className="min-w-0 rounded-xl border border-white/10 bg-black/30 p-4">
      <small className="block text-[10px] font-bold leading-4 tracking-[.07em] text-white/45">{x.label}</small>
      <strong className="mt-2 block text-[clamp(1.6rem,2.6vw,2.75rem)] font-black tracking-[-.06em] text-white">{x.value}</strong>
      <span className="mt-1 block text-[10px] leading-5 text-white/40">{x.detail}</span>
     </div>)}
   </div>
   <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
    <div className="flex flex-wrap justify-between gap-2 text-[11px] text-white/50">
      <span>{ru?"Зарегистрировано на сервере":"Registered by DB"}: <b className="text-white/85">{displayDate(data.registeredAt,ru)}</b></span>
      <span>{ru?"Первое разрешённое событие":"First eligible source event"}: <b className="text-white/85">{displayDate(data.firstEligibleAt,ru)}</b></span>
    </div>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
     {(["BINANCE_USDM","HYPERLIQUID"] as const).map(venue=>{
       const count=data.quoteCountByVenue[venue],bps=data.medianSpreadBps[venue];
       return <div className="rounded-lg border border-white/10 bg-white/[.03] p-4" key={venue}>
        <div className="flex items-center justify-between gap-2"><b className="text-xs font-extrabold text-white">{venue==="BINANCE_USDM"?"Binance USDⓈ-M":"Hyperliquid"}</b>
         <span className="text-xs font-semibold text-[#ffc0a8]">{unavailable?"—":count+" "+(ru?"снимков":"snapshots")}</span></div>
        <small className="mt-2 block text-[11px] text-white/45">{ru?"Медианный наблюдаемый спред":"Median provider-reported spread"}:
         <b className="ml-2 text-[#f4ded2]">{unavailable?"—":fmt(bps)}</b></small>
        <div className="mt-3 h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-[#ff9c83]" style={{width:unavailable||!data.eligibleSignals?"0%":Math.min(100,100*count/data.eligibleSignals)+"%"}}/></div>
       </div>;
     })}
    </div>
   </div>
   {seen.length>0&&!unavailable&&<div className="mt-4">
      <div className="mb-3 flex items-center gap-2 text-xs font-extrabold tracking-[.06em] text-[#ffb69e]"><Waypoints size={15}/>{ru?"ПОСЛЕДНИЕ КВИТАНЦИИ ИСТОЧНИКОВ":"RECENT PROVIDER WITNESSES"}</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {seen.map(x=><article className="min-w-0 rounded-xl border border-white/10 bg-black/25 p-4" key={x.proofId+"-"+x.venue}>
       <div className="flex items-center justify-between gap-2"><b className="text-xs font-extrabold text-white">{x.symbol}</b><span className="text-[10px] font-semibold text-[#ffbea5]">{x.venue}</span></div>
       <div className="mt-3 flex items-baseline justify-between gap-3"><span className="text-[10px] text-white/50">BID / ASK</span><b className="break-all text-xs text-white/85">{x.bid} / {x.ask}</b></div>
       <div className="mt-1 flex items-baseline justify-between gap-3"><span className="text-[10px] text-white/50">SPREAD</span><b className="text-sm text-[#ffc1ac]">{fmt(x.spreadBps)}</b></div>
       <p className="mt-3 text-[10px] leading-5 text-white/50">SOURCE {displayDate(x.providerTime,ru)}<br/>DB +{x.lagSeconds.toFixed(1)}s AFTER VETO PUBLISH</p>
       <small className="mt-2 block truncate text-[10px] text-white/35">SHA256 {x.sha256}</small>
      </article>)}
      </div>
    </div>}
   <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#ffa07b]/30 bg-[#fda37c]/[.06] p-4">
     <ShieldAlert size={20} className="shrink-0 text-[#ffc5a6]"/>
     <div><b className="text-xs font-extrabold text-[#ffceb6]">{ru?"Наблюдение ≠ сделка":"Observed quote ≠ executable fill"}</b>
     <p className="mt-1 text-xs leading-6 text-white/55">{ru
      ?"Это цена стакана через некоторое время после решения, не в момент исполнения. Нет независимой криптографической подписи биржи, комиссий, funding, подтверждённой ликвидности, доходности или предотвращённых убытков. Отказ биржи оставляет пустое наблюдение."
      :"The snapshot is taken after a signal, not at execution. Exchanges do not cryptographically sign the response. Fees, funding, real fillable liquidity, PnL and avoided losses remain unverified. Provider failure leaves a missing observation."}</p></div>
   </div>
   <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
    <span className="flex items-center gap-2 text-[11px] text-white/45"><Database size={14}/> READ-ONLY PUBLIC EVIDENCE · NO ORDERS</span>
    <Link to="/research-prospective" className="flex items-center gap-1.5 text-xs font-bold text-[#ffc0a7]">
      {ru?"Отдельный научный протокол MR-05":"Separate MR-05 research protocol"} <ArrowUpRight size={14}/></Link>
   </div>
 </section>;
}
