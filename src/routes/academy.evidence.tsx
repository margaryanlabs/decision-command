import {createFileRoute,Link} from "@tanstack/react-router";
import {useState} from "react";
import {ArrowLeft,ArrowRight,BookOpen,CheckCircle2,Download,FlaskConical,ShieldAlert,ShieldCheck,UploadCloud,XCircle} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import {ACADEMY_LANGUAGES,useAcademyLanguage,type AcademyLanguage} from "@/lib/academy-language";
import {reviewEvidence014,type EvidenceReview014} from "@/domain/education/evidence-review-014";
import {PrivateReviewVaultPanel} from "@/components/academy/private-review-vault";
import {ServerProvenancePanel} from "@/components/academy/server-provenance-017";

export const Route=createFileRoute("/academy/evidence")({
 head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({meta:[
  {title:"VETO Financial Frontier — Evidence Review 014 | Reproducibility Desk"},
  {name:"description",content:"Scientific research integrity: independently recompute Discovery 011 and Replication 013 mathematical claims from two user supplied local files. No source attestation or trading rights."},
 ]}),
 component:EvidenceReviewPage,
});
const TEXT={
 ru:{
  back:"Академия",pre:"MARGARYAN LABS / FINANCIAL FRONTIER / EVIDENCE REVIEW 014 · BETA",
  h1:"ДОВЕРИЕ НЕ ВЫДАЁТСЯ. ОНО ПРОВЕРЯЕТСЯ.",
  intro:"Проверяющий получает два исследовательских файла и независимо пересчитывает опубликованные в них математические результаты. Это не автоматическая рецензия научного журнала, а прозрачная проверка воспроизводимости.",
  badge:"REPRODUCIBILITY / NOT PEER REVIEW",step1:"01 / ФАЙЛ ПЕРВОГО ИССЛЕДОВАНИЯ",step2:"02 / ФАЙЛ ПОВТОРНОЙ ПРОВЕРКИ",
  a:"Discovery 011 · экспорт научной капсулы (.json)",b:"Replication 013 · экспорт отчёта (.json)",
  aDesc:"Зайди в Discovery Bench, загрузи исходную историю и экспортируй капсулу исследования.",
  bDesc:"Там же зафиксируй модель, загрузи более поздний период, запусти Replication Gate и экспортируй отчёт.",
  open:"Открыть Discovery Bench и экспорт",why:"03 / ЧТО БУДЕТ ПЕРЕПРОВЕРЕНО",
  whyDesc:"SHA-256 первого файла, математическая модель и train/OOS, неизменность выбранного кандидата, границы исходного и нового периодов, равномерность свечей, соответствие MAE и исследовательские ограничения.",
  file:"Выбрать JSON",max:"Только локально · до 700 КБ / 900 КБ",go:"Выполнить независимый пересчёт по двум файлам",
  busy:"Повторно рассчитываем...",report:"04 / ВЕРДИКТ ВОСПРОИЗВОДИМОСТИ",
  empty:"Результат появится после загрузки обоих научных файлов.",success:"МАТЕМАТИКА ВОСПРОИЗВЕДЕНА · ИСТОЧНИК НЕ ПОДТВЕРЖДЁН",
  error:"ПАКЕТ ОТКЛОНЁН",pass:"Воспроизведено",unknown:"Не удостоверено",
  data:"Категория заявленных данных",winner:"Проверенная модель",sets:"Исходных / новых наблюдений",mae:"Разница MAE",family:"Заявленных попыток",
  p:"Пройдено проверок вычислений",u:"Не удостоверено внешних фактов",
  download:"Экспортировать заключение проверяющего (.json)",disclaimer:"Даже совпадение всех вычислений не доказывает биржевое происхождение цены, отсутствие предыдущего просмотра будущих данных, корректность статистических допущений или прибыльность торговли. SHA-256 любого локального файла можно пересчитать после изменения содержимого.",
  next:"Научный журнал Financial Frontier",academy:"Исследовательские протоколы VETO Academy",
 },
 en:{
  back:"Academy",pre:"MARGARYAN LABS / FINANCIAL FRONTIER / EVIDENCE REVIEW 014 · BETA",
  h1:"TRUST IS NOT ISSUED. IT MUST BE TESTED.",
  intro:"A reviewer provides two research files; the desk independently recalculates every reported mathematical result. This is transparent reproducibility review, NOT journal peer review or independent source authentication.",
  badge:"REPRODUCIBILITY / NOT PEER REVIEW",step1:"01 / ORIGINAL STUDY FILE",step2:"02 / FOLLOW-UP STUDY FILE",
  a:"Discovery 011 · scientific capsule export (.json)",b:"Replication 013 · confirmation report export (.json)",
  aDesc:"In Discovery Bench, prepare the original history and export the research capsule.",
  bDesc:"Freeze the original selected model, import later prices, run Replication Gate and export its report.",
  open:"Open Discovery Bench and export",why:"03 / RECOMPUTATION CHECKLIST",
  whyDesc:"Discovery SHA-256, candidate/train/OOS mathematics, frozen winner, original/future source time boundaries, bar cadence, paired MAE and research governance flags.",
  file:"Choose JSON",max:"Local-only · 700 KB / 900 KB limits",go:"Independently recompute both evidence files",
  busy:"Recomputing...",report:"04 / REPRODUCIBILITY VERDICT",
  empty:"Upload both research files to calculate an inspection result.",success:"MATHEMATICS REPRODUCED · SOURCE NOT AUTHENTICATED",
  error:"SUBMISSION REJECTED",pass:"Reproduced",unknown:"Not attested",
  data:"Claimed data category",winner:"Frozen reviewed model",sets:"Original / later observations",mae:"MAE difference",family:"Claimed attempts",
  p:"Calculations reproduced",u:"External claims not attested",
  download:"Export review receipt (.json)",disclaimer:"Even exact numerical reproduction does not prove exchange origin, genuinely unseen data, statistical assumptions, or profitable execution. Anyone can edit and re-hash a locally controlled file.",
  next:"Financial Frontier science journal",academy:"VETO Academy research methods",
 },
 hy:{
  back:"Ակադեմիա",pre:"MARGARYAN LABS / FINANCIAL FRONTIER / EVIDENCE REVIEW 014 · ՓՈՐՁՆԱԿԱՆ",
  h1:"ՎՍՏԱՀՈՒԹՅՈՒՆԸ ՏՐՎԱԾ ՉԷ։ ԱՅՆ ՊԵՏՔ Է ՍՏՈՒԳԵԼ։",
  intro:"Ստուգողը տրամադրում է երկու գիտական ֆայլ. համակարգը կրկին հաշվարկում է արդյունքները։ Սա հաշվարկների վերարտադրելիության ստուգում է, ոչ անկախ գիտական գրախոսություն։",
  badge:"REPRODUCIBILITY / NOT PEER REVIEW",step1:"01 / ՍԿԶԲՆԱԿԱՆ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆ",step2:"02 / ԿՐԿՆԱԿԻ ՍՏՈՒԳՈՒՄ",
  a:"Discovery 011 · հետազոտական փաթեթ (.json)",b:"Replication 013 · ստուգման հաշվետվություն (.json)",
  aDesc:"Discovery Bench-ից արտահանիր սկզբնական գիտական փաթեթը։",
  bDesc:"Ամրագրիր մոդելը, ներմուծիր ավելի ուշ տվյալներ և արտահանիր Replication Gate-ի հաշվետվությունը։",
  open:"Բացել Discovery Bench-ը",why:"03 / ՎԵՐԱՀԱՇՎԱՐԿԻ ՍՏՈՒԳՈՒՄՆԵՐ",
  whyDesc:"SHA-256, մոդելի ընտրություն, ուսուցման և ստուգման փուլեր, ժամանակային սահմաններ, մոմերի միջակայքեր, MAE և հետազոտական սահմանափակումներ։",
  file:"Ընտրել JSON",max:"Միայն սարքում · 700 ԿԲ / 900 ԿԲ",go:"Կրկին հաշվարկել երկու ֆայլերը",
  busy:"Վերահաշվարկ...",report:"04 / ՎԵՐԱՐՏԱԴՐԵԼԻՈՒԹՅԱՆ ԵԶՐԱԿԱՑՈՒԹՅՈՒՆ",
  empty:"Վերբեռնիր երկու ֆայլերը՝ արդյունքը ստանալու համար։",success:"ՀԱՇՎԱՐԿԸ ՎԵՐԱՐՏԱԴՐՎԵԼ Է · ԱՂԲՅՈՒՐԸ ՉԻ ՀԱՍՏԱՏՎԵԼ",
  error:"ՓԱԹԵԹԸ ՄԵՐԺՎԵԼ Է",pass:"Վերարտադրված է",unknown:"Հաստատված չէ",
  data:"Հայտարարված աղբյուր",winner:"Ընտրված մոդել",sets:"Սկզբնական / նոր դիտարկումներ",mae:"MAE տարբերություն",family:"Հայտարարված փորձերի թիվ",
  p:"Հաշվարկները ստուգված են",u:"Արտաքին փաստերը հաստատված չեն",
  download:"Պահպանել եզրակացությունը (.json)",disclaimer:"Հաշվարկների համընկնումը չի ապացուցում տվյալների բորսայական ծագումը, անկախ նոր պատմությունը, վիճակագրական ենթադրությունները կամ շահույթը։ Տեղական ֆայլի SHA-256-ը կարելի է վերահաշվել փոփոխությունից հետո։",
  next:"Financial Frontier-ի գիտական մատյան",academy:"VETO Academy-ի հետազոտական մեթոդները",
 },
} as const satisfies Record<AcademyLanguage,Record<string,string>>;

