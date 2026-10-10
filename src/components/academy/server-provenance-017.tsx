import {useEffect,useState} from "react";
import {Link} from "@tanstack/react-router";
import {CloudDownload,Database,LockKeyhole,ShieldAlert,ShieldCheck,UploadCloud} from "lucide-react";
import {supabase} from "@/lib/supabase";
import type {AcademyLanguage} from "@/lib/academy-language";
import {createDiscoveryCapsule,replayDiscoveryCapsule} from "@/domain/education/discovery-capsule";
import {
 SOURCE_MAX_BARS,PROVENANCE_PROTOCOL,type ProvenanceEvidence017,
} from "@/domain/education/server-source-replay-017";

const LABELS={
 ru:{
  pre:"SCIENTIFIC PROVENANCE 017 · SERVER-SIDE REPLAY",title:"ПРОВЕРКА РЕАЛЬНОГО ИСТОЧНИКА",
  description:"Сервер VETO самостоятельно повторно загружает историю свечей через публичный HTTPS API Binance USDⓈ-M и сверяет каждое значение времени и цены с вашей научной капсулой Discovery 011. После совпадения он заново рассчитывает модель.",
  warning:"Это не криптографическая подпись Binance, не юридически удостоверенный архив и не сертификация независимого исследователя. HTTPS показывает полученные сервером ответы публичного API на момент запроса; биржа может изменить исторические свечи. Ни статистическая значимость, ни прибыльная торговля не подтверждаются.",
  restrict:"Только BTC, ETH, SOL perpetual 1h с заявленным источником Binance USDⓈ-M. За один вызов проверяется 200–750 завершённых часовых свечей. При географической блокировке, HTTP 451, 429, тайм-ауте или неполном ответе система возвращает ошибку — никаких подставных цен.",
  source:"01 / НАУЧНАЯ КАПСУЛА",selected:"Исходный JSON используется из панели Evidence Review 014 выше.",
  from:"Исходная капсула",none:"Сначала загрузите капсулу Discovery 011 выше.",
  cut:"Исходная серия длиннее 750 свечей. Для строгой серверной проверки создаётся НОВОЕ ограниченное исследование из последних 500 свечей — не доказательство исходного полного эксперимента. Сохраните новую капсулу отдельно.",
  prepare:"Подготовить новую капсулу на 500 свечей",prepared:"НОВЫЙ ПРОТОКОЛ / 500 ПОСЛЕДНИХ СВЕЧЕЙ",export:"Экспортировать новую капсулу (.json)",
  verify:"02 / ЗАПРОС К СЕРВЕРУ",check:"Сверить с Binance и пересчитать на сервере",
  checking:"Выполняется серверная проверка...",sign:"Для серверной сверки необходим авторизованный аккаунт VETO.",
  login:"Войти в VETO",response:"03 / РЕЗУЛЬТАТ",empty:"Сначала загрузите и подготовьте допустимую капсулу.",
  success:"СЕРВЕР СВЕРИЛ ЦЕНЫ И ПЕРЕСЧИТАЛ МАТЕМАТИКУ · НЕ АТТЕСТОВАНО",
  failed:"Источник или исследование не подтверждены",rows:"Совпавшие свечи",model:"Модель",utc:"Время проверки (сервер)",hash:"SHA-256 данных",
  note:"Результат сейчас возвращается в браузер, но НЕ записывается автоматически в центральную базу данных и НЕ является подписанным сертификатом. Исходные цены не сохраняются сервером.",
  download:"Сохранить локальную квитанцию сервера (.json)",
 },
 en:{
  pre:"SCIENTIFIC PROVENANCE 017 · SERVER-SIDE REPLAY",title:"INDEPENDENT SERVER SOURCE REFETCH",
  description:"The VETO server independently re-fetches public Binance USDⓈ-M candles over HTTPS and compares each timestamp/close to your Discovery 011 capsule. If they match, it independently replays the mathematical study.",
  warning:"Not a Binance cryptographic signature, independently timestamped archive or independent scientific certification. HTTPS only shows what the server received from a public API at request time. Historical bars may be revised. No statistical significance or trading profit is established.",
  restrict:"Only BTC/ETH/SOL perpetual 1h claimed from Binance USDⓈ-M, 200–750 closed hours per call. Geo-blocking, HTTP 451/429, timeout or partial source response fails closed. No artificial fallback prices.",
  source:"01 / SOURCE CAPSULE",selected:"Uses the Discovery 011 capsule selected in Evidence Review above.",
  from:"Original capsule",none:"Load a Discovery 011 capsule above to begin.",
  cut:"The original study exceeds 750 candles. A NEW 500-bar sub-study will be created from the final prices. It does not confirm the complete older study. Save this new capsule separately.",
  prepare:"Build a new 500-bar research capsule",prepared:"NEW SUB-STUDY / FINAL 500 CANDLES",export:"Export sub-study capsule (.json)",
  verify:"02 / SERVER VERIFICATION",check:"Refetch Binance candles and recalculate on server",checking:"Checking provider from server...",sign:"Sign in to VETO to request server-side verification.",
  login:"Sign in",response:"03 / REVIEW OUTCOME",empty:"Select and prepare an eligible capsule above.",
  success:"SERVER PRICE MATCH AND MATHEMATICAL REPLAY PASSED · NOT ATTESTED",
  failed:"Data origin or math could not be verified",rows:"Matched candles",model:"Model",utc:"Server observation time",hash:"Source SHA-256",
  note:"The result is returned to your browser, NOT automatically stored in the central database or independently signed. Raw candles are not retained on the server.",
  download:"Export local server observation receipt (.json)",
 },
 hy:{
  pre:"SCIENTIFIC PROVENANCE 017 · ՍԵՐՎԵՐԱՅԻՆ ՎԵՐԱՀԱՇՎԱՐԿ",title:"ԻՐԱԿԱՆ ԱՂԲՅՈՒՐԻ ՍՏՈՒԳՈՒՄ",
  description:"VETO սերվերը HTTPS-ով կրկին բեռնում է Binance USDⓈ-M-ի հանրային մոմերը, համեմատում ժամանակները և գները Discovery 011 փաթեթի հետ, ապա կրկին կատարում է մաթեմատիկական հաշվարկը։",
  warning:"Սա Binance-ի թվային ստորագրություն, անկախ ժամանակագրական արխիվ կամ գիտական հաստատում չէ։ Սա միայն սերվերի կողմից հանրային API-ի պատասխանների ստուգումն է։ Առևտրային շահույթ չի ապացուցվում։",
  restrict:"Միայն Binance USDⓈ-M BTC/ETH/SOL perpetual 1h, 200–750 ավարտված մոմ։ HTTP 451/429, հասանելիության և տվյալների սխալները մերժվում են։ Սինթետիկ փոխարինումներ չկան։",
  source:"01 / ՀԵՏԱԶՈՏՈՒԹՅԱՆ ՓԱԹԵԹ",selected:"Օգտագործվում է Evidence Review-ի վերևի փաթեթը։",
  from:"Սկզբնական փաթեթ",none:"Նախ ներբեռնեք Discovery 011 փաթեթը վերևում։",
  cut:"Սկզբնական շարքը 750-ից երկար է։ Կստեղծվի նոր 500-մոմանոց ուսումնասիրություն։ Սա չի հաստատում ամբողջ սկզբնական փորձը։",
  prepare:"Պատրաստել 500 մոմանոց նոր փաթեթ",prepared:"ՆՈՐ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆ / 500 ՄՈՄ",export:"Պահպանել նոր փաթեթը (.json)",
  verify:"02 / ՍԵՐՎԵՐԱՅԻՆ ՍՏՈՒԳՈՒՄ",check:"Ստուգել Binance-ում և վերահաշվարկել",checking:"Ստուգվում է...",sign:"Սերվերային ստուգման համար պետք է մուտք գործել VETO։",
  login:"Մուտք գործել",response:"03 / ԱՐԴՅՈՒՆՔ",empty:"Նախ պատրաստեք համապատասխան փաթեթ։",
  success:"ՍԵՐՎԵՐԻ ԳՆԵՐԸ ՀԱՄԸՆԿԵԼ ԵՆ · ԱՆԿԱԽ ՎԿԱՅԱԳՐՈՒՄ ՉԿԱ",
  failed:"Աղբյուրը կամ մաթեմատիկան չեն հաստատվել",rows:"Համընկած մոմեր",model:"Մոդել",utc:"Ստուգման ժամանակը",hash:"SHA-256",
  note:"Արդյունքը վերադարձվում է միայն բրաուզեր։ Այն ավտոմատ չի պահպանվում սերվերում կամ անկախ ստորագրությամբ չի հաստատվում։",
  download:"Պահպանել տեղական արձանագրությունը (.json)",
 },
} as const satisfies Record<AcademyLanguage,Record<string,string>>;

