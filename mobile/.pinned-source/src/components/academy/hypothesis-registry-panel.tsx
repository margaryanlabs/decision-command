import {useEffect,useRef,useState} from "react";
import {Download,FlaskConical,ShieldAlert,ShieldCheck,BookOpen} from "lucide-react";
import type {AcademyLanguage} from "@/lib/academy-language";
import type {CsvSeries} from "@/domain/education/research-lab";
import type {DiscoveryResult} from "@/domain/education/discovery-bench";
import {
  REGISTRY_KEY,addDiscoveryEvaluation,addDiscoveryRegistration,
  emptyDiscoveryRegistry,summarizeRegistry,validateDiscoveryRegistry,
  type DiscoveryRegistry,type Registration,type EvaluationStatus,
} from "@/lib/academy-hypothesis-registry";

export type DiscoveryRunReport={id:number;series:CsvSeries;result:DiscoveryResult;examinedBefore:boolean};
const COPY={
  ru:{
    header:"06 / РЕЕСТР ГИПОТЕЗ",intro:"Зарегистрируй проверяемое утверждение ДО первого расчёта. Каждый запуск Discovery Bench записывается в локальный журнал — в том числе неудачные и незарегистрированные эксперименты.",
    browser:"Журнал хранится только в браузере. Он не является публичным научным реестром, независимой временной меткой или защищённой от изменений историей. При очистке браузера данные исчезнут. Экспортируй копию.",
    title:"Название гипотезы",titleP:"Например: EWMA лучше SMA10 прогнозирует следующий |return|",
    null:"Нулевая гипотеза",nullP:"Нет уменьшения MAE относительно SMA10 на новых наблюдениях.",
    reject:"Условия отказа / опровержения",rejectP:"MAE модели не ниже baseline или эффект нестабилен в OOS.",
    register:"Зарегистрировать для текущих данных",
    posthoc:"Уже просмотренные результаты: новая запись будет помечена POST-HOC, а не независимой регистрацией.",
    choose:"Привязать следующий запуск к гипотезе",
    none:"Без привязки — незарегистрированный эксперимент",
    recorded:"ЗАПИСЬ СОЗДАНА ЛОКАЛЬНО",stats:"Гипотез / испытаний / неудач",
    journal:"ИСТОРИЯ ИСПЫТАНИЙ",empty:"Испытаний пока нет.",local:"Локальная предварительная регистрация — НЕ подтверждена независимо",
    reuse:"Повтор или постфактум — исследовательский результат",unregistered:"Незарегистрированный тест",mismatch:"Подмена или смена набора данных",
    export:"Экспортировать локальный журнал (.json)",failure:"Ошибка локального журнала",
    missing:"LocalStorage недоступен или содержимое не прошло проверку. Эксперименты работают, но доказательная история НЕ сохраняется.",
    after:"При подмене исходных цен, повторном просмотре OOS или смене модели результаты не становятся независимыми доказательствами. SHA-256 проверяет структуру локальной копии, но не подтверждает подлинность данных.",
    hint:"Код исследования: VETO-DISCOVERY-ABS-RETURN-011-v1 · это не торговая система.",
  },
  en:{
    header:"06 / HYPOTHESIS REGISTRY",intro:"Declare a falsifiable claim BEFORE the first evaluation. Every Discovery run is written to a browser-local log, including failures and unregistered tests.",
    browser:"Stored in this browser only. Not a public scientific registry, independent timestamp, or tamper-proof record. Browser clearing can erase it; export a copy.",
    title:"Hypothesis title",titleP:"Example: EWMA beats SMA10 on next |return| MAE",
    null:"Null hypothesis",nullP:"No reduction in MAE relative to SMA10 on later data.",
    reject:"Falsification / rejection condition",rejectP:"Model MAE >= baseline or OOS result does not persist.",
    register:"Register for current dataset",
    posthoc:"Already examined this holdout: newly registered ideas are POST-HOC, never independent preregistrations.",
    choose:"Bind the next run to a hypothesis",
    none:"No registration — exploratory/unregistered",
    recorded:"LOCALLY REGISTERED",stats:"Hypotheses / evaluations / failed models",
    journal:"EVALUATION JOURNAL",empty:"No evaluations recorded yet.",local:"Locally preregistered — NOT independently verified",
    reuse:"Repeat / post-hoc — exploratory",unregistered:"Unregistered test",mismatch:"Dataset mismatch",
    export:"Export local registry (.json)",failure:"Local registry error",
    missing:"LocalStorage unavailable or registry fails validation. Experiments still run, but their evidence history is NOT retained.",
    after:"Changing prices, repeatedly reading OOS, or retuning models is not independent validation. SHA-256 only checks the structure of the local copy, not market origin.",
    hint:"Protocol: VETO-DISCOVERY-ABS-RETURN-011-v1 · NOT a trading system.",
  },
  hy:{
    header:"06 / ՎԱՐԿԱԾՆԵՐԻ ԳՐԱՆՑԱՄԱՏՅԱՆ",intro:"Հերքելի վարկածը գրանցիր ԱՌԱՋԻՆ ստուգումից ԱՌԱՋ։ Յուրաքանչյուր արդյունքը, ներառյալ անհաջող փորձերը, գրանցվում է միայն բրաուզերում։",
    browser:"Գրանցամատյանը միայն այս բրաուզերում է։ Սա անկախ ժամանակային դրոշմ կամ փոփոխություններից պաշտպանված գիտական մատյան չէ։ Տվյալները կարող են ջնջվել, պահպանի՛ր պատճենը։",
    title:"Վարկածի վերնագիր",titleP:"Օրինակ՝ EWMA-ն ավելի փոքր MAE ունի, քան SMA10",
    null:"Զրոյական վարկած",nullP:"Նոր տվյալներում MAE-ն SMA10-ից չի նվազում։",
    reject:"Հերքման պայմանը",rejectP:"MAE-ն չի բարելավվում կամ արդյունքը OOS-ում անկայուն է։",
    register:"Գրանցել այս տվյալների համար",
    posthoc:"Արդյունքներն արդեն դիտվել են. նոր գրանցումն ունի POST-HOC կարգավիճակ։",
    choose:"Հաջորդ փորձը կապել վարկածին",
    none:"Առանց գրանցման",
    recorded:"ԳՐԱՆՑՎԵԼ Է ՄԻԱՅՆ ՏԵՂԱԿԱՆ",stats:"Վարկածներ / փորձեր / անհաջողություններ",
    journal:"ՓՈՐՁԵՐԻ ՊԱՏՄՈՒԹՅՈՒՆ",empty:"Դեռ փորձեր չկան։",local:"Տեղական նախնական գրանցում, անկախ հաստատում չկա",
    reuse:"Կրկնություն կամ հետադարձ վարկած",unregistered:"Չգրանցված փորձ",mismatch:"Տվյալների անհամապատասխանություն",
    export:"Պահպանել տեղական մատյանը (.json)",failure:"Տեղական մատյանի սխալ",
    missing:"Բրաուզերի պահոցը հասանելի չէ կամ տվյալներն անվավեր են։ Փորձերն աշխատում են, բայց պատմությունը չի պահպանվում։",
    after:"OOS-ի կրկնակի դիտարկումը կամ պարամետրերի փոփոխությունը անկախ ապացույց չէ։ SHA-256-ը չի հաստատում բորսայական աղբյուրը։",
    hint:"VETO-DISCOVERY-ABS-RETURN-011-v1 · սա առևտրային համակարգ չէ։",
  },
} as const satisfies Record<AcademyLanguage,Record<string,string>>;

