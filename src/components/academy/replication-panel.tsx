import {useEffect,useState} from "react";
import {Download,LockKeyhole,ShieldAlert,FlaskConical,UploadCloud} from "lucide-react";
import type {AcademyLanguage} from "@/lib/academy-language";
import type {CsvSeries} from "@/domain/education/research-lab";
import {readCloseCsv} from "@/domain/education/research-lab";
import {datasetDigest,REGISTRY_KEY,validateDiscoveryRegistry} from "@/lib/academy-hypothesis-registry";
import {
  freezeDiscoveryForReplication,evaluateReplication,
  REPLICATION_PROTOCOL,type FrozenReplicationPlan,type ReplicationEvidence,
} from "@/domain/education/replication-gate";

const STORAGE_KEY="veto.academy.replication.confirmation-reuse.v1";
const LOCALE={
  ru:{
    tag:"REPLICATION GATE / ПРОТОКОЛ 013 · БЕТА",
    intro:"Проверяем выбранную модель на ОТДЕЛЬНОМ, строго более позднем временном отрезке. Выбор алгоритма замораживается до загрузки нового CSV. Иначе исследователь легко подгонит модель под ответ.",
    freeze:"01 / ЗАФИКСИРОВАТЬ МОДЕЛЬ",freezeButton:"Зафиксировать выбранный на обучении алгоритм",frozen:"ЗАФИКСИРОВАНО ЛОКАЛЬНО",noTrust:"Фиксация только локальная и не доказывает, что ты не видел будущие цены.",
    next:"02 / НОВЫЕ ЦЕНЫ",load:"Загрузить более поздний CSV (UTC timestamp,close)",format:"Нужно 200–5000 строк с тем же интервалом, что у исходного набора. Первая метка должна быть строго позже последней метки основного исследования. Файл обрабатывается только в браузере.",
    demo:"Создать искусственный будущий отрезок для демонстрации",demoNotice:"ТОЛЬКО СИНТЕТИЧЕСКИЕ ДАННЫЕ — не независимая репликация",
    evaluate:"03 / ОДНА ПОВТОРНАЯ ПРОВЕРКА",run:"Проверить замороженный алгоритм",waiting:"Сначала зафиксируй модель и подготовь второй набор данных.",
    source:"Источник подтверждения",rows:"Новых наблюдений",chosen:"Замороженная модель",maeBase:"MAE базовой модели",maeModel:"MAE выбранной модели",diff:"Разность MAE baseline − frozen",blocks:"Блоки + / − / =",
    raw:"Условная вероятность знакового теста",adjusted:"Условный Bonferroni с учётом известного числа попыток",assumption:"Предположения НЕ подтверждены: независимость и симметрия знаков ошибок для непересекающихся 10-барных блоков, достоверность происхождения данных, полный список всех предыдущих попыток. Значения p — только математическая иллюстрация, НЕ валидная рыночная значимость.",
    negative:"ПОРАЖЕНИЕ ОТ БАЗОВОЙ МОДЕЛИ",fragile:"НЕУСТОЙЧИВОЕ УЛУЧШЕНИЕ",positive:"УЛУЧШЕНИЕ НАБЛЮДАЛОСЬ · НЕ ПОДТВЕРЖДЕНО",
    repeated:"ПОВТОРНЫЙ OOS. Данные уже использовались в этом локальном журнале. Никаких новых независимых доказательств.",
    unknown:"Локальный журнал недоступен или изменён: независимость невозможно подтвердить. Учитываются только известные приложению попытки.",
    forbidden:"НИКАКОГО АВТОПЕРЕНОСА В ТОРГОВЛЮ",download:"Сохранить воспроизводимый отчёт (.json)",invalid:"Проверка отклонена",empty:"Результат появится после загрузки отдельной более поздней серии и нажатия кнопки.",caveat:"Это НЕ сертифицированный независимый эксперимент: данные, время и реальная история исследователя не удостоверяются. Положительный результат сам по себе не доказывает прибыль или торгуемую alpha.",
  },
  en:{
    tag:"REPLICATION GATE / PROTOCOL 013 · BETA",
    intro:"Test the selected model on a SEPARATE, strictly later time series. Freeze the model before importing new prices; otherwise results invite selection bias.",
    freeze:"01 / FREEZE MODEL",freezeButton:"Freeze train-selected algorithm",frozen:"LOCALLY FROZEN",noTrust:"This is a local promise, not attestation that you have never seen the later prices.",
    next:"02 / NEW MARKET HISTORY",load:"Load a later CSV (UTC timestamp,close)",format:"200–5000 rows with the same cadence as the discovery dataset. First confirmation timestamp must be strictly later than the original dataset's last timestamp. Browser-only processing.",
    demo:"Generate an explicitly synthetic future for a demo",demoNotice:"SYNTHETIC DATA ONLY — NOT INDEPENDENT REPLICATION",
    evaluate:"03 / ONE FORWARD CONFIRMATION",run:"Evaluate frozen model",waiting:"Freeze a model and prepare a separate future dataset.",
    source:"Confirmation source",rows:"Fresh observations",chosen:"Frozen model",maeBase:"Baseline OOS MAE",maeModel:"Frozen model OOS MAE",diff:"Baseline − frozen MAE",blocks:"Blocks + / − / =",
    raw:"Conditional block-sign tail",adjusted:"Illustrative Bonferroni over known local attempts",assumption:"UNVERIFIED assumptions: independence and sign symmetry for nonoverlapping 10-bar loss blocks, data provenance and all past researcher attempts. These p-values are a mathematical illustration, NOT validated market significance.",
    negative:"FAILED TO BEAT BASELINE",fragile:"FRAGILE IMPROVEMENT",positive:"IMPROVEMENT OBSERVED · NOT VALIDATED",
    repeated:"REUSED OOS. This dataset was already tested in the current local ledger. It is not new independent evidence.",
    unknown:"Local attempt history is unavailable or altered. Independence cannot be established; only app-known attempts are counted.",
    forbidden:"NO AUTOMATIC TRADING PROMOTION",download:"Export reproducible report (.json)",invalid:"Confirmation rejected",empty:"Prepare a separate later series, then evaluate it to see results.",caveat:"This is NOT a certified independent experiment: source, timestamps and the researcher's prior work are not attested. A positive result cannot prove profits or tradable alpha.",
  },
  hy:{
    tag:"REPLICATION GATE / ԱՐՁԱՆԱԳՐՈՒԹՅՈՒՆ 013 · ՓՈՐՁՆԱԿԱՆ",
    intro:"Ընտրված մոդելը ստուգվում է առանձին, ավելի ուշ ժամանակահատվածի վրա։ Մոդելը սառեցվում է մինչև նոր տվյալների ներմուծումը։",
    freeze:"01 / ԱՄՐԱԳՐԵԼ ՄՈԴԵԼԸ",freezeButton:"Ամրագրել ուսուցմամբ ընտրված մոդելը",frozen:"ՏԵՂԱԿԱՆ ԱՄՐԱԳՐՎԱԾ",noTrust:"Սա տեղական ամրագրում է, ոչ անկախ հաստատում, որ ապագա գները նախկինում չես տեսել։",
    next:"02 / ՆՈՐ ԳՆԵՐ",load:"Բեռնել ավելի ուշ CSV (UTC timestamp,close)",format:"200–5000 տող՝ նույն հաճախականությամբ։ Առաջին ժամանակը պետք է ավելի ուշ լինի սկզբնական շարքի վերջին ժամանակից։ Մշակումը միայն բրաուզերում է։",
    demo:"Ստեղծել բացահայտ սինթետիկ ապագա՝ ցուցադրության համար",demoNotice:"ՄԻԱՅՆ ՍԻՆԹԵՏԻԿ ՏՎՅԱԼՆԵՐ — ԱՆԿԱԽ ՀԱՍՏԱՏՈՒՄ ՉԷ",
    evaluate:"03 / ՆՈՐ ՏՎՅԱԼՆԵՐԻ ՍՏՈՒԳՈՒՄ",run:"Ստուգել ամրագրված մոդելը",waiting:"Նախ ամրագրիր մոդելը և բեռնիր այլ տվյալներ։",
    source:"Նոր տվյալների աղբյուր",rows:"Դիտարկումներ",chosen:"Ամրագրված մոդել",maeBase:"Հիմնական MAE",maeModel:"Մոդելի MAE",diff:"MAE-ի տարբերություն",blocks:"Բլոկներ + / − / =",
    raw:"Պայմանական նշանային թեստ",adjusted:"Պայմանական Bonferroni՝ հայտնի փորձերով",assumption:"Ենթադրությունները ՉԵՆ հաստատվել. 10-մոմանոց բլոկների անկախություն, սխալի նշանների սիմետրիա, աղբյուրի իսկություն և բոլոր նախկին փորձերը։ p-ն միայն մաթեմատիկական պատկերացում է, ոչ հաստատված շուկայական նշանակալիություն։",
    negative:"ՀԻՄՆԱԿԱՆ ՄՈԴԵԼԻՑ ԼԱՎ ՉԷ",fragile:"ԱՆԿԱՅՈՒՆ ԲԱՐԵԼԱՎՈՒՄ",positive:"ԲԱՐԵԼԱՎՈՒՄ ՆԿԱՏՎԵԼ Է · ՀԱՍՏԱՏՎԱԾ ՉԷ",
    repeated:"OOS-Ը ԿՐԿՆՎՈՒՄ Է։ Տվյալներն արդեն ստուգվել են տեղական մատյանում։",unknown:"Տեղական փորձերի պատմությունը հասանելի չէ։ Անկախությունը հաստատված չէ։",
    forbidden:"ԱՎՏՈՄԱՏ ԱՌԵՎՏՈՒՐՆ ԱՐԳԵԼՎԱԾ Է",download:"Պահպանել հաշվետվությունը (.json)",invalid:"Ստուգումը մերժվել է",empty:"Ներմուծիր առանձին ավելի ուշ տվյալներ և սկսիր ստուգումը։",caveat:"Սա անկախ գիտական ապացույց չէ։ Տվյալների իսկությունը և նախկին փորձերը հաստատված չեն։ Դրական արդյունքը չի ապացուցում շահույթ։",
  }
} as const satisfies Record<AcademyLanguage,Record<string,string>>;
type Attempt={digest:string;time:string;model:string};
function generateFutureSynthetic(original:CsvSeries):CsvSeries{
  if(original.kind!=="synthetic")throw new Error("Artificial future is only allowed for synthetic discovery data");
  const span=original.rows[1]!.time-original.rows[0]!.time;
  const start=original.rows.at(-1)!.time+span;
  let price=original.rows.at(-1)!.close;
  const rows=Array.from({length:240},(_,i)=>{
    const drift=Math.sin((i+13)*.31)*.014+Math.cos((i+21)*1.81)*.007+(i%97===0&&i>0?-.03:0);
    price*=1+drift;
    return {time:start+i*span,close:Number(price.toFixed(8))};
  });
  return {kind:"synthetic",label:"SYNTHETIC POST-DISCOVERY CONTINUATION · NOT MARKET DATA",rows};
}
function number(n:number|null,lang:AcademyLanguage,digits=5){
  if(n===null||!Number.isFinite(n))return "—";
  return n.toLocaleString(lang==="ru"?"ru-RU":lang==="hy"?"hy-AM":"en-US",{maximumFractionDigits:digits});
}
export function ReplicationPanel({language,source}:{language:AcademyLanguage;source:CsvSeries}){
  const t=LOCALE[language];
  const [plan,setPlan]=useState<FrozenReplicationPlan|null>(null);
  const [confirmation,setConfirmation]=useState<CsvSeries|null>(null);
  const [result,setResult]=useState<ReplicationEvidence|null>(null);
  const [error,setError]=useState("");
  const [reused,setReused]=useState(false);
  const [historyUnverified,setHistoryUnverified]=useState(false);
  const [counted,setCounted]=useState(3);
  // Replacing the Discovery source invalidates the selected model and future data.
  useEffect(()=>{setPlan(null);setConfirmation(null);setResult(null);
    setError("");setReused(false);},[source]);
  function freeze(){
    setError("");setResult(null);setReused(false);setConfirmation(null);
    try{setPlan(freezeDiscoveryForReplication(source));}
    catch(e){setPlan(null);setError(e instanceof Error?e.message:"Invalid source");}
  }
  async function openFile(file:File|undefined){
    if(!file)return;
    setError("");setResult(null);setReused(false);
    try{
      if(file.size>2_000_000)throw new Error("CSV exceeds 2 MB");
      const data=readCloseCsv(await file.text());
      setConfirmation(data);
    }catch(e){setConfirmation(null);setError(e instanceof Error?e.message:"Invalid CSV");}
  }
  async function evaluate(){
    setError("");setResult(null);
    if(!plan||!confirmation)return;
    try{
      let recorded:Attempt[]=[];
      let historyAvailable=true;
      let family=3;
      let already=false;
      const digest=await datasetDigest(confirmation);
      try{
        const raw=localStorage.getItem(STORAGE_KEY);
        const parsed:unknown=raw?JSON.parse(raw):[];
        if(!Array.isArray(parsed)||parsed.length>150||parsed.some(z=>
          !z||typeof z!=="object"||typeof z.digest!=="string"||!/^[a-f0-9]{64}$/.test(z.digest)||
          typeof z.time!=="string"||typeof z.model!=="string"))throw new Error("Invalid local trial history");
        recorded=parsed as Attempt[];
        already=recorded.some(x=>x.digest===digest);
        const rawRegistry=localStorage.getItem(REGISTRY_KEY);
        const registry=await validateDiscoveryRegistry(rawRegistry?JSON.parse(rawRegistry):{version:1,events:[]});
        const localRuns=registry.events.filter(x=>x.kind==="EVALUATE").length;
        family=Math.min(150,Math.max(3,3+localRuns+recorded.length));
      }catch{
        historyAvailable=false;family=3;already=false;
      }
      const evidence=evaluateReplication(plan,confirmation,family);
      setCounted(family);setResult(evidence);setReused(already);setHistoryUnverified(!historyAvailable);
      if(historyAvailable){
        try{
          localStorage.setItem(STORAGE_KEY,JSON.stringify(
            [...recorded,{digest,time:new Date().toISOString(),model:plan.frozenModel}].slice(-150)));
        }catch{setHistoryUnverified(true);}
      }
    }catch(e){setError(e instanceof Error?e.message:"Confirmation failed");}
  }
  function exportReport(){
    if(!result||!confirmation)return;
    const content=JSON.stringify({
      warning:"RESEARCH ONLY / NO INDEPENDENT ATTESTATION. Conditional sign-test assumptions unverified. NOT TRADABLE.",
      protocol:REPLICATION_PROTOCOL.id,createdAt:new Date().toISOString(),
      sourceClaim:{original:source.label,confirmation:confirmation.label,authenticity:"NOT_VERIFIED"},
      confirmationRows:confirmation.rows.map(r=>[r.time,r.close]),
      plan:result.plan,
      outcome:{...result,pairs:undefined},
      localReuseDetected:reused,localHistoryAvailable:!historyUnverified,
      note:"Local JSON can be edited or forged; this export has no external timestamp or authoritative signature.",
    },null,2);
    const url=URL.createObjectURL(new Blob([content],{type:"application/json;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="veto-replication-013-review.json";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
  }
  return <section id="replication-gate" className="min-w-0 scroll-mt-28 rounded-2xl border border-[#ff604a]/25 bg-[#0c0e11] p-5 sm:p-8">
    <div className="flex items-center gap-2 text-xs font-black tracking-[.12em] text-[#ff9888]"><LockKeyhole className="size-5"/>{t.tag}</div>
    <p className="mt-5 text-sm leading-8 text-white/65">{t.intro}</p>
    <div className="mt-7 grid gap-5 xl:grid-cols-2">
      <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4">
        <h3 className="text-[11px] font-black text-[#ff9888]">{t.freeze}</h3>
        <p className="mt-3 break-words font-mono text-xs leading-6 text-white/65">{source.label} · {source.rows.length}</p>
        <button type="button" onClick={freeze} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-[#ff604a]/45 bg-[#ff604a]/10 px-3 text-xs font-bold leading-5 hover:bg-[#ff604a]/20">
          <LockKeyhole className="size-4"/>{t.freezeButton}
        </button>
        {plan&&<p role="status" className="mt-4 break-words font-mono text-xs leading-6 text-[#ff9888]">{t.frozen} · {plan.frozenModel} · {new Date(plan.sourceLastUtc).toISOString()}</p>}
        <p className="mt-4 text-[11px] leading-6 text-white/45">{t.noTrust}</p>
      </div>
      <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4">
        <h3 className="text-[11px] font-black text-[#ff9888]">{t.next}</h3>
        <label className="mt-4 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#ff604a]/40 px-3 text-center text-xs font-bold leading-5 hover:bg-[#ff604a]/10">
          <UploadCloud className="size-4"/>{t.load}
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void openFile(f);}}/>
        </label>
        {source.kind==="synthetic"&&<button type="button" onClick={()=>{
          setConfirmation(generateFutureSynthetic(source));setResult(null);setReused(false);setError("");
        }} className="mt-3 min-h-11 w-full rounded-lg border border-white/15 px-3 text-xs font-semibold hover:bg-white/5">{t.demo}</button>}
        {confirmation&&<p className="mt-3 break-words font-mono text-[11px] leading-6 text-white/70">{confirmation.label} · {confirmation.rows.length} · {new Date(confirmation.rows[0]!.time).toISOString()}</p>}
        {confirmation?.kind==="synthetic"&&<p className="mt-2 text-xs font-bold leading-6 text-[#ff9888]">{t.demoNotice}</p>}
        <p className="mt-4 text-[11px] leading-6 text-white/45">{t.format}</p>
      </div>
    </div>
    <h3 className="mt-7 text-[11px] font-black text-[#ff9888]">{t.evaluate}</h3>
    <button type="button" disabled={!plan||!confirmation} onClick={()=>void evaluate()} className="mt-4 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#ff604a] px-4 text-center text-xs font-black text-[#220804] hover:bg-[#ff856c] disabled:cursor-not-allowed disabled:opacity-35">
      <FlaskConical className="size-5"/>{t.run}
    </button>
    {!plan||!confirmation?<p className="mt-4 text-xs leading-7 text-white/50">{t.waiting}</p>:null}
    {error&&<p role="alert" className="mt-4 rounded-xl border border-[#ff604a]/50 bg-[#ff604a]/10 p-4 text-xs leading-6 text-[#ffa397]">{t.invalid}: {error}</p>}
    {result&&<>
      {reused&&<p role="alert" className="mt-5 rounded-xl border border-[#ff604a]/50 bg-[#ff604a]/10 p-4 text-xs font-bold leading-6 text-[#ffa397]">{t.repeated}</p>}
      {historyUnverified&&<p role="alert" className="mt-5 rounded-xl border border-[#ff604a]/50 p-4 text-xs leading-6 text-[#ffa397]">{t.unknown}</p>}
      <p className="mt-6 rounded-xl border border-[#ff604a]/35 bg-[#ff604a]/10 p-4 text-xs font-black leading-7 text-[#ff9888]">
        {result.verdict==="NO_IMPROVEMENT"?t.negative:result.verdict==="UNSTABLE_IMPROVEMENT"?t.fragile:t.positive} · {result.control}
      </p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {([
          [t.chosen,result.plan.frozenModel],[t.source,result.confirmationLabel],[t.rows,String(result.heldoutPairs)],
          [t.maeBase,number(result.baselineMAE,language,6)],[t.maeModel,number(result.frozenMAE,language,6)],
          [t.diff,number(result.improvementMAE,language,6)],
          [t.blocks,result.positiveBlocks+" / "+result.negativeBlocks+" / "+result.tieBlocks],
          [t.raw,number(result.oneSidedBlockSignP,language,6)],
          [t.adjusted,number(result.exploratoryBonferroniP,language,6)+" · m="+counted],
        ] as const).map(([name,value])=><div key={name} className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4">
          <p className="min-h-10 text-[11px] leading-5 text-white/50">{name}</p>
          <p className="mt-3 break-words font-mono text-base font-bold text-white">{value}</p>
        </div>)}
      </div>
      <p className="mt-5 border-l-2 border-[#ff604a] pl-4 text-xs leading-7 text-white/55">{t.assumption}</p>
      <button type="button" onClick={exportReport} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-lg border border-[#ff604a]/40 px-4 text-xs font-bold hover:bg-[#ff604a]/10"><Download className="size-4"/>{t.download}</button>
    </>}
    {!result&&!error&&plan&&confirmation&&<p className="mt-4 text-xs leading-7 text-white/45">{t.empty}</p>}
    <p className="mt-6 flex items-start gap-3 border-t border-white/10 pt-5 text-xs leading-7 text-white/45"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff9888]"/>{t.forbidden}. {t.caveat}</p>
  </section>;
}
