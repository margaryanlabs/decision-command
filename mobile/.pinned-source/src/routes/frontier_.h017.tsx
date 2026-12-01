import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {ArrowLeft,ArrowRight,Activity,BookOpen,Check,Clock3,Database,FlaskConical,LockKeyhole,RefreshCw,ShieldAlert,TriangleAlert,TrendingUp} from "lucide-react";
import {ResponsiveContainer,LineChart,Line,BarChart,Bar,ReferenceLine,CartesianGrid,Tooltip,XAxis,YAxis,Cell} from "recharts";
import {PublicNav} from "@/components/public/public-nav";
import {useAcademyLanguage,ACADEMY_LANGUAGES} from "@/lib/academy-language";
import {supabase} from "@/lib/supabase";
import {parseH017Report,h017Review,type H017Report} from "@/domain/education/h017-public";

export const Route=createFileRoute("/frontier/h017")({
  head:()=>({meta:[
    {title:"Financial Frontier H017 — prospective registered volatility hypothesis | VETO"},
    {name:"description",content:"Pre-registered scientific volatility hypothesis comparing fixed 8-vs-32 return forecasts on truly prospective BTC observations; not trading advice."},
  ]}),
  component:ResearchH017,
});

const I={
 ru:{
  back:"FINANCIAL FRONTIER",hero:"ПРОВЕРЯЕМ ГИПОТЕЗУ.",sub:"НЕ ПОДГОНЯЕМ РЕЗУЛЬТАТ.",
  explain:"Можно ли предсказать величину следующего движения BTC точнее, если использовать последние 8 наблюдений вместо 32? Мы заранее фиксируем обе формулы, затем записываем прогноз ДО появления следующей цены.",
  tag:"MARGARYAN LABS / PROSPECTIVE RESEARCH / H017",not:"НЕ ТОРГОВЫЙ СИГНАЛ · НЕ ПОДТВЕРЖДЕНО",stage:"СТАТУС ИССЛЕДОВАНИЯ",
  no:"Протокол ещё не опубликован",warm:"НАКОПЛЕНИЕ 33 НОВЫХ НАБЛЮДЕНИЙ",collect:"ПРОГНОЗЫ ЗАПИСЫВАЮТСЯ",desc:"ТОЛЬКО ОПИСАТЕЛЬНОЕ СРАВНЕНИЕ",hold:"ОГРАНИЧЕНИЕ КАЧЕСТВА ДАННЫХ",missed:"Пропуски из-за простоя H017",missedInfo:"Некоторые исходы появились, пока исследовательский обработчик не работал. Их нельзя оценивать задним числом: они честно помечены как исключённые из анализа.",
  noDetail:"Ни одного публичного протокола H017 не найдено. Исторические данные не будут выдаваться за будущие прогнозы. Исследование запустится только после регистрации и включения серверного кода.",
  network:"Не удалось получить опубликованный научный протокол из базы. Никаких вымышленных графиков.",
  prereg:"Зарегистрировано",protocol:"Протокол",frozen:"Правила неизменны",models:"КОНТРОЛЬ И ГИПОТЕЗА",baseline:"КОНТРОЛЬ · 32 НАБЛЮДЕНИЯ",candidate:"ГИПОТЕЗА · 8 НАБЛЮДЕНИЙ",
  baselineInfo:"Среднее абсолютное логарифмическое изменение BTC за последние 32 новых интервала.",candidateInfo:"Среднее абсолютное логарифмическое изменение BTC за последние 8 новых интервалов.",
  time:"ПРОГНОЗ ДО ИСХОДА",timeText:"Прогноз при событии t фиксируется в базе. Только после следующего события t+1 он сравнивается с фактическим движением.",
  metrics:"ПРОСПЕКТИВНЫЕ РЕЗУЛЬТАТЫ",forecasts:"Записано прогнозов",scored:"Оценено на новых данных",censored:"Пропуски / исключено",days:"Дней с регистрации",
  mseB:"Ошибка контрольной модели",mseC:"Ошибка гипотезы",delta:"Разница ошибок · baseline − challenger",deltaDesc:"Положительное число означает меньшую ошибку гипотезы на данном наборе наблюдений. Это НЕ означает доказанного преимущества.",
  graph:"ПРОГНОЗ И ФАКТ НА СЛЕДУЮЩЕМ НАБЛЮДЕНИИ",graphSub:"В базисных пунктах (bps). Только новые исходы, оцененные после публикации прогноза.",
  scores:"ПОСЛЕДОВАТЕЛЬНОСТЬ РАЗНИЦЫ ОШИБОК",scoresSub:"Разность квадратов ошибок по каждой оценённой паре. Отсутствующие интервалы не заменяются нулями.",
  last:"ПОСЛЕДНИЙ ЗАФИКСИРОВАННЫЙ ПРОГНОЗ",next:"Результат появится только с последующим подходящим наблюдением.",
  evidence:"НАУЧНЫЕ УСЛОВИЯ",gates:"Для описательной проверки нужны ≥1000 пар прогнозов и ≥7 дней наблюдений. Эти пороги не заменяют статистическую мощность или независимую репликацию.",
  limits:"ОГРАНИЧЕНИЯ",limitText:"Источник VETO — внутренние ценовые метки, а не подписанные биржевые исполнимые котировки. Нерегулярные интервалы и пропуски могут влиять на выводы. Повторные минутные прогнозы статистически зависимы; здесь нет p-value, заявлений об открытии, ожидаемой прибыли или разрешения торговать.",
  real:"РЕАЛЬНЫЕ ОРДЕРА ОТКЛЮЧЕНЫ",link:"Открыть Forward Paper",notYet:"Нужны новые наблюдения. График нельзя дорисовать прошлой историей.",
  collected:"Собрано наблюдений",source:"Источник не подтверждён независимо",metric:"MSE · bps²",
 },
 en:{
  back:"FINANCIAL FRONTIER",hero:"REGISTER THE HYPOTHESIS.",sub:"DON'T REWRITE THE RESULT.",
  explain:"Can an eight-observation adaptive volatility estimate forecast BTC's next absolute move more accurately than a fixed 32-observation baseline? Both equations are frozen first, and each forecast is recorded BEFORE the next observation.",
  tag:"MARGARYAN LABS / PROSPECTIVE RESEARCH / H017",not:"NOT A TRADE SIGNAL · NOT VALIDATED",stage:"RESEARCH STATUS",
  no:"No public protocol registered",warm:"WARMING UP 33 NEW OBSERVATIONS",collect:"RECORDING PROSPECTIVE FORECASTS",desc:"DESCRIPTIVE COMPARISON ONLY",hold:"DATA QUALITY HOLD",missed:"Research-worker missed outcomes",missedInfo:"Some outcomes arrived while the H017 research processor was offline. Those forecasts remain explicitly censored, never retroactively scored.",
  noDetail:"No published H017 registration is available. Historical data will never be relabeled as prospective forecasts. Collection begins only after pre-registration and explicit worker activation.",
  network:"The public research protocol is unavailable. No fabricated charts.",
  prereg:"Pre-registered",protocol:"Protocol",frozen:"Rules remain immutable",models:"FROZEN CONTROL AND HYPOTHESIS",baseline:"CONTROL · 32 OBSERVATIONS",candidate:"HYPOTHESIS · 8 OBSERVATIONS",
  baselineInfo:"Mean absolute BTC log return over the last 32 newly observed intervals.",candidateInfo:"Mean absolute BTC log return over the last eight newly observed intervals.",
  time:"FORECAST BEFORE OUTCOME",timeText:"A prediction at t is stored in the database. Only a subsequent qualifying event t+1 can score that frozen prediction.",
  metrics:"PROSPECTIVE RESULTS",forecasts:"Frozen forecasts",scored:"Newly scored outcomes",censored:"Gap-censored forecasts",days:"Days since registration",
  mseB:"Control model squared error",mseC:"Hypothesis squared error",delta:"Paired error difference · baseline − challenger",deltaDesc:"Positive means the candidate had a lower observed squared error. It does NOT establish a statistically significant edge.",
  graph:"PREDICTIONS VS NEXT OBSERVED MOVEMENT",graphSub:"Basis points (bps). Only outcomes recorded AFTER predictions were frozen.",
  scores:"PAIRED LOSS DIFFERENCE BY OUTCOME",scoresSub:"Squared-error difference for each eligible pair. Missing intervals are never reconstructed as successes.",
  last:"LAST FROZEN FORECAST",next:"Its outcome can only be observed at a qualifying subsequent mark.",
  evidence:"SCIENTIFIC ADMISSION",gates:"Descriptive review requires at least 1,000 paired scores and seven days of collection. These are NOT statistical power or independent replication guarantees.",
  limits:"SCIENTIFIC LIMITATIONS",limitText:"VETO source marks are internal and not independently exchange-signed executable quotes. Irregular intervals and missing events alter inference. Minute forecast outcomes are dependent; no p-values, discovery claims, promised returns or trading authorization are presented.",
  real:"REAL ORDERS DISABLED",link:"Open Forward Paper",notYet:"More future observations are required; historical bars cannot fill the graph.",
  collected:"Observed outcomes",source:"Source not independently authenticated",metric:"MSE · bps²",
 },
 hy:{
  back:"FINANCIAL FRONTIER",hero:"ԳՐԱՆՑԵՆՔ ՎԱՐԿԱԾԸ։",sub:"ՉՓՈԽԵՆՔ ԱՐԴՅՈՒՆՔԸ։",
  explain:"Կարո՞ղ է վերջին 8 դիտարկման տատանողականությունը հաջորդ BTC շարժը կանխատեսել ավելի լավ, քան 32 դիտարկման վերահսկիչը։ Երկու բանաձևերն էլ ամրագրվում են մինչև նոր արդյունքի ստանալը։",
  tag:"MARGARYAN LABS / PROSPECTIVE RESEARCH / H017",not:"ՈՉ ԱՌԵՎՏՐԱՅԻՆ ԱԶԴԱՆՇԱՆ · ՉԻ ՀԱՍՏԱՏՎԵԼ",stage:"ՓՈՐՁԻ ԿԱՐԳԱՎԻՃԱԿ",
  no:"Հանրային արձանագրություն դեռ չկա",warm:"ՍՊԱՍՈՒՄ ԵՆՔ 33 ՆՈՐ ԴԻՏԱՐԿՄԱՆ",collect:"ՆՈՐ ԿԱՆԽԱՏԵՍՈՒՄՆԵՐ ԵՆ ԳՐԱՆՑՎՈՒՄ",desc:"ՄԻԱՅՆ ՆԿԱՐԱԳՐԱԿԱՆ ՀԱՄԵՄԱՏՈՒԹՅՈՒՆ",hold:"ՏՎՅԱԼՆԵՐԻ ՈՐԱԿԻ ՍԱՀՄԱՆԱՓԱԿՈՒՄ",missed:"Մշակիչի բաց թողած ելքեր",missedInfo:"Որոշ արդյունքներ ստացվել են այն ժամանակ, երբ գիտական մշակիչն անջատված էր։ Դրանք չեն գնահատվում հետադարձ կերպով։",
  noDetail:"H017 հանրային արձանագրություն դեռ չկա։ Հին տվյալները չեն ներկայացվի որպես նոր կանխատեսումներ։",
  network:"Չհաջողվեց ստանալ արձանագրությունը։ Հորինված տվյալներ չկան։",
  prereg:"Նախապես գրանցված",protocol:"Արձանագրություն",frozen:"Կանոնները չեն փոփոխվում",models:"ՎԵՐԱՀՍԿԻՉ ԵՎ ՎԱՐԿԱԾ",baseline:"ՎԵՐԱՀՍԿԻՉ · 32 ԴԻՏԱՐԿՈՒՄ",candidate:"ՎԱՐԿԱԾ · 8 ԴԻՏԱՐԿՈՒՄ",
  baselineInfo:"BTC-ի վերջին 32 նոր միջակայքերի միջին բացարձակ լոգարիթմական փոփոխություն։",candidateInfo:"BTC-ի վերջին 8 նոր միջակայքերի միջին բացարձակ լոգարիթմական փոփոխություն։",
  time:"ԿԱՆԽԱՏԵՍՈՒՄԸ՝ ԱՐԴՅՈՒՆՔԻՑ ԱՌԱՋ",timeText:"t պահին կանխատեսումը գրանցվում է։ Միայն t+1 նոր դիտարկումը կարող է ստուգել այն։",
  metrics:"ՆՈՐ ԱՐԴՅՈՒՆՔՆԵՐ",forecasts:"Կանխատեսումներ",scored:"Ստուգված ելքեր",censored:"Բացթողումներ",days:"Գրանցումից անցած օրեր",
  mseB:"Վերահսկիչի սխալը",mseC:"Վարկածի սխալը",delta:"Սխալների տարբերություն",deltaDesc:"Դրականը նշանակում է ավելի փոքր նկարագրական սխալ։ Չի հաստատում կանխատեսման առավելություն։",
  graph:"ԿԱՆԽԱՏԵՍՈՒՄՆԵՐ ԵՎ ՆՈՐ ՓԱՍՏԵՐ",graphSub:"Հիմնական կետեր (bps)։ Միայն նախապես գրանցված կանխատեսումներից հետո ստացված ելքերը։",
  scores:"ՍԽԱԼՆԵՐԻ ՏԱՐԲԵՐՈՒԹՅՈՒՆԸ",scoresSub:"Յուրաքանչյուր նոր զույգի քառակուսային սխալների տարբերություն։",
  last:"ՎԵՐՋԻՆ ԱՄՐԱԳՐՎԱԾ ԿԱՆԽԱՏԵՍՈՒՄ",next:"Արդյունքը կլինի միայն հաջորդ դիտարկումից հետո։",
  evidence:"ԳԻՏԱԿԱՆ ՊԱՅՄԱՆՆԵՐ",gates:"Նկարագրական ստուգման համար անհրաժեշտ է 1000 զույգ և 7 օր։ Անկախ հաստատում դեռ չկա։",
  limits:"ՍԱՀՄԱՆԱՓԱԿՈՒՄՆԵՐ",limitText:"VETO-ի տվյալներն անկախ բորսայով ստորագրված չեն։ Ժամային բացթողումները ազդում են արդյունքի վրա։ Չկան p-value, ապացուցված եկամտաբերություն կամ իրական գործարքի իրավունք։",
  real:"ԻՐԱԿԱՆ ԳՈՐԾԱՐՔՆԵՐՆ ԱՆՋԱՏՎԱԾ ԵՆ",link:"Բացել Forward Paper",notYet:"Անհրաժեշտ են նոր դիտարկումներ, հին պատմությամբ լրացում չի կատարվում։",
  collected:"Ստուգված ելքեր",source:"Աղբյուրն անկախ չի հաստատվել",metric:"MSE · bps²",
 },
} as const;
const tick={contentStyle:{background:"#0b0f16",border:"1px solid rgba(255,255,255,.16)",borderRadius:12,fontSize:11,color:"#fff"}};
const fmt=(v:number|null,digits=4)=>v===null?"—":new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(v);
function ResearchH017(){
 const {language,changeLanguage}=useAcademyLanguage(),t=I[language];
 const [report,setReport]=useState<H017Report|null>(null);
 const [phase,setPhase]=useState<"LOADING"|"READY"|"AWAITING"|"ERROR">("LOADING");
 const [retry,setRetry]=useState(0);
 const [clock,setClock]=useState(Date.now());
 useEffect(()=>{
  let active=true;
  const get=async()=>{
   if(!supabase){if(active){setPhase("ERROR");setReport(null);}return;}
   try{
    const {data,error}=await supabase.rpc("veto_research_h017_public_snapshot");
    if(error)throw error;
    const next=data==null?null:parseH017Report(data);
    if(active){setReport(next);setPhase(next?"READY":"AWAITING");setClock(Date.now());}
   }catch{
    if(active){setPhase("ERROR");setReport(null);}
   }
  };
  void get();const timer=window.setInterval(()=>void get(),60_000);
  return ()=>{active=false;window.clearInterval(timer);};
 },[retry]);
 const review=h017Review(report,clock);
 const stage=review.stage==="WARMING_UP"?t.warm:
   review.stage==="COLLECTING"?t.collect:
   review.stage==="DESCRIPTIVE_ONLY"?t.desc:
   review.stage==="DATA_QUALITY_HOLD"?t.hold:t.no;
 const scored=useMemo(()=>report?.recentResults.filter(x=>x.status==="SCORED").map((x,i)=>({
  index:i+1,time:x.outcomeTs,actual:x.actualAbsBps,baseline:x.baselineBps,
  candidate:x.challengerBps,delta:x.deltaBps2,
 }))??[],[report]);
 const m=report?.lastFrozenForecast;
 return <main className="min-h-screen min-w-0 overflow-x-clip bg-[#06080c] text-white"><PublicNav/>
  <div className="mx-auto max-w-[1540px] px-4 pb-28 pt-5 sm:px-8 lg:px-10">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
    <Link to="/frontier" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-white/55 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
    <div className="flex items-center gap-2"><span className="rounded-xl border border-[#ff7863]/25 bg-[#ff7863]/10 px-3 py-2 font-mono text-[10px] font-black text-[#ff9a87]">{t.not}</span><div className="flex rounded-xl border border-white/10 p-1">{ACADEMY_LANGUAGES.map(l=><button key={l.code} onClick={()=>changeLanguage(l.code)} type="button" className={`min-h-9 rounded-lg px-3 text-[10px] font-black ${language===l.code?"bg-[#ff7764] text-black":"text-white/45"}`}>{l.code.toUpperCase()}</button>)}</div></div>
   </div>
   <header className="relative overflow-hidden border-b border-white/10 pb-12 pt-14 sm:pt-20">
    <div className="pointer-events-none absolute -right-8 top-0 select-none font-mono text-[210px] font-black tracking-[-.15em] text-white/[.025]">017</div>
    <div className="relative flex items-center gap-2 font-mono text-[10px] font-black tracking-[.15em] text-[#ff806e]"><FlaskConical className="size-4"/>{t.tag}</div>
    <h1 className="relative mt-7 text-[clamp(2.5rem,8vw,7.9rem)] font-black leading-[.94] tracking-[-.078em]">{t.hero}<br/><span className="text-[#ff7462]">{t.sub}</span></h1>
    <p className="relative mt-6 max-w-4xl text-sm leading-8 text-white/50">{t.explain}</p>
   </header>
   <div className="mt-5 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-5">
    {[
      {k:t.forecasts,v:report?report.forecastCount.toLocaleString("en-US"):"—"},
      {k:t.scored,v:report?report.scoredCount.toLocaleString("en-US"):"—"},
      {k:t.censored,v:report?report.censoredCount.toLocaleString("en-US"):"—"},
      {k:t.missed,v:report?report.missedWorkerCount.toLocaleString("en-US"):"—"},
      {k:t.days,v:report?review.days.toFixed(2):"—"},
    ].map(x=><div key={x.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold leading-5 tracking-[.06em] text-white/45">{x.k}</p><p className="mt-3 font-mono text-2xl font-black">{x.v}</p></div>)}
   </div>
   <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,.5fr)]">
    <article className="rounded-2xl border border-[#ff7462]/25 bg-[linear-gradient(130deg,#161417,#0b1017)] p-5 sm:p-7"><p className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[.13em] text-[#ff9783]"><Activity className="size-4"/>{t.stage}</p><h2 className="mt-4 text-xl font-black tracking-[-.055em] sm:text-3xl">{phase==="READY"?stage:t.no}</h2><p className="mt-3 text-xs leading-7 text-white/55">{phase==="ERROR"?t.network:report?t.gates:t.noDetail}</p>
     <div className="mt-5 flex flex-wrap items-center gap-2"><span className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] text-white/60">{report?.protocol??"H017 / REGISTRATION"}</span><span className="rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] text-white/45">{t.real}</span></div>
     {phase==="ERROR"&&<button type="button" onClick={()=>{setPhase("LOADING");setRetry(x=>x+1);}} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-4 text-xs font-bold"><RefreshCw className="size-4"/>{t.no}</button>}
    </article>
    <article className="rounded-2xl border border-white/10 bg-[#0d1117] p-5 sm:p-7"><p className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[.13em] text-[#ff9783]"><LockKeyhole className="size-4"/>{t.frozen}</p><p className="mt-4 text-[11px] leading-7 text-white/45">{t.prereg}</p><p className="mt-2 font-mono text-sm font-bold text-white/80">{report?new Date(report.preregisteredAt).toISOString().replace("T"," ").slice(0,19)+" UTC":"—"}</p><p className="mt-4 text-[10px] leading-6 text-white/40">{t.source}</p><Link to="/research-health" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 px-3 text-[11px] font-bold text-[#c9d5e4]">{language==="ru"?"Проверить состояние исследований":language==="hy"?"Ստուգել ուսումնասիրությունների վիճակը":"Research monitor 020"}<ArrowRight className="size-4"/></Link><br/><Link to="/forward-paper" className="mt-4 inline-flex min-h-11 items-center gap-2 text-xs font-extrabold text-[#ff967f]">{t.link}<ArrowRight className="size-4"/></Link></article>
   </section>
   {report&&report.missedWorkerCount>0&&<div role="alert" className="mt-5 flex items-start gap-3 rounded-2xl border border-[#ff7462]/35 bg-[#ff7462]/[.065] p-5 text-xs leading-7 text-[#ffc0af]"><TriangleAlert className="mt-1 size-5 shrink-0"/><div><p className="font-black">{t.hold} · {t.missed}: {report.missedWorkerCount}</p><p className="mt-2 text-white/60">{t.missedInfo}</p></div></div>}
   <section className="mt-5 grid gap-3 md:grid-cols-3">
    <article className="min-w-0 rounded-xl border border-white/10 bg-[#0e1219] p-6"><span className="font-mono text-[10px] text-[#ff8b77]">01 / {t.baseline}</span><p className="mt-3 text-sm font-black tracking-[-.03em] text-white">MEAN |ln(Pₜ / Pₜ₋₁)| × 10,000</p><p className="mt-3 text-[11px] leading-7 text-white/45">{t.baselineInfo}</p></article>
    <article className="min-w-0 rounded-xl border border-[#ff806c]/25 bg-[#ff806c]/[.045] p-6"><span className="font-mono text-[10px] text-[#ff8b77]">02 / {t.candidate}</span><p className="mt-3 text-sm font-black tracking-[-.03em] text-white">MEAN |ln(Pₜ / Pₜ₋₁)| × 10,000</p><p className="mt-3 text-[11px] leading-7 text-white/45">{t.candidateInfo}</p></article>
    <article className="min-w-0 rounded-xl border border-white/10 bg-[#0e1219] p-6"><span className="font-mono text-[10px] text-[#ff8b77]">03 / {t.time}</span><p className="mt-3 text-sm font-black tracking-[-.03em] text-white">FORECAST(t) → OUTCOME(t+1)</p><p className="mt-3 text-[11px] leading-7 text-white/45">{t.timeText}</p></article>
   </section>
   {report&&<section className="mt-5 grid min-w-0 gap-5 lg:grid-cols-3">
    <article className="rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-7"><p className="text-[10px] font-bold leading-5 text-white/45">{t.mseB}</p><p className="mt-3 font-mono text-2xl font-bold">{fmt(report.meanBaselineSquaredErrorBps2)}</p><p className="mt-1 text-[10px] text-white/35">{t.metric}</p></article>
    <article className="rounded-2xl border border-white/10 bg-[#0b1017] p-5 sm:p-7"><p className="text-[10px] font-bold leading-5 text-white/45">{t.mseC}</p><p className="mt-3 font-mono text-2xl font-bold">{fmt(report.meanChallengerSquaredErrorBps2)}</p><p className="mt-1 text-[10px] text-white/35">{t.metric}</p></article>
    <article className="rounded-2xl border border-[#ff7863]/25 bg-[#ff7863]/[.035] p-5 sm:p-7"><p className="text-[10px] font-bold leading-5 text-[#ff9b88]">{t.delta}</p><p className="mt-3 font-mono text-2xl font-bold">{fmt(report.observedDeltaBps2)}</p><p className="mt-2 text-[10px] leading-6 text-white/40">{t.deltaDesc}</p></article>
   </section>}
   <section className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
    <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1017]"><div className="p-5 sm:p-7"><p className="text-[10px] font-black tracking-[.12em] text-[#ff947f]">{t.graph}</p><p className="mt-3 text-xs leading-7 text-white/40">{t.graphSub}</p></div><div className="h-[280px] px-2 pb-5 sm:h-[370px]">
      {scored.length>0?<ResponsiveContainer width="100%" height="100%"><LineChart data={scored} margin={{top:8,right:15,bottom:4,left:4}}><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.075} strokeDasharray="4 7"/><XAxis dataKey="index" tick={{fill:"#8793a2",fontSize:10}} axisLine={false} tickLine={false}/><YAxis width={55} tick={{fill:"#8793a2",fontSize:10}} axisLine={false} tickLine={false} tickFormatter={v=>Number(v).toFixed(1)}/><Tooltip {...tick} formatter={v=>[fmt(Number(v))+" bps"]}/><Line type="monotone" dataKey="actual" name="ACTUAL" stroke="#ffffff" strokeWidth={2.6} dot={false} isAnimationActive={false}/><Line type="monotone" dataKey="baseline" name="BASELINE 32" stroke="#8bafc8" strokeWidth={2} dot={false} isAnimationActive={false}/><Line type="monotone" dataKey="candidate" name="H017 8" stroke="#ff7564" strokeWidth={2} dot={false} isAnimationActive={false}/></LineChart></ResponsiveContainer>:
      <div className="flex h-full items-center justify-center px-8 text-center text-sm leading-7 text-white/35">{t.notYet}</div>}
    </div></article>
    <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1017]"><div className="p-5 sm:p-7"><p className="text-[10px] font-black tracking-[.12em] text-[#ff947f]">{t.scores}</p><p className="mt-3 text-xs leading-7 text-white/40">{t.scoresSub}</p></div><div className="h-[280px] px-2 pb-5 sm:h-[370px]">
      {scored.length>0?<ResponsiveContainer width="100%" height="100%"><BarChart data={scored} margin={{top:8,right:15,bottom:4,left:4}}><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.075} strokeDasharray="4 7"/><XAxis dataKey="index" tick={{fill:"#8793a2",fontSize:10}} axisLine={false} tickLine={false}/><YAxis width={63} tick={{fill:"#8793a2",fontSize:10}} axisLine={false} tickLine={false} tickFormatter={v=>fmt(Number(v),0)}/><Tooltip {...tick} formatter={v=>[fmt(Number(v))+" bps²"]}/><ReferenceLine y={0} stroke="#fff" strokeOpacity={.3}/><Bar dataKey="delta" isAnimationActive={false} radius={[3,3,0,0]}>{scored.map((row,i)=><Cell key={i} fill={row.delta!==null&&row.delta>=0?"#ff7462":"#7d9bb2"}/>)}</Bar></BarChart></ResponsiveContainer>:
      <div className="flex h-full items-center justify-center px-8 text-center text-sm leading-7 text-white/35">{t.notYet}</div>}
    </div></article>
   </section>
   <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,.85fr)]">
    <article className="rounded-2xl border border-white/10 bg-[#10131a] p-5 sm:p-7"><p className="flex items-center gap-2 text-[10px] font-black tracking-[.12em] text-[#ff927e]"><Clock3 className="size-4"/>{t.last}</p><p className="mt-4 font-mono text-xs text-white/65">{m?new Date(m.forecastTs).toISOString():"—"}</p><div className="mt-4 grid grid-cols-2 gap-4 font-mono"><div><p className="text-[10px] text-white/45">BASELINE</p><p className="mt-2 text-xl font-bold">{m?fmt(m.baselineBps)+" bps":"—"}</p></div><div><p className="text-[10px] text-white/45">H017</p><p className="mt-2 text-xl font-bold text-[#ff9c8b]">{m?fmt(m.challengerBps)+" bps":"—"}</p></div></div><p className="mt-4 text-xs leading-7 text-white/45">{t.next}</p></article>
    <article className="rounded-2xl border border-[#ff7764]/20 bg-[#ff7764]/[.035] p-5 sm:p-7"><p className="flex items-center gap-2 text-[10px] font-black tracking-[.12em] text-[#ff927e]"><ShieldAlert className="size-4"/>{t.limits}</p><p className="mt-4 text-xs leading-7 text-white/55">{t.limitText}</p><p className="mt-4 font-mono text-[10px] font-black tracking-[.12em] text-[#ff9b8a]">{t.not}</p></article>
   </div>
  </div>
 </main>;
}
