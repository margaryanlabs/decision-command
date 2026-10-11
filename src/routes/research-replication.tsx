import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {
  ArrowLeft,ArrowRight,BookOpen,CalendarDays,Check,Clock3,
  Database,Download,FlaskConical,Globe2,Layers3,
  LockKeyhole,RefreshCw,ShieldAlert,ShieldCheck,Waypoints,
} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import {ResearchSectionNav} from "@/components/research/research-section-nav";
import {supabase} from "@/lib/supabase";
import {parseH023Status,h023Coverage,type H023CaptureStatus} from "@/domain/education/h023-capture-status";
import {useAcademyLanguage,ACADEMY_LANGUAGES} from "@/lib/academy-language";
import {
  parseH022Protocol,evaluateH022Readiness,type FrozenReplicationProtocol,
} from "@/domain/education/replication-protocol-022";

export const Route=createFileRoute("/research-replication")({
 head:()=>({meta:[
  {title:"VETO Independent Replication Lab 022 — Frozen Future Holdout"},
  {name:"description",content:"Pre-committed future BTC study comparing fixed 8- and 32-return forecasts on two external exchanges. No results yet; not an independent peer-review certification."},
 ]}),component:ReplicationLab022,
});
const copy={
 ru:{
  back:"FINANCIAL FRONTIER / RESEARCH",eyebrow:"MARGARYAN LABS  /  INDEPENDENT REPLICATION LAB 022",
  title:"ОТКРЫТИЕ НУЖНО",accent:"ПОВТОРИТЬ.",
  desc:"Проверим, повторяется ли математическая закономерность на ДВУХ внешних источниках и в будущем периоде, который заранее нельзя изменить. Здесь публикуются правила эксперимента ДО результатов — не красивая нарисованная доходность.",
  sober:"НЕ ПОДТВЕРЖДЕНО · НЕ ТОРГОВЫЙ СИГНАЛ · НЕТ НЕЗАВИСИМОГО PEER REVIEW",
  phaseTitle:"СОСТОЯНИЕ ИССЛЕДОВАНИЯ",
  NOT_STARTED:"ПРОТОКОЛ ЗАФИКСИРОВАН · ОЖИДАНИЕ НОВОГО ПЕРИОДА",
  FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED:"ПЕРИОД ИДЁТ · ПРОВЕРЕННЫЕ РЕЗУЛЬТАТЫ ЕЩЁ НЕ ОПУБЛИКОВАНЫ",
  WINDOW_ELAPSED_AWAITING_AUDIT:"ПЕРИОД ЗАВЕРШЁН · ОЖИДАНИЕ ЗАГРУЗКИ И АУДИТА ИСХОДНЫХ ДАННЫХ",
  timeline:"ЗАФИКСИРОВАННАЯ ВРЕМЕННАЯ ГРАНИЦА",start:"Начало независимого окна",end:"Окончание окна",clock:"Прошло календарного времени",clockWarning:"Прогресс времени НЕ является прогрессом сбора данных.",
  prereg:"ОПУБЛИКОВАННЫЙ ПЛАН",researchQuestion:"ПОСТАВЛЕННЫЙ ВОПРОС",
  descQuestion:"Сравниваем две фиксированные оценки абсолютного движения BTC за следующий час: среднее последних восьми часовых изменений против среднего последних 32. Мы не изменяем модель по результатам будущего теста.",
  fixed:"ЗАРАНЕЕ ЗАКРЕПЛЁННЫЕ УСЛОВИЯ",duration:"часовых баров на площадку",minimum:"минимум оцениваемых пар на площадку",maxMiss:"максимум допустимых отсутствующих свечей",baseline:"БАЗОВАЯ МОДЕЛЬ",challenger:"ИССЛЕДУЕМАЯ МОДЕЛЬ",period:"НЕИЗМЕНЯЕМЫЙ ПЕРИОД",
  formula:"ЦЕЛЕВАЯ МЕТРИКА",formulaText:"Разность средних квадратов ошибок двух моделей в базисных пунктах². Положительное значение лишь описательно означает меньшую ошибку модели 8 на конкретной выборке.",
  venues:"ДВА ВНЕШНИХ ИСТОЧНИКА",venuesDesc:"Рыночные свечи берутся из публичных API каждой биржи. Пока будущие данные не получены и независимо не перепроверены, источники не показываются как выполненный эксперимент.",
  venueState:"ИСТОЧНИК ЗАРЕЗЕРВИРОВАН · РЕЗУЛЬТАТОВ НЕТ",
  noRun:"НЕ СОБРАНЫ И НЕ ПРОВЕРЕНЫ",observations:"Подтверждённых исходов",
  captureTitle:"ЖУРНАЛ СВОЕВРЕМЕННЫХ ИСХОДНЫХ СВЕЧЕЙ H023",captureDesc:"Только фактически полученные закрытые часовые свечи, внесённые в базу не позднее 15 минут после закрытия часа. Это НЕ число прогнозов, не биржевая подпись и не точность модели.",captureUnavailable:"Онлайн-журнал H023 пока недоступен. Прогресс сбора неизвестен — не подменяем его нулём.",captured:"Часовых свечей принято",coverage:"Доля подтверждённых по времени поступлений",lastHour:"Последний час, принятый базой",captureNone:"Новых подтверждённых своевременных свечей пока не зарегистрировано.",receipt:"Время регистрации DB", independent:"НЕЗАВИСИМЫЕ РЫНОЧНЫЕ ШОКИ НЕ ДОКАЗАНЫ",
  independenceTitle:"ЧТО ЗНАЧИТ «НЕЗАВИСИМЫЙ»?",
  independenceText:"OKX и Coinbase — разные торговые площадки, но BTC на них реагирует на общие мировые события. USD и USDT также не тождественны. Поэтому два источника ещё не означают двух независимых экономических экспериментов.",
  horizonTitle:"НЕ ПОДМЕНЯЕМ H017",
  horizonText:"H017 проверяет будущие минутные наблюдения внутри VETO и пока не запущен. H022 использует закрытые часовые свечи двух внешних площадок. Это перенос математического вопроса на другой масштаб, но НЕ буквальное независимое повторение результатов H017.",
  gates:"КРИТЕРИИ ДОПУСКА ДАННЫХ",
  rules:[
   {a:"01 / ЕДИНОЕ ВРЕМЯ",b:"Только закрытые 1-часовые свечи UTC. Дубликаты, неполные свечи и будущие значения исключаются."},
   {a:"02 / ЗАПРЕТ ПРОШЛОГО",b:"Прогноз формируется только из предыдущих 32 часовых изменений; следующее изменение используется исключительно для оценки."},
   {a:"03 / ЗАПРЕТ ПОДМЕНЫ",b:"Пробелы не восполняются свечами другой биржи. После разрыва нужно заново собрать 33 последовательные цены."},
   {a:"04 / БЕЗ ПОИСКА ПОБЕДИТЕЛЯ",b:"Оба результата приводятся отдельно. Нельзя выбирать удачную площадку, менять формулы или объявлять значимость без нового протокола."},
  ],
  waiting:"РЕЗУЛЬТАТОВ ИССЛЕДОВАНИЯ ПОКА НЕТ",
  waitingText:"Дата, планы и доступность API не являются фактическими рыночными наблюдениями. Графики точности появятся лишь после настоящего получения, верификации и публикации источников. Результаты не генерируются в браузере.",
  links:"ПРОВЕРЯЕМОСТЬ И СВЯЗАННЫЕ ИССЛЕДОВАНИЯ",download:"Скачать зафиксированный протокол JSON",review:"Peer Review 021",monitor:"Research Monitor 020",h017:"H017 — минутный эксперимент",
  error:"Не удалось загрузить публичный зарегистрированный протокол. Показать вымышленную лабораторию вместо него нельзя.",
  loading:"Читаем зафиксированный публичный исследовательский протокол...",retry:"Повторить",
  limitations:"НАУЧНЫЕ ОГРАНИЧЕНИЯ",limitationsText:"Эта страница фиксирует воспроизводимую процедуру. Она не утверждает, что опыт уже выполнен, гипотеза доказана, сделки исполнимы или результаты проверены внешними рецензентами. Сбор данных — отдельная ручная задача; круглосуточного самостоятельного обработчика пока нет.",
 },
 en:{
  back:"FINANCIAL FRONTIER / RESEARCH",eyebrow:"MARGARYAN LABS  /  INDEPENDENT REPLICATION LAB 022",
  title:"A DISCOVERY MUST",accent:"REPEAT.",
  desc:"Test whether a fixed mathematical idea survives on TWO outside exchanges and a future calendar period frozen in advance. We publish the rules BEFORE the results, rather than drawing an attractive return curve.",
  sober:"NOT VALIDATED · NOT A TRADE SIGNAL · NOT INDEPENDENT PEER REVIEW",
  phaseTitle:"RESEARCH STATUS",
  NOT_STARTED:"PROTOCOL FROZEN · WAITING FOR FUTURE HOLDOUT",
  FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED:"FUTURE WINDOW OPEN · NO VERIFIED RESULTS RELEASED",
  WINDOW_ELAPSED_AWAITING_AUDIT:"CALENDAR WINDOW ENDED · SOURCE CAPTURE AND AUDIT PENDING",
  timeline:"PRECOMMITTED TIME BOUNDARIES",start:"External holdout begins",end:"External holdout ends",clock:"Calendar elapsed",clockWarning:"Elapsed time is NOT data capture or research progress.",
  prereg:"PUBLIC PRECOMMITMENT",researchQuestion:"THE FALSIFIABLE QUESTION",
  descQuestion:"Which fixed estimate better predicts the next absolute BTC hourly movement: the average of the previous eight hourly returns, or the average of the previous 32? No model is retuned based on future outcomes.",
  fixed:"PARAMETERS FROZEN BEFORE OBSERVATION",duration:"planned hourly bars per venue",minimum:"minimum scored pairs per venue",maxMiss:"maximum tolerated missing candles",baseline:"BASELINE MODEL",challenger:"CHALLENGER MODEL",period:"FIXED WINDOW",
  formula:"PRIMARY LOSS METRIC",formulaText:"Difference between paired mean squared forecast errors in basis-points². A positive value is only a descriptive lower candidate error on that sample, never certified skill.",
  venues:"TWO EXTERNAL VENUE SOURCES",venuesDesc:"Hourly candles are sourced from each venue's public API. Until future data are retrieved and independently checked, API links are not presented as completed evidence.",
  venueState:"SOURCE SELECTED · NO VERIFIED RESULTS",
  noRun:"NOT CAPTURED OR VERIFIED",observations:"Verified scored outcomes",
  captureTitle:"H023 ON-TIME SOURCE CAPTURE LEDGER",captureDesc:"Only actually received complete hourly candles appended within 15 minutes after each hour closes. These are NOT forecasts, exchange signatures or accuracy results.",captureUnavailable:"H023 source ledger is unavailable. Collection coverage is unknown — never silently render zero.",captured:"Closed candles received",coverage:"On-time hourly source coverage",lastHour:"Latest DB-accepted hour",captureNone:"No timely source observations accepted yet.",receipt:"DB-recorded receipt",independent:"COMMON MACRO SHOCKS NOT EXCLUDED",
  independenceTitle:"WHAT COUNTS AS INDEPENDENT?",
  independenceText:"OKX and Coinbase are different venues, but BTC responds to common global shocks. USD and USDT are also not identical quotes. Two API sources are not two independent economic experiments.",
  horizonTitle:"THIS IS NOT H017",
  horizonText:"H017 studies future minute-level VETO observations and has not started. H022 uses closed hourly candles at two external venues. It tests portability of the question across time scales; it is NOT literal replication of H017's results.",
  gates:"SOURCE ADMISSION CHECKLIST",
  rules:[
   {a:"01 / FIXED UTC GRID",b:"Only fully closed UTC-hourly candles. Duplicates, incomplete bars and future rows are rejected."},
   {a:"02 / NO LOOKAHEAD",b:"Forecasts only use the previous 32 hourly changes; the subsequent change is exclusively a target."},
   {a:"03 / NO BACKFILL",b:"Never fill missing hours using another venue. A gap resets the 33-candle warmup."},
   {a:"04 / NO WINNER SHOPPING",b:"Both venue outcomes stay separate. Neither venue, model window nor statistical method can be chosen after results."},
  ],
  waiting:"NO EXPERIMENTAL OUTCOMES AVAILABLE YET",
  waitingText:"Dates, protocols and API availability are not actual market observations. Forecast error charts require captured, audited and published provider records. The browser generates no pretend evidence.",
  links:"REPRODUCIBLE DESIGN & CONNECTED RESEARCH",download:"Download frozen JSON protocol",review:"Peer Review 021",monitor:"Research Monitor 020",h017:"H017 — minute-level study",
  error:"Cannot load the published frozen study design. This page will not fabricate research data.",
  loading:"Reading the public versioned replication protocol...",retry:"Retry",
  limitations:"SCIENTIFIC LIMITATIONS",limitationsText:"This page presents a reproducible plan, not a completed test, validated predictive effect, executable fill or independent scholarly endorsement. Data capture is a separate manual process, not an always-on worker.",
 },
 hy:{
  back:"FINANCIAL FRONTIER / RESEARCH",eyebrow:"MARGARYAN LABS  /  INDEPENDENT REPLICATION LAB 022",
  title:"ԲԱՑԱՀԱՅՏՈՒՄԸ ՊԵՏՔ Է",accent:"ԿՐԿՆՎԻ։",
  desc:"Ստուգում ենք նույն նախապես ամրագրված մաթեմատիկական հարցը երկու արտաքին բորսաների և նոր ապագա ժամանակահատվածի վրա։ Արձանագրությունը հրապարակվում է արդյունքներից առաջ։",
  sober:"ՉԻ ՀԱՍՏԱՏՎԵԼ · ՈՉ ԱՌԵՎՏՐԱՅԻՆ ԱԶԴԱՆՇԱՆ · ՈՉ ԱՆԿԱԽ ԳՐԱԽՈՍՈՒԹՅՈՒՆ",
  phaseTitle:"ՀԵՏԱԶՈՏՈՒԹՅԱՆ ԿԱՐԳԱՎԻՃԱԿ",
  NOT_STARTED:"ԱՐՁԱՆԱԳՐՈՒԹՅՈՒՆԸ ՖԻՔՍՎԱԾ Է · ՍՊԱՍՈՒՄ ԵՆՔ",
  FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED:"ՆՈՐ ԺԱՄԱՆԱԿԱՀԱՏՎԱԾԸ ՍԿՍՎԵԼ Է · ՏՎՅԱԼՆԵՐ ՉԿԱՆ",
  WINDOW_ELAPSED_AWAITING_AUDIT:"ԺԱՄԱՆԱԿԸ ԼՐԱՑԵԼ Է · ՍՊԱՍՈՒՄ ԵՆՔ ԱՈՒԴԻՏԻ",
  timeline:"ՆԱԽԱՊԵՍ ՖԻՔՍՎԱԾ ԺԱՄԱՆԱԿԱՀԱՏՎԱԾ",start:"Սկիզբ",end:"Ավարտ",clock:"Ժամանակի անցումը",clockWarning:"Ժամանակի անցումը չի նշանակում տվյալների հավաքում։",
  prereg:"ՀՐԱՊԱՐԱԿԱՅԻՆ ԱՐՁԱՆԱԳՐՈՒԹՅՈՒՆ",researchQuestion:"ՀԵՏԱԶՈՏԱԿԱՆ ՀԱՐՑ",
  descQuestion:"Համեմատվում է BTC-ի հաջորդ ժամային բացարձակ շարժի կանխատեսումը՝ վերջին 8 և վերջին 32 ժամային փոփոխությունների միջիններով։",
  fixed:"ՆԱԽԱՊԵՍ ՖԻՔՍՎԱԾ ՊԱՐԱՄԵՏՐԵՐ",duration:"ժամային մոմ յուրաքանչյուր բորսայի համար",minimum:"նվազագույն ստուգված զույգեր",maxMiss:"թույլատրելի բացթողումներ",baseline:"ՀԻՄՆԱԿԱՆ ՄՈԴԵԼ",challenger:"ՓՈՐՁԱՐԿՎՈՂ ՄՈԴԵԼ",period:"ՖԻՔՍՎԱԾ ԺԱՄԱՆԱԿԱՀԱՏՎԱԾ",
  formula:"ՉԱՓՄԱՆ ՀԻՄՆԱԿԱՆ ՄԵՏՐԻԿԱ",formulaText:"Երկու մոդելների քառակուսային սխալների միջին տարբերությունը։ Դրական արդյունքը ինքնին գիտական հաստատում չէ։",
  venues:"ԵՐԿՈՒ ԱՐՏԱՔԻՆ ԲՈՐՍԱՆԵՐ",venuesDesc:"Ժամային տվյալները պետք է ստացվեն յուրաքանչյուր բորսայի հանրային API-ից։ Արդյունքներ դեռ չեն հաստատվել։",
  venueState:"ԱՂԲՅՈՒՐԸ ԸՆՏՐՎԱԾ Է · ԱՐԴՅՈՒՆՔ ՉԿԱ",
  noRun:"ԴԵՌ ՉԻ ՀԱՎԱՔՎԵԼ",observations:"Հաստատված ելքեր",
  captureTitle:"H023 / ԱՂԲՅՈՒՐԻ ԺԱՄԱՆԱԿԱՅԻՆ ՄԱՏՅԱՆ",captureDesc:"Միայն ժամի փակումից հետո 15 րոպեի ընթացքում բազայում գրանցված իրական ժամային տվյալներ։ Ոչ կանխատեսումներ կամ բորսայական ստորագրություններ։",captureUnavailable:"H023 տվյալները հասանելի չեն. հավաքագրման վիճակը անհայտ է։",captured:"Գրանցված ժամային մոմեր",coverage:"Ժամանակին ստացված տվյալների բաժին",lastHour:"Վերջին ընդունված ժամը",captureNone:"Նոր ժամային տվյալներ դեռ չեն ընդունվել։",receipt:"Բազայի ընդունման ժամը",independent:"ԸՆԴՀԱՆՈՒՐ ՇՈՒԿԱՅԱԿԱՆ ԱԶԴԵՑՈՒԹՅՈՒՆ",
  independenceTitle:"ԻՆՉ Է ՆՇԱՆԱԿՈՒՄ ԱՆԿԱԽ",
  independenceText:"OKX և Coinbase բորսաները տարբեր են, սակայն BTC-ն արձագանքում է նույն համաշխարհային իրադարձություններին։ USD և USDT արժույթները նույնը չեն։",
  horizonTitle:"ՍԱ H017-Ի ՈՒՂՂԱԿԻ ԿՐԿՆՈՒԹՅՈՒՆԸ ՉԷ",
  horizonText:"H017-ը նախատեսված է րոպեական դիտարկումների համար և դեռ չի գործարկվել։ H022-ը ուսումնասիրում է ժամային տվյալները երկու այլ աղբյուրից։",
  gates:"ՏՎՅԱԼՆԵՐԻ ՍՏՈՒԳՄԱՆ ՊԱՅՄԱՆՆԵՐ",
  rules:[
   {a:"01 / UTC ԺԱՄԱՆԱԿ",b:"Միայն ամբողջությամբ փակված ժամային մոմեր։ Կրկնվող և ապագայի գրանցումները մերժվում են։"},
   {a:"02 / ԱՌԱՆՑ ԱՊԱԳԱՅԻ ՏՎՅԱԼՆԵՐԻ",b:"Կանխատեսումն օգտագործում է միայն անցած 32 դիտարկումները։"},
   {a:"03 / ՉԼՐԱՑՆԵԼ ԲԱՑԹՈՂՈՒՄՆԵՐԸ",b:"Այլ բորսայի տվյալներով բաց թողնված ժամերը չեն լրացվում։"},
   {a:"04 / ՉԸՆՏՐԵԼ ՀԱՂԹՈՂԻՆ",b:"Երկու բորսաների արդյունքները պետք է ցուցադրվեն առանձին։"},
  ],
  waiting:"ՀԵՏԱԶՈՏՈՒԹՅԱՆ ԱՐԴՅՈՒՆՔ ԴԵՌ ՉԿԱ",
  waitingText:"Ամսաթվերը և API-ները իրական դիտարկումներ չեն։ Գրաֆիկները կհայտնվեն միայն հաստատված հրապարակումից հետո։",
  links:"ԲԱՑ ԿԱՆՈՆՆԵՐ ԵՎ ՀԵՏԱԶՈՏՈՒԹՅՈՒՆՆԵՐ",download:"Ներբեռնել արձանագրությունը JSON",review:"Peer Review 021",monitor:"Research Monitor 020",h017:"H017 — րոպեական հետազոտություն",
  error:"Չհաջողվեց ստանալ հրապարակված արձանագրությունը։ Հորինված արդյունքներ չեն ցուցադրվում։",
  loading:"Կարդում ենք գիտական արձանագրությունը...",retry:"Կրկին",
  limitations:"ԳԻՏԱԿԱՆ ՍԱՀՄԱՆԱՓԱԿՈՒՄՆԵՐ",limitationsText:"Էջը ցույց է տալիս մեթոդաբանությունը, ոչ թե ավարտված ուսումնասիրություն կամ հաստատված եկամտաբերություն։ Անկախ գրախոսություն չկա, տվյալներն ավտոմատ չեն հավաքվում։",
 },
} as const;

