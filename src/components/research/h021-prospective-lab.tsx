import {useEffect,useMemo,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowRight,ArrowUpRight,BookOpen,CalendarClock,CheckCircle2,Database,Download,FlaskConical,LockKeyhole,ShieldAlert,Timer} from "lucide-react";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {H024QuoteWitnessPanel} from "@/components/research/h024-quote-witness-panel";
import {fetchH020MinuteWindow} from "@/data/market/h020-event-minute";
import {evaluateH020Window,studyH020,type H020Outcome,type H020Selection,type H020Symbol,type H020Venue,H020_HORIZONS} from "@/domain/research-h020-event-minute";
import {H021_ID,projectH021,serializeH021,type H021ProtocolRaw,type H021ReceiptRaw} from "@/domain/research-h021-prospective-ledger";

const ASSETS=["BTC","ETH","SOL"] as const;
const VENUES=["Binance USDⓈ-M","Hyperliquid"] as const;
const fmt=(n:number,ru:boolean)=>n.toLocaleString(ru?"ru-RU":"en-US");
const date=(n:number|null,ru:boolean)=>n===null?"—":new Date(n).toLocaleString(ru?"ru-RU":"en-US",{
 timeZone:"UTC",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",
})+" UTC";
const bps=(n:number|null)=>n===null?"—":(n>0?"+":"")+n.toFixed(2)+" bps";
function M({label,value,detail}:{label:string;value:string;detail:string}){
 return <article className="min-w-0 rounded-2xl border border-white/10 bg-[#121418] p-5 sm:p-6">
   <span className="block text-[10px] font-bold uppercase tracking-[.09em] text-white/50">{label}</span>
   <strong className="mt-3 block break-words text-[clamp(1.4rem,2.8vw,2.9rem)] font-extrabold tracking-[-.055em] text-white">{value}</strong>
   <small className="mt-2 block text-[11px] leading-5 text-white/45">{detail}</small>
 </article>;
}
export function H021ProspectiveLab({ru}:{ru:boolean}){
 const [asset,setAsset]=useState<H020Symbol>("BTC");
 const [venue,setVenue]=useState<H020Venue>("Binance USDⓈ-M");
 const [clock,setClock]=useState(0);
 const [runState,setRunState]=useState<"IDLE"|"RUNNING"|"DONE">("IDLE");
 const [done,setDone]=useState(0);
 const [errors,setErrors]=useState(0);
 const [outcomes,setOutcomes]=useState<H020Outcome[]>([]);
 const [frozen,setFrozen]=useState<H020Selection|null>(null);
 const abort=useRef<AbortController|null>(null),run=useRef(0);
 useEffect(()=>{setClock(Date.now());const interval=window.setInterval(()=>setClock(Date.now()),60_000);return()=>{
   run.current++;abort.current?.abort();window.clearInterval(interval);
 };},[]);
 const protocol=usePublicEvidence<H021ProtocolRaw>(
  "/veto_research_h021_protocol?select=protocol_id,registered_at,first_eligible_created_at,captured_source,frozen_controls,independent_market_capture,external_source_attested,validated_alpha,trading_enabled&protocol_id=eq."+H021_ID+"&limit=1",
  60_000,
 );
 const receipts=usePublicEvidence<H021ReceiptRaw>(
  "/veto_research_h021_events?select=proof_id,protocol_id,proof_slug,symbol,direction,ledger_observed_at,ledger_created_at,captured_at,summary_code,model_version,ledger_fingerprint,receipt_type,external_market_capture,validated_alpha,trading_enabled&order=captured_at.desc&limit=500",
  60_000,
 );
 const transport=protocol.transport==="CONNECTING"||receipts.transport==="CONNECTING"?"CONNECTING":
  protocol.transport==="DEGRADED"||receipts.transport==="DEGRADED"?"DEGRADED":
  protocol.transport==="MISSING_ENV"||receipts.transport==="MISSING_ENV"?"MISSING_ENV":"READY";
 const report=useMemo(()=>clock?projectH021(protocol.rows[0]??null,receipts.rows,clock):null,
  [clock,protocol.rows,receipts.rows]);
 const available=report?.cases.filter(x=>x.symbol===asset)??[];
 function reset(){run.current++;abort.current?.abort();setRunState("IDLE");setDone(0);setErrors(0);setOutcomes([]);setFrozen(null);}
 function pickAsset(x:H020Symbol){if(asset===x)return;reset();setAsset(x);}
 function pickVenue(x:H020Venue){if(venue===x)return;reset();setVenue(x);}
 async function loadPrices(){
  if(!report||report.status==="INVALID_RECEIPTS"||report.status==="INVALID_PROTOCOL"||transport!=="READY"||!available.length)return;
  run.current++;abort.current?.abort();
  const cycle=run.current,control=new AbortController();abort.current=control;
  const picked=[...available];
  const counts={vetoStarts:picked.filter(e=>e.direction==="WAIT_TO_VETO").length,vetoReleases:picked.filter(e=>e.direction==="VETO_TO_WAIT").length};
  const source:H020Selection={events:picked,scanned:picked.length,invalid:0,unusable:0,candidates:counts,counts};
  setFrozen(source);setRunState("RUNNING");setOutcomes([]);setErrors(0);setDone(0);
  const results:H020Outcome[]=[];let unavailable=0;
  for(const [i,e] of picked.entries()){
   if(control.signal.aborted||cycle!==run.current)return;
   try {
    const market=await fetchH020MinuteWindow(e,venue,control.signal);
    const evaluated=evaluateH020Window(e,market);
    if(evaluated)results.push(evaluated);
    else unavailable++;
   }catch(err){
    if(control.signal.aborted||cycle!==run.current)return;
    unavailable++;
   }
   if(control.signal.aborted||cycle!==run.current)return;
   setDone(i+1);setErrors(unavailable);
  }
  setOutcomes(results);setRunState("DONE");
 }
 const study=useMemo(()=>frozen&&runState==="DONE"?studyH020(frozen,outcomes,venue,asset):null,
  [frozen,outcomes,runState,venue,asset]);
 function exportReceipt(){
  if(!report||typeof window==="undefined")return;
  const json={...serializeH021(report),optionalLaterMarketPriceAudit:study??null,
   economicTruth:"DB receipt is prospective; market history fetched AFTER outcome, not exchange-attested at registration."};
  const blob=new Blob([JSON.stringify(json,null,2)+"\n"],{type:"application/json"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;
  link.download="veto-h021-prospective-receipts-"+new Date().toISOString().slice(0,10)+".json";
  document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const status=transport!=="READY"?transport:report?.status??"CONNECTING";
 const blocked=status==="INVALID_PROTOCOL"||status==="INVALID_RECEIPTS"||transport!=="READY";
 return <section id="h021" aria-labelledby="h021-title" className="mt-10 scroll-mt-24 border-t border-white/15 py-12 sm:mt-20 sm:py-20">
  <div className="flex flex-wrap items-start justify-between gap-8">
   <div className="max-w-4xl">
    <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[.13em] text-[#ff9986]"><CalendarClock size={17}/> FINANCIAL FRONTIER / H021 · FORWARD REGISTRATION</div>
    <h2 id="h021-title" className="mt-5 text-[clamp(2.65rem,6vw,6.4rem)] font-black leading-[.95] tracking-[-.075em]">BEFORE <span className="text-[#ff9580]">THE OUTCOME.</span></h2>
    <p className="mt-5 max-w-[860px] text-[14px] leading-8 text-white/60">{ru
      ?"Теперь регистрируем новые события VETO по часам базы данных — до того, как сформируется последующая часовая цена. Публикация фиксируется необратимо. Реальную минутную цену можно проверить позже, отдельно, без доступа к торговому аккаунту."
      :"Fresh VETO state transitions are now eligible for immutable database-clock capture BEFORE their subsequent 60-minute price outcome. Later public minute candles can be inspected separately, without trading-account access."}</p>
   </div>
   <div className="flex max-w-xs flex-col gap-2 rounded-2xl border border-[#f6a58d]/25 bg-[#ff8c6a]/[.05] p-5">
    <LockKeyhole size={21} className="text-[#ffb397]"/>
    <strong className="text-xs font-extrabold tracking-[.08em] text-[#ffbba6]">DB CLOCK ≠ EXCHANGE ATTESTATION</strong>
    <span className="text-xs leading-6 text-white/55">{ru?"Источник событий — VETO. Биржевой источник будущих свечей не фиксируется базой в момент события. Это пока не доказательство торгового преимущества.":"Event publisher is VETO. Future exchange candles are not captured by this DB job. This is not a verified trading advantage."}</span>
   </div>
  </div>
  <div className="mt-7 rounded-[22px] border border-white/15 bg-gradient-to-br from-[#17191e] via-[#121419] to-[#0a0b0d] p-4 sm:p-8">
   <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-extrabold tracking-[.09em] text-white/55">
    <span>01 / SERVER-CLOCK PROTOCOL</span>
    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-2" data-status={status}>
      <i className={"h-2 w-2 rounded-full "+(status==="CAPTURING_NEW_EVENTS"?"bg-emerald-300":"bg-amber-300")}/>{status}</span>
   </div>
   <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <M label={ru?"ЗАРЕГИСТРИРОВАНО НА СЕРВЕРЕ":"SERVER REGISTRATION"} value={date(report?.registeredAt??null,ru)} detail={ru?"Время базы, не вашего браузера":"DB receipt, not client clock"}/>
    <M label={ru?"ПЕРВОЕ РАЗРЕШЁННОЕ СОБЫТИЕ":"FIRST ELIGIBLE PUBLICATION"} value={date(report?.firstEligibleAt??null,ru)} detail={ru?"Только новые записи после регистрации":"Past events cannot be enrolled"}/>
    <M label={ru?"ПРОВЕРЕННЫЕ КВИТАНЦИИ":"APPEND-ONLY EVENT RECEIPTS"} value={fmt(report?.accepted??0,ru)} detail={ru?"Записи, фактически сохранённые сервером":"Actually stored, not scheduled guesses"}/>
    <M label={ru?"ДОСТУПНЫЕ ДЛЯ МИНУТ":"MATURE MARKET AUDIT CASES"} value={fmt(report?.eligibleFor60m??0,ru)} detail={ru?"Завершено 60 минут; только доступное API-окно":"60min elapsed; API-history limited"}/>
   </div>
   <div className="mt-5 grid gap-3 lg:grid-cols-3">
    {[
      {n:"01",title:"REGISTER",ok:!!report?.registeredAt,desc:ru?"Заморозить протокол по времени базы":"Freeze by DB clock"},
      {n:"02",title:"RECORD",ok:!!report?.accepted,desc:ru?"Новые события, максимум 120 секунд до квитанции":"Fresh publisher events, ≤120s DB receipt"},
      {n:"03",title:"REVIEW",ok:!!study?.complete,desc:ru?"Позднее сверить рыночные свечи, без торговли":"Later public candle audit, no orders"},
    ].map(x=><div className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/20 p-4" key={x.n}>
      <span className="text-sm font-black text-[#ff9a82]">{x.n}</span>
      <div><strong className="text-xs font-bold tracking-[.08em] text-white">{x.title}</strong><p className="mt-1 text-[11px] leading-5 text-white/45">{x.desc}</p></div>
      {x.ok&&<CheckCircle2 size={16} className="ml-auto shrink-0 text-emerald-300"/>}
    </div>)}
   </div>
   {report?.rejected? <div className="mt-4 flex gap-2 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-[#ffb19a]"><ShieldAlert size={16}/>{ru?"Некорректные квитанции, результаты блокируются":"Invalid DB receipts; results are blocked"}: {report.rejected}</div>:null}
   {status==="NOT_REGISTERED"&&<p className="mt-4 text-sm text-[#ffc4a8]">{ru?"H021 не зарегистрирован в production-базе. Ретроспективные события не показываются как будущие.":"H021 is not registered in the production database. Historical events are never relabeled as prospective."}</p>}
   {status==="AWAITING_FUTURE_EVENTS"&&<p className="mt-4 text-sm leading-6 text-white/55">{ru?"Регистрация есть, но новых подтверждённых событий после неё ещё нет. Это настоящий ноль сохранённых наблюдений, не сбой и не проигрыш.":"Registered. No new captured events yet. This is genuine absence of recorded prospective observations—not failure or loss."}</p>}
   {report?.outsideMarketHistory?<p className="mt-3 text-xs text-white/45">{ru?"История цен может быть недоступна для старых квитанций":"Provider candle history may no longer cover older receipts"}: {report.outsideMarketHistory}</p>:null}
  </div>
  <div className="mt-5 rounded-[22px] border border-white/15 bg-[#0c0e11] p-4 sm:p-8">
   <div className="flex flex-wrap items-start justify-between gap-5">
    <div className="max-w-2xl"><div className="text-[11px] font-extrabold tracking-[.12em] text-[#ff9b85]">02 / OPTIONAL INDEPENDENT PRICE LOOKUP</div>
     <h3 className="mt-2 text-[clamp(1.35rem,3vw,2.5rem)] font-extrabold tracking-[-.045em]">{ru?"Проверить будущую цену — после факта":"Inspect subsequent prices, after the fact"}</h3>
     <p className="mt-3 text-xs leading-6 text-white/55">{ru
      ?"Фиксация события действительно предшествует движению цены. Но сами цены загружаются сейчас из публичного API, а не были сохранены сервером в момент события. Отделяем эти две категории доказательств."
      :"The recorded transition precedes its future outcome. However candles are retrieved NOW from public APIs, not stored by the server at the event time. These are different evidence classes."}</p></div>
    <span className="inline-flex items-center gap-2 rounded-full border border-[#ff987c]/25 px-4 py-2 text-[10px] font-bold tracking-[.08em] text-[#ffb5a0]"><Database size={14}/> PUBLIC SOURCES ONLY</span>
   </div>
   <div className="mt-6 flex flex-wrap gap-6">
    <div><small className="mb-2 block text-[10px] font-bold tracking-[.1em] text-white/45">ASSET</small>
     <div className="flex flex-wrap gap-2">{ASSETS.map(x=><button key={x} type="button" aria-pressed={asset===x} onClick={()=>pickAsset(x)} className={"rounded-lg border px-4 py-2.5 text-xs font-bold "+(asset===x?"border-[#ff9980] bg-[#ff9980]/15 text-[#ffbda9]":"border-white/15 bg-white/[.03] text-white/60")}>{x}</button>)}</div></div>
    <div><small className="mb-2 block text-[10px] font-bold tracking-[.1em] text-white/45">PUBLIC VENUE</small>
     <div className="flex flex-wrap gap-2">{VENUES.map(x=><button key={x} type="button" aria-pressed={venue===x} onClick={()=>pickVenue(x)} className={"rounded-lg border px-4 py-2.5 text-xs font-bold "+(venue===x?"border-[#ff9980] bg-[#ff9980]/15 text-[#ffbda9]":"border-white/15 bg-white/[.03] text-white/60")}>{x}</button>)}</div></div>
   </div>
   <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
    <span className="text-xs text-white/55">{ru?"Подходящих событий":"Available registered cases"}: <b className="text-white">{available.length}</b> / 12 · {ru?"Выполняются ≤12 проверок с публичного API":"≤12 bounded public API reads"}</span>
    <button type="button" onClick={loadPrices} disabled={blocked||!available.length||runState==="RUNNING"}
     className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#ff967d] px-5 py-3 text-xs font-extrabold text-[#181113] transition hover:bg-[#ffbda7] disabled:cursor-not-allowed disabled:opacity-35">
      <Timer size={16}/>{runState==="RUNNING"?(ru?"ПРОВЕРЯЕМ...":"CHECKING..."):(ru?"СВЕРИТЬ 60 МИНУТ ЦЕНЫ":"AUDIT 60 MINUTES OF PRICES")}<ArrowRight size={15}/></button>
   </div>
   {runState==="RUNNING"&&<div className="mt-4 text-xs text-white/60">{ru?"Проверено":"Checked"}: {done}/{frozen?.events.length??0} · {ru?"нет источника":"missing"}: {errors}</div>}
   {study&&<div className="mt-6">
     <div className="flex flex-wrap items-center justify-between gap-3"><strong className="text-lg font-extrabold text-white">{ru?"Сопоставление с ценами":"Delayed market price audit"}</strong><span className="text-xs font-bold text-[#ffbba4]">{study.status}</span></div>
     <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <M label="FROZEN CASES" value={String(study.selected)} detail="DB-receipted before outcomes"/>
      <M label="ACTUAL MARKET WINDOWS" value={String(study.complete)} detail="60 contiguous 1m venue bars"/>
      <M label="SOURCE GAPS" value={String(study.missing)} detail="Unobserved ≠ zero return"/>
      <M label="VENUE" value={venue} detail="Single-provider, unattested history"/>
     </div>
     <div className="mt-5 grid gap-3 lg:grid-cols-3">
      {H020_HORIZONS.map(h=><article key={h} className="rounded-2xl border border-white/15 bg-white/[.025] p-5">
       <header className="flex items-center justify-between"><b className="text-3xl font-black tracking-[-.06em] text-[#ffab95]">{h}<small className="ml-1 text-xs tracking-normal text-white/55">MIN</small></b><span className="text-[10px] font-bold tracking-[.07em] text-white/40">MARKET, NOT PNL</span></header>
       {(["WAIT_TO_VETO","VETO_TO_WAIT"] as const).map(direction=>{
        const s=study.summaries.find(x=>x.horizon===h&&x.direction===direction)!;
        return <div className="mt-4 border-t border-white/10 pt-3" key={direction}>
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-white/70">{direction==="WAIT_TO_VETO"?"WAIT → VETO":"VETO → WAIT"}</span><b className={"text-sm "+((s.meanBps??0)<0?"text-[#ffab93]":"text-[#a8dfbf]")}>{bps(s.meanBps)}</b></div>
          <div className="mt-2 h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-[#ff917b]" style={{width:(s.negativePct??0)+"%"}}/></div>
          <small className="mt-2 block text-[11px] text-white/45">{ru?"Отрицательных":"Negative intervals"} {s.negative}/{s.events}</small>
        </div>;
       })}
      </article>)}
     </div>
    </div>}
   <div className="mt-5 rounded-xl border border-[#f6ad7d]/30 bg-[#f6ad7d]/[.05] p-4 text-xs leading-6 text-[#dbb9a7]"><ShieldAlert size={18} className="mb-2 text-[#ffc1a0]"/>
    {ru?"Нельзя называть это финансовой доходностью или подтверждённым открытием. Квитанции создаёт наша БД, а цены загружаются позже. Нет зарегистрированных реальных сделок, исполнимых котировок, спредов, funding и независимой проверки."
      :"No verified edge or realized returns. DB receipts are first-party; price candles are retrieved later. No executed trades, executable quotes, spreads, funding, or independent external validation."}
   </div>
  </div>
  <div className="mt-5 rounded-2xl border border-white/10 bg-[#111216] p-5 sm:p-7">
   <div className="flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-2 text-[11px] font-black tracking-[.09em] text-[#ff9a86]"><FlaskConical size={16}/> 03 / IMMUTABLE PUBLIC RECEIPTS</div>
    <button type="button" disabled={!report} onClick={exportReceipt} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2.5 text-xs font-bold text-white/70 disabled:opacity-40"><Download size={15}/>{ru?"Экспорт протокола и квитанций":"Export protocol and receipts"}</button></div>
   <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
    {(report?.receipts.slice(0,9)??[]).map(x=><Link key={x.proofId} to="/live/$proofSlug" params={{proofSlug:x.slug}}
      className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-4 transition hover:border-[#ff9980]/40">
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold"><span className="text-[#ffb5a0]">{x.symbol}</span><span className="text-white/65">{x.direction==="WAIT_TO_VETO"?"WAIT→VETO":"VETO→WAIT"}</span></div>
      <p className="mt-2 break-words text-xs text-white/65">{date(x.publishedAt,ru)}</p>
      <p className="mt-1 text-[11px] text-white/40">DB receipt +{x.latencySec.toFixed(1)}s · {x.reason}</p>
      <div className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#ffb79d]">{ru?"Источник":"Source proof"} <ArrowUpRight size={13}/></div>
    </Link>)}
    {!report?.receipts.length&&<div className="col-span-full rounded-xl border border-dashed border-white/20 p-9 text-center text-xs leading-6 text-white/45">{ru?"Пока нет новых сохранённых событий. Результаты здесь не выдумываются.":"No new server-receipted events yet. No retrospective data passed off as prospective."}</div>}
   </div>
   <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4 text-xs text-white/45">
    <span>{ru?"Регистрируем события до будущего результата; цену проверяем отдельно.":"Capture events before future outcomes; audit prices separately."}</span>
    <Link to="/research-prospective" className="inline-flex items-center gap-2 font-bold text-[#ffb49e]"><BookOpen size={15}/> MR-05 {ru?"проспективный протокол":"prospective protocol"} <ArrowUpRight size={14}/></Link>
   </div>
  </div>
  <H024QuoteWitnessPanel ru={ru} h021={report}/>
 </section>;
}
