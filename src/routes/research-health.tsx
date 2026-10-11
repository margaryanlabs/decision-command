import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {Activity,AlertTriangle,ArrowLeft,ArrowRight,Check,Clock3,Database,Download,FlaskConical,RefreshCw,ShieldAlert,WifiOff} from "lucide-react";
import {ResponsiveContainer,Line,LineChart,Bar,BarChart,Cell,Tooltip,XAxis,YAxis,CartesianGrid,ReferenceLine} from "recharts";
import {PublicNav} from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import {useAcademyLanguage,ACADEMY_LANGUAGES} from "@/lib/academy-language";
import {supabase} from "@/lib/supabase";
import {parseResearchMonitor,assessResearchMonitor,type ResearchHealthReport,type ResearchMonitorFinding,type ResearchMonitorStage} from "@/domain/education/research-monitor-020";
export const Route=createFileRoute("/research-health")({
 head:()=>({meta:[
  {title:"VETO Research Monitor 020 — Live Evidence Integrity"},
  {name:"description",content:"Independent read-only consistency checks for operator-published virtual research. Monitored BTC market observations, experiment gaps and virtual-account ledger."},
 ]}),component:ResearchHealthPage,
});
const TEXT={
 ru:{
  back:"VETO / НАУЧНАЯ ЛАБОРАТОРИЯ",tag:"FINANCIAL FRONTIER / RESEARCH MONITOR / 020",
  title:"ПРОВЕРЯЙ СИСТЕМУ.",accent:"НЕ ТОЛЬКО ЕЁ РЕЗУЛЬТАТЫ.",
  intro:"Исследование нельзя оценивать по одной красивой доходности. Здесь мы проверяем, продолжает ли сервер записывать новые наблюдения, совпадают ли журналы пяти виртуальных счетов и где информация была потеряна.",
  source:"РЕАЛЬНЫЙ ЖУРНАЛ VETO · ВИРТУАЛЬНЫЕ СЧЕТА",safety:"НЕЗАВИСИМАЯ БИРЖЕВАЯ АТТЕСТАЦИЯ ОТСУТСТВУЕТ · НЕ ТОРГОВЫЙ СИГНАЛ",
  stage:"СОСТОЯНИЕ ДОКАЗАТЕЛЬНЫХ ДАННЫХ",RECORDING:"НАБЛЮДЕНИЯ ЗАПИСЫВАЮТСЯ",SAMPLING_WARNING:"ОБНАРУЖЕНЫ ПРОПУСКИ",SOURCE_DELAYED:"ИСТОЧНИК НЕ ОБНОВЛЯЕТСЯ",ACCOUNTING_HOLD:"НАРУШЕНА СОГЛАСОВАННОСТЬ ЖУРНАЛА",NO_OBSERVATIONS:"НЕТ НАБЛЮДЕНИЙ",
  statusInfo:"Зелёный статус означает только текущую техническую согласованность. Он никогда не подтверждает научное открытие, будущую прибыль или возможность исполнить сделку.",
  loading:"Проверяем опубликованный научный журнал...",no:"Нет опубликованного эксперимента. Данные не подменяются демонстрацией.",error:"Не удалось получить отчёт проверки. Результат не выдуман.",retry:"Повторить проверку",
  collected:"Записано исходных наблюдений",model:"Виртуальных моделей",equity:"Строк капитала",sourceAge:"С последней цены",accounts:"Сверка записей счетов",gaps:"Пропусков > 240 секунд",
  window:"ПОСЛЕДНИЕ 120 НАБЛЮДЕНИЙ",winSub:"Данные взяты из сохранённых наблюдений. Качество проверено прямо в базе, а не рассчитано по нарисованному графику.",
  flow:"ПОЛНОТА МОДЕЛЕЙ НА КАЖДОМ НАБЛЮДЕНИИ",flowSub:"От нуля до пяти записей виртуального капитала. Строки не добавляются искусственно, если обработчик пропустил цену.",
  interval:"ФАКТИЧЕСКИЙ ИНТЕРВАЛ МЕЖДУ ЗАПИСЯМИ",intervalSub:"Каждая колонка — сколько секунд прошло между последовательными исходными событиями. Красный означает >240 секунд.",
  clock:"РАСХОЖДЕНИЕ ЧАСОВ ИСТОЧНИКА",clockSub:"Разница времени записи и времени рыночной метки. Отрицательное число указывает на несогласованность часов, а не ускоренное исполнение.",
  matrix:"ПРОТОКОЛ КОНТРОЛЯ КАЧЕСТВА",gateFull:"СООТВЕТСТВИЕ ОБЩИХ СЧЁТЧИКОВ",gateFullDesc:"Сверяем сохранённые события с указанным счётчиком и количество строк капитала с пятью моделями.",
  gateCurrent:"ПОСЛЕДНИЙ ВИРТУАЛЬНЫЙ БАЛАНС",gateCurrentDesc:"Пересчитываем денежный остаток + виртуальную позицию × последнюю цену и сверяем результаты моделей.",
  gateRegular:"НЕПРЕРЫВНОСТЬ НАБЛЮДЕНИЙ",gateRegularDesc:"Фиксируем пропущенные интервалы, не восстанавливая их задним числом.",
  gateClock:"СВЕЖЕСТЬ ИСТОЧНИКА",gateClockDesc:"Последнее рыночное наблюдение не старше 180 секунд. Отчёт обновляется автоматически.",
  good:"Технически согласовано",bad:"Требует проверки",warnings:"ОБНАРУЖЕННЫЕ ОГРАНИЧЕНИЯ",
  hypothesis:"ИССЛЕДОВАНИЕ H017",hypothesisNo:"H017 ещё не опубликован. Прогнозов H017 здесь нет.",hypothesisDesc:"H017 не запускается и не регистрируется с этой страницы. Доступны лишь счётчики, которые разрешены автором исследования.",
  hPred:"Прогнозов",hScore:"Оценено",hMiss:"Пропусков обработчика",hLink:"Научный протокол H017",
  disclaimer:"НАУЧНОЕ ПОДТВЕРЖДЕНИЕ НЕ ВЫДАЁТСЯ",disclaimerTxt:"Эта проверка показывает внутреннюю целостность и свежесть журнала в ограниченном окне последних 120 наблюдений. Она не удостоверяет биржевой источник, статистическую значимость, внешнюю репликацию или исполнение реальных ордеров. Общее число строк проверено отдельно, но арифметика всех исторических счетов за весь срок здесь НЕ пересчитана.",
  export:"Экспорт проверки (JSON)",observed:"Получено",just:"сек",missing:"Нет пропусков в видимом окне",hint:"Открыть Forward Paper",ago:"назад",
  reasons:{
   OBSERVATION_COUNT_MISMATCH:"Счётчик источника не совпадает с количеством сохранённых событий",
   EQUITY_ROW_COUNT_MISMATCH:"Число виртуальных записей не совпадает с ожидаемым",
   LAST_SOURCE_MARK_MISMATCH:"Последняя цена в счётчике не совпадает с сохранённой",
   ACCOUNTING_RECONCILIATION_FAILED:"Виртуальный капитал не совпадает с денежным остатком и позицией",
   MODEL_COUNT_UNEXPECTED:"Число работающих моделей отличается от пяти",
   INCOMPLETE_RECENT_SOURCE_MARK:"В одном из наблюдений не хватает записей виртуальных моделей",
   SOURCE_DELAYED:"Источник данных не обновляется более 180 секунд",
   SOURCE_IN_FUTURE:"Метка источника находится в будущем относительно часов сервера",
   SAMPLING_GAPS_GT240:"Есть пропуски более четырёх минут",
   SOURCE_CLOCK_SKEW:"Обнаружено расхождение часов исходного события и получения",
   NO_OBSERVATIONS:"В базе ещё нет новых наблюдений",
   RISK_HALTED:"Виртуальный эксперимент остановлен по риску",
  },
 },
 en:{
  back:"VETO / RESEARCH LAB",tag:"FINANCIAL FRONTIER / RESEARCH MONITOR / 020",
  title:"VERIFY THE SYSTEM.",accent:"NOT JUST THE RETURNS.",
  intro:"A scientific experiment cannot be judged by an appealing P&L chart alone. Inspect whether incoming observations are still recorded, five virtual accounts reconcile, and exactly where data was missing.",
  source:"ACTUAL VETO SOURCE LEDGER · VIRTUAL ACCOUNTS",safety:"SOURCE IS NOT INDEPENDENTLY EXCHANGE-ATTESTED · NOT A TRADING SIGNAL",
  stage:"EVIDENCE HEALTH",RECORDING:"RECORDING NEW OBSERVATIONS",SAMPLING_WARNING:"SAMPLING GAPS OBSERVED",SOURCE_DELAYED:"MARKET SOURCE DELAYED",ACCOUNTING_HOLD:"LEDGER INTEGRITY HOLD",NO_OBSERVATIONS:"NO OBSERVATIONS",
  statusInfo:"A technically healthy status never implies an independently verified market discovery, future performance or executable orders.",
  loading:"Inspecting the published evidence journal...",no:"No published research experiment. No synthetic replacement is displayed.",error:"Unable to verify the research ledger. No data fabricated.",retry:"Retry verification",
  collected:"Recorded source observations",model:"Virtual account models",equity:"Equity ledger rows",sourceAge:"Latest market mark age",accounts:"Account ledger completeness",gaps:"Gaps > 240 seconds",
  window:"TRAILING 120 REAL SOURCE MARKS",winSub:"All data come from stored observations. Quality checks execute in the database independently of visual chart calculations.",
  flow:"FIVE ACCOUNT ROWS PER OBSERVATION",flowSub:"Zero through five independently recorded model equity entries per source mark. Missing samples are not filled in.",
  interval:"OBSERVED TIME BETWEEN SOURCE MARKS",intervalSub:"Every bar is the actual number of seconds between consecutive source events. Red marks a >240 second gap.",
  clock:"SOURCE-TO-RECEIPT CLOCK DIFFERENCE",clockSub:"Difference between recorded receipt and source event timestamps. Negative values indicate clock disagreement, not faster execution.",
  matrix:"RESEARCH EVIDENCE ADMISSION",gateFull:"WHOLE-LEDGER ROW COUNTS",gateFullDesc:"Compare stored event count with published count; compare total virtual equity rows with expected five models per sample.",
  gateCurrent:"MOST RECENT VIRTUAL BALANCES",gateCurrentDesc:"Recompute cash + units × latest observed price against each recorded account equity.",
  gateRegular:"SAMPLING CONTINUITY",gateRegularDesc:"Flag missing periods rather than recreating nonexistent prospective events.",
  gateClock:"DATA FRESHNESS",gateClockDesc:"Last accepted source mark should be within 180 seconds. Automatically refreshed.",
  good:"Internally consistent",bad:"Review required",warnings:"EVIDENCE LIMITATIONS",
  hypothesis:"SCIENTIFIC EXPERIMENT H017",hypothesisNo:"H017 is not publicly registered. No H017 predictions exist here.",hypothesisDesc:"No registration or worker activation occurs on this page. Only explicitly operator-published hypothesis counts are visible.",
  hPred:"Forecasts",hScore:"Scored",hMiss:"Missed-worker events",hLink:"View H017 research protocol",
  disclaimer:"NOT INDEPENDENT SCIENTIFIC VALIDATION",disclaimerTxt:"This checks internal ledger completeness and recent consistency over the last 120 observations. It does not authenticate venue quotes, statistical significance, independent replication or real trading. Whole-ledger ROW COUNTS are checked separately; historical equity arithmetic for all earlier periods is NOT re-audited here.",
  export:"Export review packet (JSON)",observed:"Observed",just:"sec",missing:"No gaps visible in this window",hint:"Explore Forward Paper",ago:"ago",
  reasons:{
   OBSERVATION_COUNT_MISMATCH:"Source counter differs from stored event count",
   EQUITY_ROW_COUNT_MISMATCH:"Stored virtual equity rows differ from expected five-per-mark count",
   LAST_SOURCE_MARK_MISMATCH:"Published latest price timestamp disagrees with stored ledger",
   ACCOUNTING_RECONCILIATION_FAILED:"One or more virtual account balances differ from recorded cash and exposure",
   MODEL_COUNT_UNEXPECTED:"Model inventory differs from the five preregistered accounts",
   INCOMPLETE_RECENT_SOURCE_MARK:"A recent source mark is missing one or more model snapshots",
   SOURCE_DELAYED:"Market source has not advanced in more than 180 seconds",
   SOURCE_IN_FUTURE:"Market event timestamp is implausibly ahead of current clock",
   SAMPLING_GAPS_GT240:"Sampling interruptions exceed four minutes",
   SOURCE_CLOCK_SKEW:"Source/receipt timestamps show clock disagreement",
   NO_OBSERVATIONS:"No new source observations have been stored",
   RISK_HALTED:"Virtual research portfolio is risk-halted",
  },
 },
 hy:{
  back:"VETO / ԳԻՏԱԿԱՆ ԼԱԲՈՐԱՏՈՐԻԱ",tag:"FINANCIAL FRONTIER / RESEARCH MONITOR / 020",
  title:"ՍՏՈՒԳԻՐ ՀԱՄԱԿԱՐԳԸ։",accent:"ՈՉ ՄԻԱՅՆ ԱՐԴՅՈՒՆՔԸ։",
  intro:"Գիտական փորձի որակը միայն շահութաբերությամբ չի գնահատվում։ Այստեղ ստուգվում են նոր դիտարկումները, հինգ վիրտուալ հաշիվների գրանցումները և բաց թողնված միջակայքերը։",
  source:"VETO-Ի ՆԵՐՔԻՆ ՏՎՅԱԼՆԵՐ · ՎԻՐՏՈՒԱԼ ՀԱՇԻՎՆԵՐ",safety:"ԲՈՐՍԱՆ ԱՂԲՅՈՒՐԸ ԱՆԿԱԽ ՉԻ ՀԱՍՏԱՏԵԼ · ՈՉ ԱՌԵՎՏՐԱՅԻՆ ԱԶԴԱՆՇԱՆ",
  stage:"ՏՎՅԱԼՆԵՐԻ ՈՐԱԿ",RECORDING:"ՆՈՐ ԴԻՏԱՐԿՈՒՄՆԵՐԸ ԳՐԱՆՑՎՈՒՄ ԵՆ",SAMPLING_WARNING:"ՀԱՅՏՆԱԲԵՐՎԵԼ ԵՆ ԲԱՑԹՈՂՈՒՄՆԵՐ",SOURCE_DELAYED:"ԱՂԲՅՈՒՐԸ ՈՒՇԱՆՈՒՄ Է",ACCOUNTING_HOLD:"ՀԱՇՎԱՌՄԱՆ ԱՆՀԱՄԱՊԱՏԱՍԽԱՆՈՒԹՅՈՒՆ",NO_OBSERVATIONS:"ԴԻՏԱՐԿՈՒՄՆԵՐ ՉԿԱՆ",
  statusInfo:"Տեխնիկական համապատասխանությունը գիտական հայտնագործության կամ իրական եկամտի ապացույց չէ։",
  loading:"Ստուգվում են հրապարակված դիտարկումները...",no:"Հրապարակված փորձ չկա։ Հորինված տվյալներ չեն ցուցադրվում։",error:"Չհաջողվեց ստուգել տվյալները։ Հորինված արդյունք չկա։",retry:"Կրկին ստուգել",
  collected:"Դիտարկումներ",model:"Վիրտուալ մոդելներ",equity:"Կապիտալի գրանցումներ",sourceAge:"Վերջին գնի տարիքը",accounts:"Հաշվառման ամբողջականություն",gaps:"Ընդմիջումներ > 240 վրկ",
  window:"ՎԵՐՋԻՆ 120 ԴԻՏԱՐԿՈՒՄՆԵՐ",winSub:"Տվյալները ստուգվում են անմիջապես բազայում, ոչ թե նկարազարդված գրաֆիկով։",
  flow:"ՅՈՒՐԱՔԱՆՉՅՈՒՐ ԴԻՏԱՐԿՄԱՆ 5 ՀԱՇԻՎ",flowSub:"Ամեն նոր դիտարկման համար գրանցվում են վիրտուալ կապիտալի հինգ տվյալներ։",
  interval:"ՄԻՋԱԿԱՅՔԸ ԴԻՏԱՐԿՈՒՄՆԵՐԻ ՄԻՋԵՎ",intervalSub:"Յուրաքանչյուր սյունակը իրական ժամանակային ընդմիջումն է, կարմիրը՝ >240 վրկ։",
  clock:"ԱՂԲՅՈՒՐԻ ԺԱՄԱՅԻՆ ՏԱՐԲԵՐՈՒԹՅՈՒՆ",clockSub:"Աղբյուրի և ստացման ժամերի տարբերությունը։ Բացասականը ժամերի անհամապատասխանություն է։",
  matrix:"ԳԻՏԱԿԱՆ ՏՎՅԱԼՆԵՐԻ ՍՏՈՒԳՈՒՄ",gateFull:"ԲՈԼՈՐ ԳՐԱՆՑՈՒՄՆԵՐԻ ՔԱՆԱԿԸ",gateFullDesc:"Ստուգվում են ընդհանուր դիտարկումները և հինգ վիրտուալ հաշիվների գրանցումները։",
  gateCurrent:"ՎԵՐՋԻՆ ՎԻՐՏՈՒԱԼ ՀԱՇԻՎՆԵՐԸ",gateCurrentDesc:"Դրամական մնացորդն ու վիրտուալ դիրքերը համեմատվում են կապիտալի տվյալներին։",
  gateRegular:"ԴԻՏԱՐԿՈՒՄՆԵՐԻ ԱՆԸՆԴՀԱՏՈՒԹՅՈՒՆ",gateRegularDesc:"Բաց թողնված ժամանակահատվածները չեն լրացվում։",
  gateClock:"ԱՂԲՅՈՒՐԻ ԹԱՐՄՈՒԹՅՈՒՆ",gateClockDesc:"Վերջին տվյալը պետք է գրանցված լինի 180 վայրկյանի ընթացքում։",
  good:"Տեխնիկապես համապատասխան է",bad:"Ստուգում է անհրաժեշտ",warnings:"ՍԱՀՄԱՆԱՓԱԿՈՒՄՆԵՐ",
  hypothesis:"ԳԻՏԱԿԱՆ ՓՈՐՁ H017",hypothesisNo:"H017 դեռ հրապարակված չէ։ Այստեղ կանխատեսումներ չկան։",hypothesisDesc:"Այս էջը չի գրանցում և չի ակտիվացնում H017-ը։",
  hPred:"Կանխատեսումներ",hScore:"Ստուգված",hMiss:"Բացթողումներ",hLink:"Բացել H017 արձանագրությունը",
  disclaimer:"ԱՆԿԱԽ ԳԻՏԱԿԱՆ ՀԱՍՏԱՏՈՒՄ ՉԿԱ",disclaimerTxt:"Ստուգվում են վերջին 120 դիտարկումները և ընդհանուր գրանցումների քանակը։ Սա չի հաստատում բորսայական գները, վիճակագրական նշանակալիությունը կամ իրական գործարքները։",
  export:"Արտահանել JSON",observed:"Գրանցվել է",just:"վրկ",missing:"Տեսանելի բացթողումներ չկան",hint:"Բացել Forward Paper",ago:"առաջ",
  reasons:{
   OBSERVATION_COUNT_MISMATCH:"Գրանցված դիտարկումների քանակը չի համապատասխանում",
   EQUITY_ROW_COUNT_MISMATCH:"Կապիտալի գրանցումների քանակը չի համապատասխանում",
   LAST_SOURCE_MARK_MISMATCH:"Վերջին աղբյուրի ժամանակը չի համապատասխանում",
   ACCOUNTING_RECONCILIATION_FAILED:"Հաշվի արժեքը չի համապատասխանում դիրքերին",
   MODEL_COUNT_UNEXPECTED:"Մոդելների քանակը հինգից տարբերվում է",
   INCOMPLETE_RECENT_SOURCE_MARK:"Որոշ դիտարկումներում մոդելների գրանցումները բացակայում են",
   SOURCE_DELAYED:"Աղբյուրը չի թարմացվում 180 վայրկյանից ավելի",
   SOURCE_IN_FUTURE:"Աղբյուրի ժամային նշումը ապագայում է",
   SAMPLING_GAPS_GT240:"Կան չորս րոպեից ավելի ընդմիջումներ",
   SOURCE_CLOCK_SKEW:"Աղբյուրի և ստացման ժամերը տարբերվում են",
   NO_OBSERVATIONS:"Դեռ նոր դիտարկումներ չկան",
   RISK_HALTED:"Վիրտուալ հետազոտությունն ընդհատված է ռիսկի պատճառով",
  },
 },
} satisfies Record<"ru"|"en"|"hy",Record<string,unknown>>;
const formatSeconds=(v:number|null)=>(v===null?"—":(v<0?"−":"")+Math.abs(v).toFixed(0)+"s");
const tip={contentStyle:{background:"#0b0f15",border:"1px solid rgba(255,255,255,.16)",borderRadius:12,color:"#fff",fontSize:11}};
function ReviewCheck({pass,title,detail,passText,failText}:{pass:boolean;title:string;detail:string;passText:string;failText:string}){
 return <article className="min-w-0 rounded-2xl border border-white/10 bg-[#10141c] p-5">
  <div className="flex items-start gap-3"><span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${pass?"bg-emerald-400/10 text-emerald-300":"bg-[#ff7663]/10 text-[#ff9180]"}`}>{pass?<Check className="size-4"/>:<AlertTriangle className="size-4"/>}</span><div><h3 className="text-xs font-black tracking-[.05em] text-white">{title}</h3><p className="mt-2 text-[11px] leading-6 text-white/45">{detail}</p></div></div>
  <p className={`mt-5 font-mono text-[10px] font-bold ${pass?"text-emerald-300/80":"text-[#ff947f]"}`}>{pass?passText:failText}</p>
 </article>;
}
function ResearchHealthPage(){
 const {language,changeLanguage}=useAcademyLanguage();
 const t=TEXT[language] as typeof TEXT["ru"];
 const [report,setReport]=useState<ResearchHealthReport|null>(null);
 const [phase,setPhase]=useState<"LOADING"|"READY"|"EMPTY"|"ERROR">("LOADING");
 const [clock,setClock]=useState(Date.now());
 const [version,setVersion]=useState(0);
 useEffect(()=>{
  let active=true;
  const load=async()=>{
    if(!supabase){if(active){setPhase("ERROR");setReport(null);}return;}
    try{
      const {data,error}=await supabase.rpc("veto_research_monitor_public_snapshot");
      if(error)throw error;
      const parsed=data==null?null:parseResearchMonitor(data);
      if(active){setReport(parsed);setPhase(parsed?"READY":"EMPTY");setClock(Date.now());}
    }catch{if(active){setPhase("ERROR");setReport(null);}}
  };
  void load();const ref=window.setInterval(()=>void load(),60_000);
  return ()=>{active=false;window.clearInterval(ref);};
 },[version]);
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),10_000);return()=>window.clearInterval(timer);},[]);
 const assessment=useMemo(()=>report?assessResearchMonitor(report,clock):null,[report,clock]);
 const plot=useMemo(()=>report?.recentWindow.map((x,i)=>({
  n:i+1,clockDelta:x.sourceClockDeltaSeconds,gap:x.gapSeconds??0,
  complete:x.accountPoints,mismatch:x.accountMismatches,
 }))??[],[report]);
 const stale=assessment?.stage==="SOURCE_DELAYED"||assessment?.stage==="ACCOUNTING_HOLD";
 const isGood=assessment?.stage==="RECORDING";
 const exportPacket=()=>{
  if(!report||!assessment)return;
  const bytes=JSON.stringify({
   exportProtocol:"veto-public-research-monitor-020",
   exportedAt:new Date().toISOString(),report,assessment,
   caveat:"Internal virtual research ledger health, not independent exchange authentication or trading validation.",
  },null,2);
  const url=URL.createObjectURL(new Blob([bytes],{type:"application/json"}));
  const node=document.createElement("a");node.href=url;node.download=`veto-research-monitor-${report.symbol}-020.json`;
  node.click();window.setTimeout(()=>URL.revokeObjectURL(url),5000);
 };
 return <main className="veto-research-detail min-h-screen min-w-0 overflow-x-clip bg-[#07090d] text-white"><PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
  <div className="mx-auto max-w-[1540px] px-4 pb-28 pt-5 sm:px-8 lg:px-12">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
    <Link to="/forward-paper" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-white/55 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
    <div className="flex rounded-xl border border-white/10 p-1">{ACADEMY_LANGUAGES.map(l=><button key={l.code} type="button" onClick={()=>changeLanguage(l.code)} className={`min-h-9 rounded-lg px-3 font-mono text-[10px] font-black ${language===l.code?"bg-[#ff7764] text-black":"text-white/50"}`}>{l.code.toUpperCase()}</button>)}</div>
   </div>
   <header className="relative overflow-hidden border-b border-white/10 pb-12 pt-14 sm:pt-20">
    <div className="pointer-events-none absolute -right-4 top-0 select-none font-mono text-[clamp(9rem,18vw,19rem)] font-black leading-none tracking-[-.15em] text-white/[.026]">020</div>
    <div className="relative flex items-center gap-2 font-mono text-[10px] font-black tracking-[.15em] text-[#ff8b75]"><FlaskConical className="size-4"/>{t.tag}</div>
    <h1 className="relative mt-7 text-[clamp(2.4rem,7vw,7.3rem)] font-black leading-[.96] tracking-[-.075em]">{t.title}<br/><span className="text-[#ff735f]">{t.accent}</span></h1>
    <p className="relative mt-6 max-w-4xl text-sm leading-8 text-white/50">{t.intro}</p>
    <div className="relative mt-7 flex flex-wrap gap-2"><span className="rounded-full border border-[#ff7462]/30 bg-[#ff7462]/[.08] px-3 py-2 font-mono text-[10px] font-bold text-[#ff9b89]">{t.source}</span><span className="rounded-full border border-white/10 px-3 py-2 font-mono text-[9px] font-extrabold text-white/50">{t.safety}</span></div>
   </header>
   {phase!=="READY"||!report||!assessment?
     <section role="status" className="mt-6 flex min-h-[250px] flex-col items-center justify-center gap-5 rounded-2xl border border-white/10 bg-[#0e131a] p-8 text-center text-sm text-white/45"><Database className="size-9 text-white/30"/>{phase==="LOADING"?t.loading:phase==="EMPTY"?t.no:t.error}{phase==="ERROR"&&<button onClick={()=>setVersion(v=>v+1)} type="button" className="rounded-xl border border-white/20 px-5 py-3 text-xs font-bold text-white/75">{t.retry}</button>}</section>:
     <>
       <section className="mt-5 flex flex-wrap items-start justify-between gap-5 rounded-2xl border border-[#ff7864]/20 bg-[radial-gradient(ellipse_at_85%_0%,rgba(255,106,82,.11),transparent_58%),linear-gradient(110deg,#151821,#090d13)] p-5 sm:p-8">
        <div><p className="flex items-center gap-2 font-mono text-[10px] font-black tracking-[.13em] text-[#ff967f]"><Activity className="size-4"/>{t.stage}</p>
         <h2 className={`mt-4 text-xl font-black tracking-[-.045em] sm:text-3xl ${stale?"text-[#ff967c]":isGood?"text-emerald-200":"text-white"}`}>{t[assessment.stage]}</h2>
         <p className="mt-3 max-w-2xl text-xs leading-7 text-white/50">{t.statusInfo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3"><span className="rounded-xl border border-white/10 bg-white/[.04] px-4 py-3 font-mono text-xs text-white/65">{report.symbol} · {report.runKey}</span><button type="button" onClick={()=>setVersion(v=>v+1)} className="flex size-11 items-center justify-center rounded-xl border border-white/20 text-white/60 hover:text-white" title={t.retry}><RefreshCw className="size-4"/></button></div>
       </section>
       <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
         {[
          {k:t.collected,v:report.storedObservations.toLocaleString("en-US")},
          {k:t.model,v:report.modelCount.toLocaleString("en-US")},
          {k:t.equity,v:report.actualEquityPoints.toLocaleString("en-US")},
          {k:t.sourceAge,v:formatSeconds(assessment.sourceAgeSeconds)},
          {k:t.accounts,v:report.actualEquityPoints+"/"+report.expectedEquityPoints},
          {k:t.gaps,v:report.samplingGapsOver240Seconds.toLocaleString("en-US")},
         ].map(x=><div key={x.k} className="min-w-0 rounded-xl border border-white/10 bg-[#10141b] p-4"><p className="text-[10px] font-bold leading-5 text-white/40">{x.k}</p><p className="mt-3 break-all font-mono text-xl font-bold text-white sm:text-2xl">{x.v}</p></div>)}
       </div>
       <section className="mt-4 rounded-2xl border border-white/10 bg-[#0d1119] p-5 sm:p-8"><p className="text-[10px] font-black tracking-[.13em] text-[#ff947d]">{t.matrix}</p>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <ReviewCheck pass={assessment.wholeLedgerCountsAligned} title={t.gateFull} detail={t.gateFullDesc} passText={t.good} failText={t.bad}/>
          <ReviewCheck pass={assessment.latestAccountsReconciled} title={t.gateCurrent} detail={t.gateCurrentDesc} passText={t.good} failText={t.bad}/>
          <ReviewCheck pass={report.samplingGapsOver240Seconds===0} title={t.gateRegular} detail={t.gateRegularDesc} passText={t.good} failText={t.bad}/>
          <ReviewCheck pass={assessment.sourceAgeSeconds!==null&&assessment.sourceAgeSeconds>= -5&&assessment.sourceAgeSeconds<=180} title={t.gateClock} detail={t.gateClockDesc} passText={t.good} failText={t.bad}/>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">{assessment.findings.map(f=><span key={f} className="rounded-lg border border-[#ff7864]/25 bg-[#ff7864]/[.045] px-3 py-2 text-[10px] leading-5 text-[#ffbaa9]">{t.reasons[f]}</span>)}</div>
        {assessment.findings.length===0&&<p className="mt-5 text-xs text-emerald-200/70">{t.good} · {t.missing}</p>}
       </section>
       <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
         <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1118]"><div className="p-5 sm:p-7"><p className="text-[10px] font-black tracking-[.1em] text-[#ff8c76]">{t.flow}</p><p className="mt-3 text-[11px] leading-7 text-white/45">{t.flowSub}</p></div><div className="h-[250px] px-1 pb-4 sm:h-[310px] sm:px-4"><ResponsiveContainer width="100%" height="100%"><LineChart data={plot} margin={{top:8,right:14,bottom:4,left:3}}><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/><XAxis dataKey="n" axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8f98a5"}}/><YAxis domain={[0,Math.max(5,report.modelCount)]} allowDecimals={false} width={35} axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8f98a5"}}/><Tooltip {...tip} formatter={v=>[String(v),"Model records"]}/><ReferenceLine y={5} stroke="#fff" strokeDasharray="3 7" strokeOpacity={.25}/><Line dataKey="complete" stroke="#ff826e" strokeWidth={2.5} dot={false} isAnimationActive={false} type="stepAfter"/></LineChart></ResponsiveContainer></div></article>
         <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1118]"><div className="p-5 sm:p-7"><p className="text-[10px] font-black tracking-[.1em] text-[#ff8c76]">{t.interval}</p><p className="mt-3 text-[11px] leading-7 text-white/45">{t.intervalSub}</p></div><div className="h-[250px] px-1 pb-4 sm:h-[310px] sm:px-4"><ResponsiveContainer width="100%" height="100%"><BarChart data={plot} margin={{top:8,right:13,bottom:4,left:4}}><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/><XAxis dataKey="n" axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8f98a5"}}/><YAxis width={48} axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8f98a5"}} tickFormatter={v=>v+"s"}/><Tooltip {...tip} formatter={v=>[Number(v).toFixed(1)+" s","Gap"]}/><ReferenceLine y={240} stroke="#ff7460" strokeDasharray="5 6" strokeOpacity={.65}/><Bar dataKey="gap" radius={[3,3,0,0]} isAnimationActive={false}>{plot.map((x,i)=><Cell key={i} fill={x.gap>240?"#ff6858":"#9cacbd"}/>)}</Bar></BarChart></ResponsiveContainer></div></article>
         <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0d1118] lg:col-span-2"><div className="p-5 sm:p-7"><p className="text-[10px] font-black tracking-[.1em] text-[#ff8c76]">{t.clock}</p><p className="mt-3 text-[11px] leading-7 text-white/45">{t.clockSub}</p></div><div className="h-[220px] px-2 pb-4 sm:h-[270px] sm:px-4"><ResponsiveContainer width="100%" height="100%"><BarChart data={plot} margin={{top:5,right:14,bottom:5,left:4}}><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.06}/><XAxis dataKey="n" axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8f98a5"}}/><YAxis width={55} axisLine={false} tickLine={false} tick={{fontSize:10,fill:"#8f98a5"}} tickFormatter={v=>v+"s"}/><Tooltip {...tip} formatter={v=>[Number(v).toFixed(2)+"s","Clock delta"]}/><ReferenceLine y={0} stroke="#fff" strokeOpacity={.35}/><Bar dataKey="clockDelta" isAnimationActive={false}>{plot.map((x,i)=><Cell key={i} fill={x.clockDelta<0?"#ff856c":"#95adbf"}/>)}</Bar></BarChart></ResponsiveContainer></div></article>
       </div>
       <Link to="/research-review" className="mt-5 flex min-h-24 flex-wrap items-center justify-between gap-5 rounded-2xl border border-[#ff806b]/25 bg-[linear-gradient(116deg,rgba(255,122,98,.12),rgba(255,122,98,.025))] px-5 py-6 text-[#ffb8a6] transition hover:border-[#ff806b]/55 sm:px-8">
         <div className="max-w-3xl"><p className="font-mono text-[10px] font-black tracking-[.15em] text-[#ffa18e]">MARGARYAN LABS / RESEARCH PEER REVIEW 021</p><p className="mt-3 text-xl font-black tracking-[-.04em] text-white sm:text-2xl">{language==="ru"?"Следующий уровень: проверка научной методологии":language==="hy"?"Գիտական մեթոդաբանության ստուգում":"Next: Review the scientific methodology"}</p><p className="mt-2 text-xs leading-6 text-white/55">{language==="ru"?"Одиннадцать строгих проверок, риск ложных открытий, сравнение моделей и отсутствие независимой репликации — без выдуманной научной уверенности.":language==="hy"?"11 ստուգումներ, սխալ հայտնագործությունների ռիսկ և անկախ կրկնության սահմանափակումներ։":"Eleven explicit gates, false-discovery risks, preregistration and external-replication limits — no invented certainty."}</p></div>
         <ArrowRight className="size-6 shrink-0"/>
       </Link>
       <section className="mt-4 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-white/10 bg-[#11141a] p-5 sm:p-7"><div className="max-w-3xl"><p className="font-mono text-[10px] font-black tracking-[.13em] text-[#ff9b85]">{t.hypothesis}</p><h3 className="mt-3 text-lg font-bold tracking-[-.03em]">{report.publishedHypothesis?report.publishedHypothesis.experimentKey:t.hypothesisNo}</h3><p className="mt-2 text-xs leading-6 text-white/45">{t.hypothesisDesc}</p>{report.publishedHypothesis&&<div className="mt-3 flex flex-wrap gap-2 font-mono text-[11px] text-white/65"><span>{t.hPred}: {report.publishedHypothesis.forecasts}</span><span>{t.hScore}: {report.publishedHypothesis.scored}</span><span>{t.hMiss}: {report.publishedHypothesis.missedWorkerEvents}</span></div>}</div><Link to="/frontier/h017" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff7864]/30 px-5 text-xs font-bold text-[#ffb3a3]">{t.hLink}<ArrowRight className="size-4"/></Link></section>
       <section className="mt-4 flex flex-wrap items-start gap-4 rounded-2xl border border-[#ff7864]/25 bg-[#ff7864]/[.045] p-5 sm:p-7"><ShieldAlert className="mt-1 size-6 shrink-0 text-[#ff9180]"/><div className="min-w-0 flex-1"><h3 className="text-xs font-black tracking-[.12em] text-[#ff9c8d]">{t.disclaimer}</h3><p className="mt-3 text-xs leading-7 text-white/55">{t.disclaimerTxt}</p><div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={exportPacket} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[.05] px-4 text-[11px] font-bold text-white/80"><Download className="size-4"/>{t.export}</button><Link to="/forward-paper" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-[11px] font-bold text-white/70">{t.hint}<ArrowRight className="size-3"/></Link></div></div></section>
     </>
   }
  </div>
 </main>;
}