function ReplicationLab022(){
 const {language,changeLanguage}=useAcademyLanguage();
 const t=copy[language];
 const [protocol,setProtocol]=useState<FrozenReplicationProtocol|null>(null);
 const [status,setStatus]=useState<"LOADING"|"READY"|"ERROR">("LOADING");
 const [now,setNow]=useState(Date.now());
 const [reload,setReload]=useState(0);
 const [capture,setCapture]=useState<H023CaptureStatus|null>(null);
 const [captureState,setCaptureState]=useState<"LOADING"|"READY"|"UNKNOWN">("LOADING");
 useEffect(()=>{
  const ctrl=new AbortController();
  const run=async()=>{
   try{
    const response=await fetch("/research/replication-022-protocol.json",
      {cache:"no-store",signal:ctrl.signal});
    if(!response.ok)throw new Error("H022_PROTOCOL_NOT_PUBLIC");
    const parsed=parseH022Protocol(await response.json());
    if(!ctrl.signal.aborted){setProtocol(parsed);setStatus("READY");}
   }catch{
    if(!ctrl.signal.aborted){setProtocol(null);setStatus("ERROR");}
   }
  };void run();return()=>ctrl.abort();
 },[reload]);
 useEffect(()=>{
   let active=true;
   const check=async()=>{
     if(!supabase){if(active){setCapture(null);setCaptureState("UNKNOWN");}return;}
     try{
       const {data,error}=await supabase.rpc("veto_research_h023_public_status");
       if(error||data==null)throw (error??new Error("H023_STATUS_NOT_PUBLISHED"));
       const parsed=parseH023Status(data);
       if(active){setCapture(parsed);setCaptureState("READY");}
     }catch{if(active){setCapture(null);setCaptureState("UNKNOWN");}}
   };
   void check();const id=window.setInterval(()=>void check(),60_000);
   return ()=>{active=false;window.clearInterval(id);};
 },[reload]);
 useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),10_000);
  return ()=>window.clearInterval(id);},[]);
 const readiness=useMemo(()=>protocol?evaluateH022Readiness(protocol,now):null,[protocol,now]);
 const sourceCoverage=capture?h023Coverage(capture):null;
 const metricCards=protocol?[
  {value:protocol.holdout.hoursExpected.toLocaleString("en-US"),label:t.duration},
  {value:protocol.holdout.minimumPairedScoresPerVenue.toLocaleString("en-US"),label:t.minimum},
  {value:(protocol.holdout.maximumMissingSourceFraction*100).toFixed(0)+"%",label:t.maxMiss},
  {value:"0",label:t.observations},
 ]:[];
 return <main className="veto-research-detail min-h-screen min-w-0 overflow-x-clip bg-[#07090d] text-white"><PublicNav/>
  <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
  <div className="mx-auto max-w-[1560px] px-4 pb-28 pt-5 sm:px-8 lg:px-12">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
    <Link to="/research-review" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-white/55 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
    <div className="flex rounded-xl border border-white/10 p-1">{ACADEMY_LANGUAGES.map(l=><button key={l.code} type="button" onClick={()=>changeLanguage(l.code)} className={`min-h-9 rounded-lg px-3 font-mono text-[10px] font-black ${language===l.code?"bg-[#ff806a] text-black":"text-white/45"}`}>{l.code.toUpperCase()}</button>)}</div>
   </div>
   <header className="relative overflow-hidden border-b border-white/10 pb-12 pt-14 sm:pt-20">
    <div className="pointer-events-none absolute -right-4 top-0 font-mono text-[clamp(9rem,19vw,22rem)] font-black leading-none tracking-[-.16em] text-white/[.025]">022</div>
    <div className="relative flex items-center gap-2 font-mono text-[10px] font-black tracking-[.15em] text-[#ff9780]"><FlaskConical className="size-4"/>{t.eyebrow}</div>
    <h1 className="relative mt-7 text-[clamp(2.4rem,7.5vw,7.5rem)] font-black leading-[.96] tracking-[-.078em]">{t.title}<br/><span className="text-[#ff785f]">{t.accent}</span></h1>
    <p className="relative mt-7 max-w-4xl text-sm leading-8 text-white/50">{t.desc}</p>
    <p className="relative mt-6 inline-flex flex-wrap gap-2 rounded-xl border border-[#ff856d]/25 bg-[#ff856d]/[.04] px-4 py-3 font-mono text-[10px] font-black tracking-[.04em] text-[#ffb39f]"><ShieldAlert className="size-4 shrink-0"/>{t.sober}</p>
   </header>
   {status!=="READY"||!protocol||!readiness?
    <div role="status" className="mt-6 flex min-h-[220px] flex-col items-center justify-center gap-5 rounded-2xl border border-white/10 bg-[#0e1319] p-8 text-center text-sm leading-7 text-white/45"><Database className="size-8 text-white/35"/>{status==="LOADING"?t.loading:t.error}{status==="ERROR"&&<button type="button" onClick={()=>{setStatus("LOADING");setReload(x=>x+1);}} className="min-h-11 rounded-lg border border-white/20 px-5 text-xs font-bold text-white/80"><RefreshCw className="mr-2 inline size-4"/>{t.retry}</button>}</div>:
    <>
     <section className="mt-5 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.22fr)_minmax(0,.78fr)]">
      <article className="rounded-2xl border border-[#ff785f]/25 bg-[radial-gradient(ellipse_at_70%_5%,rgba(255,108,87,.1),transparent_65%),linear-gradient(125deg,#17171c,#0a1016)] p-5 sm:p-8">
       <p className="flex items-center gap-2 font-mono text-[10px] font-black tracking-[.12em] text-[#ffa08a]"><LockKeyhole className="size-4"/>{t.phaseTitle}</p>
       <h2 className="mt-5 text-xl font-black leading-[1.1] tracking-[-.05em] sm:text-3xl">{t[readiness.phase]}</h2>
       <p className="mt-5 font-mono text-[10px] leading-6 text-white/50">{protocol.experimentId}</p>
       <div className="mt-5 flex flex-wrap gap-2"><span className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[10px] text-white/50">{protocol.protocol}</span><span className="rounded-lg border border-[#ff8069]/20 px-3 py-2 font-mono text-[10px] font-black text-[#ff9b88]">NOT_VALIDATED</span></div>
      </article>
      <article className="rounded-2xl border border-white/10 bg-[#10151b] p-5 sm:p-8">
       <p className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[.13em] text-[#ff9c84]"><CalendarDays className="size-4"/>{t.timeline}</p>
       <div className="mt-5 flex items-center justify-between gap-4 font-mono text-[10px] text-white/45"><span>{t.start}</span><span>{t.end}</span></div>
       <div className="mt-2 flex justify-between font-mono text-[11px] font-bold text-white/90"><span>11 OCT 2026</span><span>10 DEC 2026</span></div>
       <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#ff6555] to-[#ffa18f]" style={{width:`${readiness.chronologyElapsedPct}%`}}/></div>
       <p className="mt-4 font-mono text-xs font-bold text-white">{t.clock}: {readiness.chronologyElapsedPct.toFixed(2)}%</p>
       <p className="mt-3 text-[11px] leading-6 text-white/40">{t.clockWarning}</p>
      </article>
     </section>
     <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{metricCards.map(x=><div key={x.label} className="min-w-0 rounded-xl border border-white/10 bg-[#11151b] p-5"><p className="font-mono text-2xl font-black sm:text-3xl">{x.value}</p><p className="mt-3 text-[10px] leading-6 text-white/50">{x.label}</p></div>)}</div>
     <section className="mt-5 rounded-2xl border border-[#9caac5]/25 bg-[radial-gradient(ellipse_at_85%_0%,rgba(127,150,186,.08),transparent_60%),linear-gradient(120deg,#141923,#0b1017)] p-5 sm:p-8">
       <div className="flex flex-wrap items-start justify-between gap-3">
         <div className="max-w-4xl"><p className="font-mono text-[10px] font-black tracking-[.14em] text-[#c1cee4]">{t.captureTitle}</p><p className="mt-3 text-xs leading-7 text-white/55">{t.captureDesc}</p></div>
         <span className="rounded-lg border border-white/10 bg-white/[.03] px-3 py-2 font-mono text-[10px] text-white/50">PROVIDER PUBLIC API · UNATTESTED</span>
       </div>
       {!sourceCoverage||!capture?<p role="status" className="mt-5 rounded-xl border border-white/10 p-5 text-xs leading-6 text-white/50">{captureState==="UNKNOWN"?t.captureUnavailable:t.loading}</p>:
       <>
         <div className="mt-6 grid gap-3 sm:grid-cols-3">
           <div className="rounded-xl border border-white/10 bg-white/[.025] p-5"><p className="text-[10px] leading-5 text-white/45">{t.captured}</p><p className="mt-3 font-mono text-3xl font-black text-white">{sourceCoverage.observed.toLocaleString("en-US")}</p></div>
           <div className="rounded-xl border border-white/10 bg-white/[.025] p-5"><p className="text-[10px] leading-5 text-white/45">{t.coverage}</p><p className="mt-3 font-mono text-3xl font-black text-white">{sourceCoverage.coveragePct.toFixed(1)}%</p></div>
           <div className="rounded-xl border border-white/10 bg-white/[.025] p-5"><p className="text-[10px] leading-5 text-white/45">EXTERNAL PROVENANCE VERIFIED</p><p className="mt-3 font-mono text-3xl font-black text-[#ffab98]">NO</p></div>
         </div>
         <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gradient-to-r from-[#8c9fb6] to-[#c6d2dc]" style={{width:`${sourceCoverage.coveragePct}%`}}/></div>
         <div className="mt-5 grid gap-3 sm:grid-cols-2">{capture.venues.map(v=><article key={v.venue} className="min-w-0 rounded-xl border border-white/10 bg-white/[.03] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-mono text-xs font-black">{v.venue} · {v.instrument}</p><span className="font-mono text-xl font-black text-[#c9d5e5]">{v.observations}</span></div>
           <p className="mt-3 text-[11px] text-white/45">{t.lastHour}: {v.lastBarOpen??"—"}</p><p className="mt-2 text-[11px] text-white/45">{t.receipt}: {v.lastIngestedAt??"—"}</p></article>)}</div>
         {!sourceCoverage.anyEvidence&&<p className="mt-5 text-xs leading-6 text-white/40">{t.captureNone}</p>}
       </>}
     </section>
     <section className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
      <article className="rounded-2xl border border-white/10 bg-[#0d1118] p-5 sm:p-8">
       <p className="flex items-center gap-2 font-mono text-[10px] font-black tracking-[.14em] text-[#ff9884]"><Waypoints className="size-4"/>{t.researchQuestion}</p>
       <h3 className="mt-5 text-xl font-black tracking-[-.04em]">8 VS 32 · NEXT ABSOLUTE LOG RETURN</h3>
       <p className="mt-4 text-xs leading-7 text-white/50">{t.descQuestion}</p>
       <div className="mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="font-mono text-[10px] text-white/50">{t.baseline}</p><p className="mt-3 font-mono text-4xl font-black text-white">32</p><p className="mt-1 text-[10px] text-white/35">CLOSED 1H RETURNS</p></div>
        <div className="rounded-xl border border-[#ff8069]/25 bg-[#ff8069]/[.035] p-4"><p className="font-mono text-[10px] text-[#ffb19f]">{t.challenger}</p><p className="mt-3 font-mono text-4xl font-black text-[#ff957e]">08</p><p className="mt-1 text-[10px] text-white/35">CLOSED 1H RETURNS</p></div>
       </div>
       <p className="mt-7 font-mono text-[10px] font-black tracking-[.14em] text-[#ff9b86]">{t.formula}</p>
       <p className="mt-3 break-words font-mono text-xs text-white/70">MSE(32) − MSE(8) · [bps²]</p>
       <p className="mt-3 text-xs leading-7 text-white/45">{t.formulaText}</p>
      </article>
      <article className="rounded-2xl border border-white/10 bg-[#0d1118] p-5 sm:p-8">
       <p className="flex items-center gap-2 font-mono text-[10px] font-black tracking-[.14em] text-[#ff9884]"><Globe2 className="size-4"/>{t.venues}</p>
       <p className="mt-4 text-xs leading-7 text-white/50">{t.venuesDesc}</p>
       <div className="mt-6 flex flex-col gap-3">{protocol.sources.map(source=><div key={source.venue} className="rounded-xl border border-white/10 bg-white/[.025] px-5 py-5"><div className="flex items-center justify-between gap-2"><p className="text-lg font-black tracking-[-.035em]">{source.venue}</p><span className="rounded-lg border border-white/10 px-2 py-1 font-mono text-[9px] text-white/40">SPOT / 1H</span></div><p className="mt-2 font-mono text-xs text-[#ffa18d]">{source.instrument} · {source.quoteCurrency}</p><p className="mt-3 text-[10px] text-white/40">{t.venueState}</p></div>)}</div>
       <p className="mt-5 text-[11px] leading-6 text-[#ffa797]">{t.independent}</p>
      </article>
     </section>
     <section className="mt-5 grid gap-5 lg:grid-cols-2">
      <article className="rounded-2xl border border-white/10 bg-[#10131a] p-5 sm:p-7"><p className="font-mono text-[10px] font-black tracking-[.13em] text-[#ff9a85]">{t.independenceTitle}</p><p className="mt-4 text-xs leading-7 text-white/55">{t.independenceText}</p></article>
      <article className="rounded-2xl border border-white/10 bg-[#10131a] p-5 sm:p-7"><p className="font-mono text-[10px] font-black tracking-[.13em] text-[#ff9a85]">{t.horizonTitle}</p><p className="mt-4 text-xs leading-7 text-white/55">{t.horizonText}</p></article>
     </section>
     <section className="mt-5 rounded-2xl border border-white/10 bg-[#0d1118] p-5 sm:p-8">
      <p className="flex items-center gap-2 font-mono text-[10px] font-black tracking-[.13em] text-[#ff9c88]"><ShieldCheck className="size-4"/>{t.gates}</p>
      <div className="mt-6 grid gap-3 md:grid-cols-2">{t.rules.map(rule=><article key={rule.a} className="rounded-xl border border-white/10 bg-[#13171e] p-5"><p className="font-mono text-[10px] font-black tracking-[.09em] text-[#ff9881]">{rule.a}</p><p className="mt-3 text-xs leading-7 text-white/50">{rule.b}</p></article>)}</div>
     </section>
     <section className="mt-5 flex flex-wrap items-start gap-5 rounded-2xl border border-[#ff806a]/30 bg-[linear-gradient(110deg,rgba(255,119,97,.075),rgba(255,119,97,.015))] p-5 sm:p-8"><ShieldAlert className="mt-1 size-7 shrink-0 text-[#ff917d]"/><div className="min-w-0 flex-1">
      <h3 className="text-lg font-black tracking-[-.04em] text-white">{t.waiting}</h3><p className="mt-4 max-w-5xl text-xs leading-7 text-white/55">{t.waitingText}</p>
      <p className="mt-5 font-mono text-[10px] font-black tracking-[.1em] text-[#ffab9d]">PUBLISHED SCORES 0 · EXTERNAL REVIEW 0 · LIVE ORDERS 0</p>
     </div></section>
     <section className="mt-5 rounded-2xl border border-white/10 bg-[#11151c] p-5 sm:p-8">
      <p className="font-mono text-[10px] font-black tracking-[.14em] text-[#ff997e]">{t.links}</p>
      <div className="mt-5 flex flex-wrap gap-3">
       <a href="/research/replication-022-protocol.json" download="financial-frontier-h022-frozen-protocol.json" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff806a]/35 bg-[#ff806a]/10 px-5 text-[11px] font-bold text-[#ffb6a6]"><Download className="size-4"/>{t.download}</a>
       <Link to="/research-review" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-5 text-[11px] text-white/65">{t.review}<ArrowRight className="size-4"/></Link>
       <Link to="/research-health" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-5 text-[11px] text-white/65">{t.monitor}<ArrowRight className="size-4"/></Link>
       <Link to="/frontier/h017" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-5 text-[11px] text-white/65">{t.h017}<ArrowRight className="size-4"/></Link>
      </div>
      <div className="mt-6 border-t border-white/10 pt-5"><p className="font-mono text-[10px] font-black text-[#ff9f8c]">{t.limitations}</p><p className="mt-3 max-w-5xl text-xs leading-7 text-white/55">{t.limitationsText}</p></div>
     </section>
    </>
   }
  </div>
 </main>;
}
