import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,Database,RefreshCw,ShieldAlert,ShieldCheck} from "lucide-react";

type Asset="BTC"|"ETH"|"SOL";
type PublicReadout={
  kind:string;requestedSymbol?:string;checkedAt?:string;sourceVerified?:boolean;status?:string;reason?:string;
  heartbeat?:{observedAt?:string|null;verified?:boolean};
  marketState?:{asOf?:string|null;verified?:boolean;label?:string|null;qualityScore?:number|null};
  marketSafety?:{asOf?:string|null;verified?:boolean;verdict?:string|null;safetyScore?:number|null};
  publishedModelAdmissions?:Array<{direction?:string;publishedAction?:string|null;asOf?:string|null;expiresAt?:string|null;
    confidenceOfModelPct?:number;reasonCodes?:string[]}>;
  authorizesTrade?:boolean;liveExchangeQuoteVerified?:boolean;verifiedLiveTradeDecisionAvailable?:boolean;
};
const safeTime=(value?:string|null)=>value&&Number.isFinite(Date.parse(value))?
  new Date(value).toLocaleTimeString("en-GB",{timeZone:"UTC",hour:"2-digit",minute:"2-digit",second:"2-digit"})+" UTC":"Not verified";
const card=(label:string,value:string,detail:string)=>(
  <div className="rounded-xl border border-white/10 bg-black/20 p-4" key={label}>
    <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-white/45">{label}</p>
    <p className="mt-3 text-xl font-semibold text-white">{value}</p>
    <p className="mt-2 text-[11px] leading-5 text-white/45">{detail}</p>
  </div>
);
export function VetoPublicAssetEvidence(){
  const [asset,setAsset]=useState<Asset>("BTC");
  const [readout,setReadout]=useState<PublicReadout|null>(null);
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState<string|null>(null);
  const [snapshotExpired,setSnapshotExpired]=useState(false);
  // No market polling: expire the displayed observation locally when the
  // evidence age or published model-admission expiry is reached.
  useEffect(()=>{
    if(!readout)return;
    const checked=Date.parse(readout.checkedAt??"");
    const expirationValues=(Array.isArray(readout.publishedModelAdmissions)?
      readout.publishedModelAdmissions:[])
      .map(row=>Date.parse(row.expiresAt??""))
      .filter(Number.isFinite);
    const expiresAt=Math.min(checked+15_000,...expirationValues);
    if(!Number.isFinite(expiresAt)){setSnapshotExpired(true);return;}
    const timer=window.setTimeout(()=>setSnapshotExpired(true),Math.max(0,expiresAt-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[readout]);
  async function check(symbol:Asset){
    if(busy)return;
    setAsset(symbol);setReadout(null);setFailure(null);setSnapshotExpired(false);setBusy(true);
    try{
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),12000);
      let res:Response;
      try{
        res=await fetch("/api/veto-public-readout?symbol="+symbol,{
          method:"GET",credentials:"omit",cache:"no-store",headers:{"Accept":"application/json"},
          signal:controller.signal,
        });
      }finally{clearTimeout(timeout)}
      if(!res.ok)throw Error("Read model unavailable (HTTP "+res.status+")");
      const body:unknown=await res.json();
      if(!body||typeof body!=="object"||Array.isArray(body))throw Error("Malformed public readout");
      const value=body as PublicReadout;
      if(value.kind!=="VETO_PUBLIC_READOUT_V1"||value.requestedSymbol!==symbol||
         value.authorizesTrade!==false||value.liveExchangeQuoteVerified!==false||
         value.verifiedLiveTradeDecisionAvailable!==false)
        throw Error("Public evidence could not be validated");
      if(!value.checkedAt||!Number.isFinite(Date.parse(value.checkedAt))||
         Math.abs(Date.now()-Date.parse(value.checkedAt))>30_000)
        throw Error("Public evidence timestamp is stale or invalid");
      setReadout(value);
    }catch(err){
      setFailure(err instanceof Error?err.message:"Public readout failed");
    }finally{setBusy(false)}
  }
  const verified=!snapshotExpired && readout?.sourceVerified===true &&
    readout.heartbeat?.verified===true &&
    readout.marketState?.verified===true &&
    readout.marketSafety?.verified===true;
  const observations=verified&&Array.isArray(readout?.publishedModelAdmissions)?
    readout.publishedModelAdmissions.filter(row=>row&&["WAIT","VETO","ENTER_LONG","ENTER_SHORT"].includes(row.publishedAction??"")).slice(0,2):[];
  return <section className="mt-12 rounded-2xl border border-white/10 bg-[#101217] p-6 sm:p-8" aria-labelledby="veto-asset-evidence-heading">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="max-w-2xl">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.19em] text-[#ff725c]">
          <Database className="h-4 w-4"/> PUBLIC WORKER / MODEL EVIDENCE
        </div>
        <h2 id="veto-asset-evidence-heading" className="mt-4 text-2xl font-semibold tracking-[-.04em] sm:text-3xl">
          See what VETO actually observed.
        </h2>
        <p className="mt-3 text-sm leading-7 text-white/55">
          A direct, date-stamped view of published market-state, safety and model observations.
          Not a live exchange price or trading recommendation.
        </p>
      </div>
      <div className="flex shrink-0 gap-2" role="group" aria-label="Choose crypto asset">
        {(["BTC","ETH","SOL"] as const).map(symbol=><button key={symbol} type="button"
          onClick={()=>check(symbol)} disabled={busy} aria-pressed={asset===symbol&&!!readout}
          className={`min-h-11 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50 ${asset===symbol&&readout?"border-[#ff553d] bg-[#ff553d]/10 text-[#ff8d76]":"border-white/15 text-white/70"}`}>
          {symbol}</button>)}
      </div>
    </div>
    <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-5">
      <button type="button" onClick={()=>check(asset)} disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#ff553d] px-4 text-xs font-bold text-black disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${busy?"animate-spin":""}`}/>{busy?"Loading dated evidence...":"Read "+asset+" evidence"}
      </button>
      <span className="text-[11px] text-white/40">{readout?.checkedAt??"Not checked"}</span>
    </div>
    <div aria-live="polite" aria-atomic="true">
      {failure?<div role="alert" className="mt-5 rounded-xl border border-[#ff553d]/30 bg-[#ff553d]/[.06] p-4 text-sm text-[#ff9e89]">
        <ShieldAlert className="mr-2 inline h-4 w-4"/>Evidence unavailable: {failure}. No VETO decision can be inferred.
      </div>:null}
      {readout?<div className="mt-5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {verified?<ShieldCheck className="h-5 w-5 text-emerald-400"/>:<ShieldAlert className="h-5 w-5 text-[#ff725c]"/>}
          {verified?"Public model evidence verified at request time":snapshotExpired?"Snapshot expired — refresh required":"Insufficient verified public evidence"}
        </div>
        {snapshotExpired?<p role="status" className="mt-3 rounded-xl border border-[#ff553d]/25 bg-[#ff553d]/[.06] p-3 text-xs text-[#ff987f]">
          This observation has expired. Previously displayed model actions have been hidden; run Read evidence to get new timestamps.
        </p>:null}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {card("Worker heartbeat",readout.heartbeat?.verified?"Recent":"Not verified",safeTime(readout.heartbeat?.observedAt))}
          {card("Market state",readout.marketState?.verified&&verified?readout.marketState.label??"Unknown":"Unknown",safeTime(readout.marketState?.asOf))}
          {card("Market safety",readout.marketSafety?.verified&&verified?readout.marketSafety.verdict??"Unknown":"Unknown",safeTime(readout.marketSafety?.asOf))}
        </div>
        <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-white/45">Published model observations</p>
          {observations.length===0?<p className="mt-3 text-sm text-white/60">No verified recent model observations available.</p>:
            <div className="mt-3 flex flex-wrap gap-2">{observations.map((row,index)=><div key={index} className="rounded-xl border border-[#ff553d]/30 bg-[#ff553d]/[.04] px-4 py-3">
              <p className="text-[10px] text-white/45">{row.direction?.toUpperCase()} / MODEL</p>
              <p className="mt-1 text-lg font-semibold text-[#ff8d76]">{row.publishedAction}</p>
              <p className="text-[10px] text-white/45">Observed {safeTime(row.asOf)} · Expires {safeTime(row.expiresAt)} · Not executable</p>
            </div>)}</div>}
        </div>
        <p className="mt-3 text-xs leading-6 text-white/45">
          Observed: {readout.reason??"unspecified"}. Published model status is not a current exchange quote, verified
          investment signal, future performance claim or authority to place an order.
        </p>
      </div>:null}
      {!readout&&!failure?<p className="mt-4 text-xs leading-6 text-white/45">Nothing requested. Choose a cryptocurrency and press Read evidence.</p>:null}
    </div>
    <a className="mt-5 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#ff8d76]"
      href={"/api/veto-public-readout?symbol="+asset} target="_blank" rel="noopener noreferrer">
      View original public JSON <ArrowUpRight className="h-4 w-4"/>
    </a>
    <p className="mt-3 flex items-start gap-2 text-xs leading-6 text-white/40"><Activity className="mt-1 h-4 w-4 shrink-0"/>
      No API keys or personal holdings. Independent remote ChatGPT MCP installation is still required for ChatGPT to call backend tools.
    </p>
  </section>;
}