function saveJson(value:unknown,filename:string){
 const blob=new Blob([JSON.stringify(value,null,2)],{type:"application/json;charset=utf-8"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download=filename;
 document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function EvidenceReviewPage(){
 const {language,changeLanguage}=useAcademyLanguage(),t=TEXT[language];
 const [discovery,setDiscovery]=useState<{name:string;body:string}|null>(null);
 const [replication,setReplication]=useState<{name:string;body:string}|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [result,setResult]=useState<EvidenceReview014|null>(null);
 async function load(file:File|undefined,which:"discovery"|"replication"){
  if(!file)return;
  setResult(null);setError("");
  const max=which==="discovery"?700000:900000;
  try{
    if(file.size>max)throw new Error("Evidence exceeds file size limit");
    const body=await file.text();
    if(new TextEncoder().encode(body).byteLength>max)throw new Error("Evidence exceeds limit");
    const next={name:file.name.slice(0,160),body};
    if(which==="discovery")setDiscovery(next);else setReplication(next);
  }catch(e){setError(e instanceof Error?e.message:"Unable to read file");}
 }
 async function inspect(){
  if(!discovery||!replication||busy)return;
  setBusy(true);setError("");setResult(null);
  try{setResult(await reviewEvidence014(discovery.body,replication.body));}
  catch(e){setError(e instanceof Error?e.message:"Review could not reproduce claims");}
  finally{setBusy(false);}
 }
 const info=result?[
  [t.data,result.sourceType],[t.winner,result.winner],
  [t.sets,result.originalRows+" / "+result.confirmationRows],
  [t.mae,result.improvementMAE.toFixed(6)],
  [t.family,String(result.countedAttemptsClaim)],
  [t.p,String(result.passingMathChecks)+" / "+result.checks.length],
  [t.u,String(result.omittedExternalClaims)],
 ]:[];
 return <main lang={language} className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-hidden bg-[#060709] text-white">
  <PublicNav/>
  <div className="mx-auto w-full max-w-[1310px] min-w-0 px-3 pb-28 pt-7 min-[380px]:px-5 sm:px-8">
   <div className="flex flex-wrap items-center justify-between gap-4">
    <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
    <div className="flex gap-1 rounded-xl border border-white/15 p-1" role="group" aria-label="Language">
     {ACADEMY_LANGUAGES.map(x=><button type="button" key={x.code} aria-pressed={language===x.code} onClick={()=>changeLanguage(x.code)}
       className={`min-h-11 rounded-lg px-3 text-xs font-bold ${language===x.code?"bg-[#ff614a] text-black":"text-white/60 hover:bg-white/10"}`}>{x.code.toUpperCase()}</button>)}
    </div>
   </div>
   <header className="mt-12 border-b border-white/10 pb-12">
    <p className="text-[10px] font-black uppercase tracking-[.16em] text-[#ff8d79]">{t.pre}</p>
    <h1 className="mt-6 max-w-5xl break-words text-[clamp(2.25rem,6vw,5.8rem)] font-black leading-[1.02] tracking-[-.065em]">{t.h1}</h1>
    <p className="mt-6 max-w-3xl text-sm leading-8 text-white/65 sm:text-base">{t.intro}</p>
    <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#ff614a]/40 bg-[#ff614a]/10 px-4 py-3 text-[10px] font-black tracking-[.1em] text-[#ffa393]"><ShieldAlert className="size-4"/>{t.badge}</p>
   </header>
   <div className="mt-8 grid gap-5 lg:grid-cols-2">
    {([
      ["discovery",discovery,t.step1,t.a,t.aDesc,700000],
      ["replication",replication,t.step2,t.b,t.bDesc,900000],
    ] as const).map(([which,data,step,title,desc,max])=><section key={which} className="min-w-0 rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_100%_0%,rgba(255,97,74,.08),transparent_55%),#0e1013] p-5 sm:p-8">
     <p className="text-[11px] font-black tracking-[.14em] text-[#ff907f]">{step}</p>
     <h2 className="mt-5 break-words text-xl font-bold tracking-[-.04em]">{title}</h2>
     <p className="mt-4 min-h-14 text-xs leading-7 text-white/55">{desc}</p>
     <label className="mt-5 flex min-h-14 cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-[#ff614a]/50 px-4 text-center text-xs font-bold hover:bg-[#ff614a]/10">
      <UploadCloud className="size-5 text-[#ff9b8a]"/>{t.file}
      <input className="sr-only" type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void load(f,which);}}/>
     </label>
     <p className="mt-3 break-all font-mono text-xs text-white/55">{data?data.name:`MAX ${Math.round(max/1000)} KB`}</p>
     {data&&<p className="mt-2 inline-flex items-center gap-2 text-[11px] text-[#ffad9d]"><CheckCircle2 className="size-4"/>LOCAL FILE SELECTED · NOT VERIFIED</p>}
    </section>)}
   </div>
   <section className="mt-6 rounded-2xl border border-white/10 bg-white/[.025] p-5 sm:p-7">
    <h2 className="text-xs font-black uppercase tracking-[.14em] text-[#ff9888]">{t.why}</h2>
    <p className="mt-4 text-xs leading-7 text-white/60">{t.whyDesc}</p>
    <div className="mt-6 flex flex-wrap items-center gap-3">
     <button type="button" disabled={!discovery||!replication||busy} onClick={()=>void inspect()}
      className="inline-flex min-h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff614a] px-5 text-center text-xs font-black text-[#200603] hover:bg-[#ff826d] disabled:opacity-35">
      <FlaskConical className="size-5 shrink-0"/>{busy?t.busy:t.go}
     </button>
     <Link to="/academy/discovery" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-bold text-white/70 hover:bg-white/5">
      {t.open}<ArrowRight className="size-4"/>
     </Link>
    </div>
   </section>
   <section className="mt-6 rounded-2xl border border-[#ff614a]/25 bg-[#0e0f11] p-5 sm:p-8" aria-live="polite">
    <h2 className="text-xs font-black tracking-[.14em] text-[#ff9888]">{t.report}</h2>
    {!result&&!error&&<p className="mt-6 text-sm leading-8 text-white/50">{t.empty}</p>}
    {error&&<p role="alert" className="mt-6 flex items-start gap-3 break-words rounded-xl border border-[#ff614a]/45 bg-[#ff614a]/10 p-5 text-xs leading-7 text-[#ffaca0]">
      <XCircle className="mt-1 size-5 shrink-0"/><span><strong>{t.error}</strong>: {error}</span>
    </p>}
    {result&&<>
     <p role="status" className="mt-6 flex items-center gap-3 rounded-xl border border-[#ff614a]/40 bg-[#ff614a]/10 p-5 text-xs font-black leading-6 text-[#ffb1a1]">
      <ShieldCheck className="size-5 shrink-0"/>{t.success}
     </p>
     <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {info.map(([title,value])=><div key={title} className="min-w-0 rounded-lg border border-white/10 bg-white/[.03] p-4">
       <p className="text-[11px] text-white/50">{title}</p>
       <p className="mt-4 break-words font-mono text-sm font-bold">{value}</p>
      </div>)}
     </div>
     <div className="mt-6 grid gap-3 lg:grid-cols-2">
      {result.checks.map(check=><div key={check.id} className="min-w-0 rounded-xl border border-white/10 bg-[#08090b] p-4">
       <div className="flex items-center gap-2 text-[10px] font-black tracking-[.06em]">
        {check.status==="REPRODUCED"?<CheckCircle2 className="size-4 shrink-0 text-[#ff998a]"/>:
          <ShieldAlert className="size-4 shrink-0 text-[#a1a8b6]"/>}
        <span className="break-all text-white/85">{check.id}</span>
        <span className="ml-auto text-right text-white/45">{check.status==="REPRODUCED"?t.pass:t.unknown}</span>
       </div>
       <p className="mt-3 text-xs leading-6 text-white/50">{check.note}</p>
      </div>)}
     </div>
     <div className="mt-6 flex flex-wrap items-center gap-4">
      <button type="button" onClick={()=>saveJson({
        disclaimer:"SELF-CONSISTENCY RECEIPT ONLY. Neither cryptographically signed, independently timestamped, source authenticated nor a peer reviewed scientific result.",
        report:result,
      },"veto-frontier-review-014.json")}
      className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff614a]/40 bg-[#ff614a]/10 px-4 text-xs font-bold hover:bg-[#ff614a]/20">
       <Download className="size-4"/>{t.download}
      </button>
      <span className="min-w-0 break-all font-mono text-[10px] text-white/40">SHA-256 / {result.receiptHash}</span>
     </div>
    </>}
   </section>
   <Link to="/academy/falsification" className="mt-6 flex min-h-20 items-center justify-between gap-4 rounded-2xl border border-[#ff614a]/30 bg-[#ff614a]/[.05] p-5 hover:bg-[#ff614a]/10">
    <div className="min-w-0"><p className="text-[10px] font-black tracking-[.14em] text-[#ff947e]">ADVERSARIAL RESEARCH / 023</p>
      <p className="mt-2 break-words text-sm font-semibold leading-6">{language==="ru"?"Следующий вопрос: выдержит ли ваша модель пять искусственных атак на отложенных данных?":language==="hy"?"Կդիմանա՞ մոդելը հինգ արհեստական սթրեսներին։":"Next: Does your model survive five deliberately synthetic OOS attacks?"}</p></div>
    <ArrowRight className="size-5 shrink-0 text-[#ff8a76]"/>
   </Link>
   <ServerProvenancePanel language={language} originalCapsule={discovery?.body??null}/>
   <PrivateReviewVaultPanel language={language} review={result}/>
   <footer className="mt-8 flex flex-col gap-6 border-t border-white/10 pt-7">
    <p className="flex max-w-4xl items-start gap-3 text-xs leading-7 text-white/50"><ShieldAlert className="mt-1 size-5 shrink-0 text-[#ff806d]"/>{t.disclaimer}</p>
    <nav className="flex flex-wrap gap-3">
     <a href="/frontier" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-[#ff9888]">{t.next}<ArrowRight className="size-4"/></a>
     <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-white/60"><BookOpen className="size-4"/>{t.academy}</Link>
    </nav>
   </footer>
  </div>
 </main>;
}