export function ServerProvenancePanel({language,originalCapsule}:{
 language:AcademyLanguage;originalCapsule:string|null;
}){
 const t=LABELS[language];
 const [prepared,setPrepared]=useState<string|null>(null);
 const [variant,setVariant]=useState<"original"|"subset"|null>(null);
 const [error,setError]=useState("");
 const [result,setResult]=useState<ProvenanceEvidence017|null>(null);
 const [busy,setBusy]=useState(false),[account,setAccount]=useState<boolean|null>(null);
 useEffect(()=>{
   setPrepared(null);setVariant(null);setError("");setResult(null);
 },[originalCapsule]);
 useEffect(()=>{
   if(!supabase){setAccount(false);return;}
   let live=true;
   void supabase.auth.getUser().then(x=>{if(live)setAccount(Boolean(x.data.user&&!x.error));})
     .catch(()=>{if(live)setAccount(false);});
   return ()=>{live=false;};
 },[]);
 async function prepare(){
   if(!originalCapsule)return;
   setError("");setResult(null);setPrepared(null);setVariant(null);
   try{
    const raw=JSON.parse(originalCapsule) as {payload?:{source?:{originalLabel?:string}}};
    const replay=await replayDiscoveryCapsule(originalCapsule);
    const source=raw.payload?.source?.originalLabel;
    if(replay.originalCategory!=="venue"||
      !/^BINANCE USDⓈ-M · (BTC|ETH|SOL) PERPETUAL · 1H · PUBLIC READ ONLY$/.test(source??""))
      throw new Error("Only Binance BTC/ETH/SOL 1H public venue capsule is supported");
    const originalCount=replay.series.rows.length;
    if(originalCount<200)throw new Error("Need at least 200 hourly candles");
    if(originalCount<=SOURCE_MAX_BARS){
      setPrepared(originalCapsule);setVariant("original");return;
    }
    const subset={kind:"venue" as const,label:source!,rows:replay.series.rows.slice(-500)};
    const newCapsule=JSON.stringify(await createDiscoveryCapsule(subset));
    setPrepared(newCapsule);setVariant("subset");
   }catch(e){setError(e instanceof Error?e.message:"Invalid source");}
 }
 async function verify(){
   if(!prepared||busy)return;
   setError("");setResult(null);setBusy(true);
   try{
    if(!supabase)throw new Error("VETO Auth is not available");
    const {data:session,error:sessionError}=await supabase.auth.getSession();
    if(sessionError||!session.session?.access_token)
      throw new Error("ACCOUNT_REQUIRED — sign in to VETO");
    const response=await fetch("/api/frontier-provenance",{
      method:"POST",cache:"no-store",headers:{
        "Content-Type":"application/json","Authorization":"Bearer "+session.session.access_token,
      },body:JSON.stringify({capsule:prepared}),
    });
    const body=await response.json() as {
      ok:boolean;code?:string;evidence?:ProvenanceEvidence017;
    };
    if(!response.ok||!body.ok||!body.evidence)
      throw new Error(body.code??"SOURCE_PROVIDER_UNAVAILABLE");
    if(body.evidence.protocol!==PROVENANCE_PROTOCOL||
      body.evidence.status!=="SERVER_REFETCH_MATCHED_UNATTESTED"||
      body.evidence.canTrade!==false||
      body.evidence.statisticalValidation!==false||
      body.evidence.sourceDigitallySigned!==false)
      throw new Error("Unexpected provenance contract; display rejected");
    setResult(body.evidence);
   }catch(e){setError(e instanceof Error?e.message:"Verification failed");}
   finally{setBusy(false);}
 }
 function download(value:unknown,name:string){
   const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));
   const a=document.createElement("a");a.href=url;a.download=name;
   document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1200);
 }
 return <section id="server-provenance" className="mt-8 scroll-mt-24 rounded-2xl border border-[#ff614a]/30 bg-[radial-gradient(circle_at_100%_0%,rgba(255,97,74,.07),transparent_53%),#0c0e11] p-5 sm:p-8">
  <p className="flex items-center gap-2 text-[10px] font-black tracking-[.14em] text-[#ff987f]"><Database className="size-4"/>{t.pre}</p>
  <h2 className="mt-4 text-2xl font-black tracking-[-.05em] sm:text-3xl">{t.title}</h2>
  <p className="mt-4 text-xs leading-8 text-white/70">{t.description}</p>
  <p className="mt-4 border-l-2 border-[#ff614a] pl-4 text-[11px] leading-7 text-white/50">{t.warning}</p>
  <p className="mt-3 text-[11px] leading-7 text-white/45">{t.restrict}</p>
  <div className="mt-7 grid gap-5 lg:grid-cols-2">
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.02] p-5">
      <h3 className="text-[11px] font-black tracking-[.12em] text-[#ff947d]">{t.source}</h3>
      <p className="mt-4 text-xs leading-6 text-white/65">{t.selected}</p>
      {!originalCapsule?<p className="mt-5 text-xs text-[#ffb1a1]">{t.none}</p>:<>
        <p className="mt-3 font-mono text-[11px] text-white/45">{t.from}: {new TextEncoder().encode(originalCapsule).byteLength} bytes</p>
        <button type="button" disabled={busy} onClick={()=>void prepare()} className="mt-5 min-h-12 w-full rounded-xl border border-[#ff614a]/50 px-4 text-xs font-bold hover:bg-[#ff614a]/10">{t.prepare}</button>
        {variant==="subset"&&<p className="mt-4 border-l-2 border-[#ff614a] pl-3 text-[11px] leading-6 text-[#ffac99]">{t.cut}</p>}
        {variant==="subset"&&prepared&&<button type="button" onClick={()=>download(JSON.parse(prepared),"veto-discovery-bounded-017.json")}
          className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#ff614a]/15 px-3 text-xs font-bold text-[#ffb3a1] hover:bg-[#ff614a]/20">
          <CloudDownload className="size-4"/>{t.export}</button>}
        {prepared&&<p className="mt-4 flex items-center gap-2 text-[11px] text-[#ffb3a1]"><ShieldCheck className="size-4"/>{variant==="subset"?t.prepared:"CAPSULE READY"}</p>}
      </>}
    </div>
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.02] p-5">
      <h3 className="text-[11px] font-black tracking-[.12em] text-[#ff947d]">{t.verify}</h3>
      <p className="mt-4 text-[11px] leading-7 text-white/50">{t.note}</p>
      {account===false&&<div className="mt-5 flex flex-wrap items-center gap-3">
        <p className="text-xs text-white/60">{t.sign}</p>
        <Link to="/auth" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-bold text-white/75"><LockKeyhole className="size-4"/>{t.login}</Link>
      </div>}
      <button type="button" disabled={!prepared||busy} onClick={()=>void verify()}
        className="mt-5 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#ff614a] px-4 text-center text-xs font-black text-[#1d0804] hover:bg-[#ff806e] disabled:cursor-not-allowed disabled:opacity-35">
        <UploadCloud className="size-5"/>{busy?t.checking:t.check}
      </button>
    </div>
  </div>
  <div className="mt-6 rounded-xl border border-white/10 bg-white/[.025] p-5">
    <h3 className="text-[11px] font-black tracking-[.12em] text-[#ff947d]">{t.response}</h3>
    {!result&&!error&&<p className="mt-5 text-xs text-white/45">{t.empty}</p>}
    {error&&<p role="alert" className="mt-5 flex items-start gap-3 rounded-lg border border-[#ff614a]/40 bg-[#ff614a]/10 p-4 text-xs leading-6 text-[#ffb3a1]">
      <ShieldAlert className="mt-1 size-4 shrink-0"/>{t.failed}: {error}</p>}
    {result&&<>
      <p role="status" className="mt-5 flex items-center gap-2 rounded-lg border border-[#ff614a]/40 bg-[#ff614a]/10 p-4 text-xs font-black leading-6 text-[#ffbaa8]">
        <ShieldCheck className="size-5 shrink-0"/>{t.success}</p>
      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
        {([[t.rows,String(result.comparedBars)],[t.model,result.discoveryModel],
          [t.utc,result.recheckedAt],[t.hash,result.observedSourceSha256]] as const)
          .map(([title,value])=><div key={title} className="min-w-0 rounded-lg border border-white/10 bg-[#08090b] p-3">
            <p className="text-[11px] text-white/45">{title}</p><p className="mt-3 break-all font-mono text-xs text-white/75">{value}</p>
          </div>)}
      </div>
      <button type="button" onClick={()=>download({
        disclaimer:"SELF-SUBMITTED UNSIGNED HTTPS SERVER OBSERVATION, NOT AN EXCHANGE DIGITAL SIGNATURE, BLIND HOLDOUT OR VALIDATED ALPHA",
        evidence:result,
      },"veto-server-provenance-017-unattested.json")}
        className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-lg border border-[#ff614a]/40 px-4 text-xs font-bold text-[#ffb5a2] hover:bg-[#ff614a]/10">
        <CloudDownload className="size-4"/>{t.download}</button>
    </>}
  </div>
 </section>;
}