function statusText(status:EvaluationStatus,t:(typeof COPY)[AcademyLanguage]){
  if(status==="LOCAL_PREREGISTERED_UNVERIFIED")return t.local;
  if(status==="EXPLORATORY_REUSE_OR_POSTHOC")return t.reuse;
  if(status==="DATASET_MISMATCH")return t.mismatch;
  return t.unregistered;
}

export function HypothesisRegistryPanel({
  language,series,runReport,examined,
}:{language:AcademyLanguage;series:CsvSeries;runReport:DiscoveryRunReport|null;examined:boolean}){
  const t=COPY[language];
  const [ledger,setLedger]=useState<DiscoveryRegistry>(emptyDiscoveryRegistry);
  const [activeId,setActiveId]=useState<string>("");
  const [title,setTitle]=useState("");
  const [nullHypothesis,setNullHypothesis]=useState("");
  const [falsification,setFalsification]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [loaded,setLoaded]=useState(false);
  const queue=useRef<Promise<void>>(Promise.resolve());
  const eventHandled=useRef(0);
  // No successful read => no writes. Corruption is never silently reset.
  async function readRegistry(){
    const raw=localStorage.getItem(REGISTRY_KEY);
    if(raw&&raw.length>350_000)throw new Error("Local registry exceeds 350 KB");
    return validateDiscoveryRegistry(raw?JSON.parse(raw):emptyDiscoveryRegistry());
  }
  useEffect(()=>{
    let active=true;
    void readRegistry().then(doc=>{
      if(active){setLedger(doc);setLoaded(true);}
    }).catch(e=>{if(active){setError(e instanceof Error?e.message:"Local registry unavailable");}});
    return ()=>{active=false;};
  },[]);
  function queueWrite(op:(registry:DiscoveryRegistry)=>Promise<DiscoveryRegistry>,done?:()=>void){
    queue.current=queue.current.then(async()=>{
      const prior=await readRegistry();
      const updated=await op(prior);
      const data=JSON.stringify(updated);
      if(data.length>350_000)throw new Error("Local registry size limit reached. Export it first.");
      localStorage.setItem(REGISTRY_KEY,data);
      setLedger(updated);setLoaded(true);setError("");
      done?.();
    }).catch(e=>{setError(e instanceof Error?e.message:"Unable to store research record");});
  }
  useEffect(()=>{
    if(!runReport||runReport.id<=eventHandled.current)return;
    // Browser component lifecycle can re-mount; run ID is only session-local.
    // Storage is re-read before append, so local history is not overwritten.
    eventHandled.current=runReport.id;
    const captured=runReport;
    const chosen=activeId||null;
    queueWrite(doc=>addDiscoveryEvaluation(doc,{
      series:captured.series,result:captured.result,
      registrationId:chosen,reviewedAt:new Date().toISOString(),
      examinedBefore:captured.examinedBefore,
    }));
  // Only process new runs. Never log again merely because binding changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[runReport?.id]);
  function register(){
    const input={
      id:"H-"+globalThis.crypto.randomUUID(),
      title,nullHypothesis,falsification,
      series,postHoc:examined,
      createdAt:new Date().toISOString(),
    };
    queueWrite(doc=>addDiscoveryRegistration(doc,input),()=>{
      setActiveId(input.id);setNotice(t.recorded);
      setTitle("");setNullHypothesis("");setFalsification("");
    });
  }
  async function exportLedger(){
    try{
      const latest=await readRegistry();
      const content=JSON.stringify({
        warning:"BROWSER-LOCAL HASH CHAIN ONLY: NO TRUSTED TIMESTAMP, IMMUTABILITY, EXCHANGE ATTESTATION, INDEPENDENT REPLICATION OR TRADE AUTHORITY",
        exportedAt:new Date().toISOString(),
        registry:latest,
      },null,2);
      const url=URL.createObjectURL(new Blob([content],{type:"application/json;charset=utf-8"}));
      const link=document.createElement("a");
      link.href=url;link.download="veto-discovery-local-registry.json";
      document.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1200);
    }catch(e){setError(e instanceof Error?e.message:"Export unavailable");}
  }
  const summary=summarizeRegistry(ledger);
  const recent=ledger.events.filter(e=>e.kind==="EVALUATE").slice(-8).reverse();
  return <section className="min-w-0 rounded-2xl border border-white/10 bg-[#0d0f11] p-5 sm:p-8" aria-labelledby="discovery-registry-title">
    <div className="flex items-center gap-2 text-[#ff8a76]"><BookOpen className="size-5"/>
      <h2 id="discovery-registry-title" className="text-xs font-black uppercase tracking-[.14em]">{t.header}</h2>
    </div>
    <p className="mt-5 max-w-3xl text-sm leading-8 text-white/70">{t.intro}</p>
    <p className="mt-3 max-w-3xl border-l-2 border-[#ff604a] pl-4 text-xs leading-7 text-white/50">{t.browser}</p>
    <div className="mt-6 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)]">
      <form className="min-w-0 space-y-4" onSubmit={e=>{e.preventDefault();register();}}>
        <label className="block text-xs font-semibold leading-6 text-white/70">{t.title}
          <input required maxLength={130} value={title} onChange={e=>setTitle(e.target.value)} placeholder={t.titleP}
            className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#07090b] px-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ff604a]"/>
        </label>
        <label className="block text-xs font-semibold leading-6 text-white/70">{t.null}
          <textarea required rows={2} maxLength={500} value={nullHypothesis} onChange={e=>setNullHypothesis(e.target.value)} placeholder={t.nullP}
            className="mt-2 min-h-20 w-full resize-y rounded-lg border border-white/15 bg-[#07090b] p-4 text-sm leading-6 text-white outline-none placeholder:text-white/30 focus:border-[#ff604a]"/>
        </label>
        <label className="block text-xs font-semibold leading-6 text-white/70">{t.reject}
          <textarea required rows={2} maxLength={500} value={falsification} onChange={e=>setFalsification(e.target.value)} placeholder={t.rejectP}
            className="mt-2 min-h-20 w-full resize-y rounded-lg border border-white/15 bg-[#07090b] p-4 text-sm leading-6 text-white outline-none placeholder:text-white/30 focus:border-[#ff604a]"/>
        </label>
        {examined&&<p className="rounded-lg border border-[#ff604a]/30 bg-[#ff604a]/10 p-3 text-xs leading-6 text-[#ff9888]">{t.posthoc}</p>}
        <button type="submit" disabled={!loaded} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff604a] px-5 text-center text-xs font-black text-[#210806] hover:bg-[#ff826b] disabled:opacity-40">
          <FlaskConical className="size-4"/>{t.register}
        </button>
      </form>
      <div className="min-w-0 space-y-4">
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4">
          <p className="text-[11px] text-white/50">{t.stats}</p>
          <p className="mt-3 font-mono text-2xl font-black tabular-nums">{summary.registrations.length} / {summary.evaluations.length} / {summary.negative}</p>
        </div>
        <label className="block text-xs font-semibold text-white/70">{t.choose}
          <select value={activeId} onChange={e=>setActiveId(e.target.value)}
            className="mt-3 min-h-12 w-full rounded-lg border border-white/15 bg-[#07090b] px-3 text-xs text-white outline-none focus:border-[#ff604a]">
            <option value="">{t.none}</option>
            {summary.registrations.slice().reverse().map((r:Registration)=><option key={r.id} value={r.id}>{r.title.slice(0,90)} · {r.id.slice(0,12)}</option>)}
          </select>
        </label>
        <div className="rounded-xl border border-white/10 bg-[#07090b] p-4">
          <h3 className="text-[11px] font-black tracking-[.12em] text-[#ff8a76]">{t.journal}</h3>
          {!recent.length&&<p className="mt-4 text-xs leading-6 text-white/45">{t.empty}</p>}
          <ol className="mt-3 max-h-64 space-y-3 overflow-y-auto">
            {recent.map(e=>{
              const value=e.value as import("@/lib/academy-hypothesis-registry").Evaluation;
              return <li key={e.sha256} className="min-w-0 border-b border-white/10 pb-3 last:border-0">
                <p className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-[#ff9380]">
                  <ShieldCheck className="size-3.5"/>#{e.seq} · {statusText(value.status,t)}
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-white/70">
                  {value.findings.selectedCandidate} · Δ MAE {value.findings.improvementMAE.toFixed(5)}
                </p>
                <p className="mt-1 break-words text-[10px] text-white/40">{value.dataLabel}</p>
              </li>;
            })}
          </ol>
        </div>
        <button type="button" onClick={()=>void exportLedger()} disabled={!loaded} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#ff604a]/40 bg-[#ff604a]/[.07] px-3 text-center text-xs font-bold text-white hover:bg-[#ff604a]/15 disabled:opacity-35">
          <Download className="size-4 text-[#ff8a76]"/>{t.export}
        </button>
      </div>
    </div>
    {notice&&<p role="status" className="mt-5 break-words text-xs text-[#ff9888]">{notice}</p>}
    {error&&<p role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-[#ff604a]/40 bg-[#ff604a]/10 p-4 text-xs leading-6 text-[#ff9b8b]">
      <ShieldAlert className="mt-1 size-4 shrink-0"/>{t.failure}: {error}. {t.missing}</p>}
    <p className="mt-6 break-words border-t border-white/10 pt-5 text-[11px] leading-7 text-white/45">{t.after} <span className="font-mono">{t.hint}</span></p>
  </section>;
}
