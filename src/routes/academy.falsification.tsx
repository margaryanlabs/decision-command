import {createFileRoute,Link} from "@tanstack/react-router";
import {useState} from "react";
import {Activity,ArrowLeft,ArrowRight,BarChart3,Database,Download,FlaskConical,LockKeyhole,ShieldAlert,UploadCloud} from "lucide-react";
import {BarChart,Bar,Cell,CartesianGrid,ResponsiveContainer,ReferenceLine,Tooltip,XAxis,YAxis,LineChart,Line,Legend} from "recharts";
import {PublicNav} from "@/components/public/public-nav";
import {ACADEMY_LANGUAGES,useAcademyLanguage,type AcademyLanguage} from "@/lib/academy-language";
import {readCloseCsv,syntheticDemo,type CsvSeries} from "@/domain/education/research-lab";
import {EDUCATION_VENUE_COINS,type AcademyVenueCoin} from "@/domain/education/market-history-normalization";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {fetchBinanceAcademyHistory} from "@/data/market/academy-binance-history";
import {runFalsification023,type FalsificationReport,type FalsificationId} from "@/domain/education/falsification-023";

export const Route=createFileRoute("/academy/falsification")({
 head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({meta:[
  {title:"VETO Financial Frontier — Adversarial Falsification Lab 022"},
  {name:"description",content:"Freeze a time-series model, deliberately perturb only OOS prices and measure fragility versus baseline. Counterfactual educational sensitivity, never validated alpha."},
 ]}),component:FalsificationLab,
});

const TEXT={
ru:{
 back:"VETO ACADEMY",tag:"MARGARYAN LABS / FINANCIAL FRONTIER / ADVERSARIAL RESEARCH 023",
 title:"ПОДВЕРГНИ СВОЮ ГИПОТЕЗУ АТАКЕ.",subtitle:"Не ищи подтверждений. Попробуй разрушить результат.",
 intro:"Пять заранее заданных искусственных стресс-сценариев изменяют только отложенный период исследования. Выбранный на обучении алгоритм и исходные тренировочные данные остаются неизменными. Мы измеряем чувствительность ошибки прогноза абсолютного следующего движения к изменениям цен.",
 warning:"ЭТО НЕ НЕЗАВИСИМЫЕ РЫНОЧНЫЕ ДАННЫЕ. Стресс-истории являются искусственными модификациями уже увиденного OOS. Они не доказывают статистическую значимость, прибыльность или пригодность модели для торговли. Любые результаты здесь — только исследовательская диагностика.",
 source:"01 / ИСТОРИЯ ДЛЯ СТРЕССА",preset:"Начать с честно обозначенного синтетического примера",
 csv:"Загрузить собственный CSV (UTC timestamp,close)",coin:"Инструмент",venue:"Публичный источник",
 binance:"Binance USDⓈ-M · 180 дней",hyper:"Hyperliquid · 500 часов",
 load:"Загрузить реальные публичные свечи",loading:"Загружаем...",selected:"Выбрано",example:"Синтетический источник, не биржевой поток",
 runTitle:"02 / ФИКСАЦИЯ И ПЯТЬ КОНТРАФАКТОВ",run:"Выполнить 5 атак на замороженную модель",
 choose:"Сначала выберите историю",error:"Эксперимент отклонён",method:"60% TRAIN → фиксация лучшей модели → 40% OOS → только OOS получает искусственные стресс-изменения.",
 findings:"03 / УСТОЙЧИВОСТЬ НА ГРАФИКАХ",winner:"ЗАМОРОЖЕННАЯ МОДЕЛЬ",
 fails:"НЕ ПОБЕДИЛИ BASELINE",unstable:"НЕСТАБИЛЬНЫЕ СЦЕНАРИИ",
 ineffective:"НЕДЕЙСТВЕННЫЕ СТРЕССЫ",original:"Δ MAE исходного OOS",
 barTitle:"Разница ошибок baseline − frozen (положительное значение = меньшая ошибка фиксированной модели)",
 lineTitle:"Улучшение MAE: первая и вторая половины изменённого OOS",
 table:"04 / ПРОЗРАЧНЫЙ ЖУРНАЛ КОНТРФАКТОВ",
 changed:"Изменено цен",base:"Baseline MAE",model:"Frozen MAE",delta:"Δ MAE",
 result:"Состояние",win:"Меньше ошибка",loss:"Не улучшилась",unchanged:"Не изменилось",
 download:"Экспорт воспроизводимого отчёта (.json)",next:"Следующий этап — проверка внешнего источника",
 verdict:"СТАТУС: DESCRIPTIVE_PERTURBATION_SENSITIVITY_ONLY. НИКАКИХ BUY/SELL/TRADE.",
 names:["Без изменений","Волатильность ×1,8","Волатильность ×0,45","Один скачок +8%","Каждая 47-я цена устарела","Небольшой шум цен"],
},
en:{
 back:"VETO ACADEMY",tag:"MARGARYAN LABS / FINANCIAL FRONTIER / ADVERSARIAL RESEARCH 023",
 title:"ATTACK YOUR OWN HYPOTHESIS.",subtitle:"Stop searching for confirmation. Try to break the result.",
 intro:"Five predefined artificial stresses change only the held-out evaluation period. The train-selected model and original training observations never change. We measure how next-step absolute-move forecast error responds to price perturbations.",
 warning:"NOT INDEPENDENT MARKET DATA. These histories are synthetic modifications of already seen OOS observations. They do not establish statistical significance, profitability or a tradable edge. This is sensitivity diagnosis only.",
 source:"01 / SOURCE HISTORY",preset:"Use clearly labelled synthetic example",
 csv:"Load your own CSV (UTC timestamp,close)",coin:"Asset",venue:"Public source",
 binance:"Binance USDⓈ-M · 180 days",hyper:"Hyperliquid · 500 hours",
 load:"Fetch public market candles",loading:"Loading...",selected:"Selected",example:"Synthetic source, not exchange history",
 runTitle:"02 / FREEZE AND FIVE COUNTERFACTUAL STRESSES",run:"Run five attacks against frozen model",
 choose:"Select a source history first",error:"Experiment rejected",method:"60% TRAIN → freeze train-selected winner → 40% OOS → ONLY synthetic OOS prices change.",
 findings:"03 / EVIDENCE UNDER STRESS",winner:"FROZEN MODEL",
 fails:"LOSSES TO BASELINE",unstable:"TEMPORALLY FRAGILE",
 ineffective:"INEFFECTIVE STRESSES",original:"Original OOS MAE difference",
 barTitle:"Baseline − frozen MAE (positive means smaller error for the frozen model)",
 lineTitle:"MAE improvement across early and late modified OOS halves",
 table:"04 / TRANSPARENT COUNTERFACTUAL LOG",
 changed:"Changed closes",base:"Baseline MAE",model:"Frozen MAE",delta:"Δ MAE",
 result:"Status",win:"Lower error",loss:"No improvement",unchanged:"Unchanged",
 download:"Export reproducible research report (.json)",next:"Next — server-source provenance check",
 verdict:"STATUS: DESCRIPTIVE_PERTURBATION_SENSITIVITY_ONLY. NO BUY/SELL/TRADE.",
 names:["Unmodified replay","Volatility ×1.8","Volatility ×0.45","One +8% shock","Every 47th close stale","Small close-price noise"],
},
hy:{
 back:"VETO ACADEMY",tag:"MARGARYAN LABS / FINANCIAL FRONTIER / ՀԵՏԱԶՈՏՈՒԹՅՈՒՆ 022",
 title:"ՓՈՐՁԻՐ ՀԵՐՔԵԼ ՍԵՓԱԿԱՆ ՎԱՐԿԱԾԴ։",subtitle:"Մի փնտրիր հաստատումներ։ Փորձիր կոտրել արդյունքը։",
 intro:"Հինգ նախապես սահմանված արհեստական սթրեսներ փոխում են միայն ուսուցումից հետո թողնված փորձարկման գները։ Ուսուցմամբ ընտրված մոդելը չի փոխվում։ Ստուգվում է հաջորդ բացարձակ շարժման կանխատեսման սխալի զգայունությունը։",
 warning:"ՍԱ ԱՆԿԱԽ ՇՈՒԿԱՅԱԿԱՆ ՏՎՅԱԼ ՉԷ։ Սթրեսները նախկինում դիտված OOS-ի արհեստական փոփոխություններ են։ Չեն ապացուցում վիճակագրական նշանակալիություն, շահույթ կամ առևտրային առավելություն։",
 source:"01 / ԳՆԵՐԻ ԱՂԲՅՈՒՐ",preset:"Սկսել բացահայտ սինթետիկ օրինակով",
 csv:"Ներբեռնել CSV (UTC timestamp,close)",coin:"Ակտիվ",venue:"Հանրային աղբյուր",
 binance:"Binance USDⓈ-M · 180 օր",hyper:"Hyperliquid · 500 ժամ",
 load:"Բեռնել շուկայական տվյալները",loading:"Բեռնվում է...",selected:"Ընտրված է",example:"Սինթետիկ աղբյուր, ոչ բորսայական",
 runTitle:"02 / ՍԱՌԵՑՆԵԼ ԵՎ ՀԻՆԳ ՍԹՐԵՍ",run:"Կատարել հինգ հարձակում",
 choose:"Նախ ընտրիր աղբյուրը",error:"Փորձը մերժված է",method:"60% TRAIN → մոդելի սառեցում → 40% OOS → արհեստական փոփոխություններ միայն OOS-ում։",
 findings:"03 / ԱՐԴՅՈՒՆՔՆԵՐ",winner:"ՍԱՌԵՑՎԱԾ ՄՈԴԵԼ",
 fails:"ԿՈՐՈՒՍՏ ՀԻՄՆԱԿԱՆ ՄՈԴԵԼԻՑ",unstable:"ԱՆԿԱՅՈՒՆ ՍՑԵՆԱՐՆԵՐ",ineffective:"ԱՆԱՐԴՅՈՒՆԱՎԵՏ ՍԹՐԵՍՆԵՐ",original:"Սկզբնական Δ MAE",
 barTitle:"Baseline − frozen MAE. Դրականը նշանակում է ավելի քիչ սխալ։",
 lineTitle:"MAE փոփոխությունը OOS-ի առաջին և երկրորդ մասերում",
 table:"04 / ՍՑԵՆԱՐՆԵՐԻ ՄԱՏՅԱՆ",
 changed:"Փոխված գներ",base:"Հիմնական MAE",model:"Մոդելի MAE",delta:"Δ MAE",
 result:"Արդյունք",win:"Ավելի քիչ սխալ",loss:"Բարելավում չկա",unchanged:"Չի փոխվել",
 download:"Պահպանել հաշվետվությունը (.json)",next:"Հաջորդը՝ տվյալների աղբյուրի ստուգում",
 verdict:"ԿԱՐԳԱՎԻՃԱԿ՝ ՄԻԱՅՆ ՍԻՆԹԵՏԻԿ ԶԳԱՅՈՒՆՈՒԹՅՈՒՆ։ ԱՌԵՎՏՈՒՐ ՉԿԱ։",
 names:["Առանց փոփոխության","Տատանողականություն ×1.8","Տատանողականություն ×0.45","Մեկ +8% ցատկ","Յուրաքանչյուր 47-րդ գինը հնացած է","Փոքր գնային աղմուկ"],
},
} as const satisfies Record<AcademyLanguage,Record<string,string|readonly string[]>>;

function downloadJson(data:unknown){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="veto-adversarial-falsification-023-research-only.json";
 document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function metric(n:number){return Number.isFinite(n)?n.toFixed(6):"—";}
function FalsificationLab(){
 const {language,changeLanguage}=useAcademyLanguage(),t=TEXT[language];
 const [source,setSource]=useState<CsvSeries|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [coin,setCoin]=useState<AcademyVenueCoin>("BTC");
 const [venue,setVenue]=useState<"hyper"|"binance">("hyper");
 const [report,setReport]=useState<FalsificationReport|null>(null);
 const [running,setRunning]=useState(false);
 function select(data:CsvSeries){setSource(data);setError("");setReport(null);}
 async function openCsv(file:File|undefined){
  if(!file)return;
  try{if(file.size>2_000_000)throw new Error("CSV exceeds 2MB");select(readCloseCsv(await file.text()));}
  catch(e){setError(e instanceof Error?e.message:"CSV rejected");}
 }
 async function loadVenue(){
  setBusy(true);setError("");setReport(null);
  try{
    const data=venue==="hyper"?await fetchAcademyPublicHistory(coin):await fetchBinanceAcademyHistory(coin);
    select(data);
  }catch(e){setError(e instanceof Error?e.message:"Source unavailable");}
  finally{setBusy(false);}
 }
 function run(){
  if(!source||running)return;
  setRunning(true);setError("");setReport(null);
  // Leave control responsive before expensive deterministic stress bootstrap.
  window.setTimeout(()=>{
    try{setReport(runFalsification023(source));}
    catch(e){setError(e instanceof Error?e.message:"Falsification failed");}
    finally{setRunning(false);}
  },30);
 }
 const entries=report?.scenarios.map((x,i)=>({
   id:x.id,name:t.names[i]??x.id,
   delta:x.improvementMAE,early:x.earlyImprovement,late:x.lateImprovement,
   baseline:x.baselineMAE,frozen:x.modelMAE,changed:x.changedPrices,
   result:x.changedPrices===0&&i>0?t.unchanged:x.outperformsBaseline?t.win:t.loss,
 }))??[];
 const locale=language==="ru"?"ru-RU":language==="hy"?"hy-AM":"en-US";
 const limit=entries.length?Math.max(.0001,...entries.map(x=>Math.abs(x.delta))):1;
 return <main lang={language} className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-hidden bg-[#050608] text-white">
   <PublicNav/>
   <div className="mx-auto max-w-[1360px] min-w-0 px-3 pb-28 pt-7 min-[380px]:px-5 sm:px-8">
    <div className="flex flex-wrap items-center justify-between gap-4">
     <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-white/60 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
     <div className="flex gap-1 rounded-xl border border-white/15 p-1" role="group" aria-label="Language">
      {ACADEMY_LANGUAGES.map(x=><button key={x.code} type="button" aria-pressed={language===x.code}
        onClick={()=>changeLanguage(x.code)} className={`min-h-11 rounded-lg px-3 text-xs font-black ${language===x.code?"bg-[#ff614a] text-black":"text-white/60 hover:bg-white/10"}`}>{x.code.toUpperCase()}</button>)}
     </div>
    </div>
    <header className="mt-10 border-b border-white/10 pb-12">
      <p className="text-[10px] font-black tracking-[.16em] text-[#ff9481]">{t.tag}</p>
      <h1 className="mt-6 max-w-5xl break-words text-[clamp(2.3rem,6.2vw,5.7rem)] font-black leading-[1.02] tracking-[-.067em]">{t.title}</h1>
      <p className="mt-5 max-w-4xl text-lg font-semibold leading-8 text-[#ff957f] sm:text-2xl">{t.subtitle}</p>
      <p className="mt-5 max-w-4xl text-sm leading-8 text-white/65">{t.intro}</p>
      <div className="mt-7 max-w-4xl border-l-2 border-[#ff614a] bg-[#ff614a]/[.05] p-5 text-xs leading-7 text-white/55">
       <ShieldAlert className="mr-2 inline-block size-5 align-middle text-[#ff614a]"/>{t.warning}
      </div>
    </header>
    <section className="mt-8 rounded-2xl border border-white/10 bg-[#0d0e11] p-5 sm:p-8">
      <h2 className="text-xs font-black tracking-[.14em] text-[#ff9985]">{t.source}</h2>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
       <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.02] p-4">
        <button type="button" onClick={()=>select(syntheticDemo())}
         className="inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-[#ff614a]/[.12] px-4 text-center text-xs font-black hover:bg-[#ff614a]/20"><FlaskConical className="size-5 text-[#ff9884]"/>{t.preset}</button>
        <label className="mt-4 flex min-h-14 cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-white/20 px-4 text-center text-xs font-bold hover:bg-white/5"><UploadCloud className="size-5 text-[#ff9985]"/>{t.csv}
         <input className="sr-only" type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void openCsv(f);}}/>
        </label>
        <p className="mt-3 text-[11px] text-white/35">{t.example}</p>
       </div>
       <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.02] p-4">
         <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-white/60">{t.coin}
           <select value={coin} onChange={e=>setCoin(e.target.value as AcademyVenueCoin)}
            className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#090a0d] px-3 text-white">
            {EDUCATION_VENUE_COINS.map(x=><option key={x} value={x}>{x}</option>)}
           </select>
          </label>
          <label className="block text-xs font-bold text-white/60">{t.venue}
           <select value={venue} onChange={e=>setVenue(e.target.value as "hyper"|"binance")}
            className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-[#090a0d] px-3 text-white">
            <option value="hyper">{t.hyper}</option><option value="binance">{t.binance}</option>
           </select>
          </label>
         </div>
         <button disabled={busy} onClick={()=>void loadVenue()} type="button"
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-[#ff614a]/40 px-3 text-xs font-black hover:bg-[#ff614a]/10 disabled:opacity-35">
          <Database className="size-4 text-[#ff9985]"/>{busy?t.loading:t.load}
         </button>
       </div>
      </div>
      {source&&<p role="status" className="mt-5 break-words rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-7 text-white/65">
        <span className="font-black text-[#ff9a87]">{t.selected}: </span>{source.label} · {source.rows.length.toLocaleString(locale)}
        · {new Date(source.rows[0]!.time).toISOString().slice(0,10)} → {new Date(source.rows.at(-1)!.time).toISOString().slice(0,10)}
      </p>}
    </section>
    <section className="mt-5 rounded-2xl border border-[#ff614a]/25 bg-[#0d0e11] p-5 sm:p-8">
      <h2 className="text-xs font-black tracking-[.14em] text-[#ff9985]">{t.runTitle}</h2>
      <p className="mt-4 text-xs leading-7 text-white/55">{t.method}</p>
      <button type="button" disabled={!source||busy||running} onClick={run}
       className="mt-5 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-[#ff614a] px-4 text-center text-xs font-black text-[#1b0504] hover:bg-[#ff806e] disabled:cursor-not-allowed disabled:opacity-35">
        <LockKeyhole className="size-5"/>{running?t.loading:t.run}
      </button>
      {!source&&<p className="mt-3 text-xs text-white/45">{t.choose}</p>}
      {error&&<p role="alert" className="mt-5 rounded-xl border border-[#ff614a]/40 bg-[#ff614a]/10 p-4 text-xs leading-7 text-[#ffa69a]">{t.error}: {error}</p>}
    </section>
    {report&&<>
      <section className="mt-6 rounded-2xl border border-white/10 bg-[#0d0e11] p-5 sm:p-8" aria-live="polite">
       <h2 className="text-xs font-black tracking-[.14em] text-[#ff9985]">{t.findings}</h2>
       <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([[t.winner,report.frozenModel],[t.fails,String(report.lossesToBaseline)+"/5"],
          [t.unstable,String(report.unstableScenarios)+"/5"],[t.ineffective,String(report.ineffectiveStressScenarios)+"/5"]] as const)
          .map(([name,value])=><div key={name} className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4">
           <p className="min-h-8 text-[11px] leading-5 text-white/50">{name}</p>
           <p className="mt-4 break-words font-mono text-xl font-bold text-[#ffa591]">{value}</p>
          </div>)}
       </div>
       <p className="mt-5 font-mono text-xs text-white/55">{t.original}: {metric(report.originalImprovementMAE)}</p>
       <div className="mt-7 min-w-0 rounded-xl border border-white/10 bg-[#090b0e] p-3 sm:p-5">
        <h3 className="text-xs font-bold leading-6 text-white/70"><BarChart3 className="mr-2 inline-block size-4 text-[#ff9684]"/>{t.barTitle}</h3>
        <div className="mt-5 h-[360px] min-w-0">
         <ResponsiveContainer width="100%" height="100%">
          <BarChart data={entries} layout="vertical" margin={{top:5,right:12,bottom:15,left:2}}>
           <CartesianGrid stroke="#262a30" strokeDasharray="3 7" horizontal={false}/>
           <XAxis type="number" domain={[-limit*1.15,limit*1.15]} tick={{fill:"#9298a3",fontSize:10}}/>
           <YAxis dataKey="name" type="category" width={language==="hy"?105:95}
            tick={{fill:"#b8bdc4",fontSize:10}} tickFormatter={x=>String(x).slice(0,15)}/>
           <ReferenceLine x={0} stroke="#eee6e1" strokeOpacity={.6}/>
           <Tooltip cursor={{fill:"#fff",fillOpacity:.035}} formatter={(v)=>metric(Number(v))}
            contentStyle={{background:"#14161a",border:"1px solid #474146",fontSize:12,color:"#fff"}}/>
           <Bar dataKey="delta" radius={[0,3,3,0]} maxBarSize={24}>
            {entries.map((x,i)=><Cell key={x.id} fill={i===0?"#dcd9d5":x.delta>0?"#ff997f":"#b63d38"}/>)}
           </Bar>
          </BarChart>
         </ResponsiveContainer>
        </div>
       </div>
       <div className="mt-5 min-w-0 rounded-xl border border-white/10 bg-[#090b0e] p-3 sm:p-5">
        <h3 className="text-xs font-bold leading-6 text-white/70"><Activity className="mr-2 inline-block size-4 text-[#ff9684]"/>{t.lineTitle}</h3>
        <div className="mt-5 h-[295px] min-w-0">
         <ResponsiveContainer width="100%" height="100%">
          <LineChart data={entries} margin={{top:10,right:15,bottom:0,left:-20}}>
           <CartesianGrid stroke="#262a30" strokeDasharray="3 7" vertical={false}/>
           <XAxis dataKey="name" tick={{fill:"#afb4bb",fontSize:10}} tickFormatter={(n)=>String(n).slice(0,9)}/>
           <YAxis tick={{fill:"#afb4bb",fontSize:10}} tickFormatter={n=>Number(n).toFixed(2)}/>
           <Tooltip formatter={(v)=>metric(Number(v))} contentStyle={{background:"#15171b",border:"1px solid #555",color:"#fff",fontSize:12}}/>
           <ReferenceLine y={0} stroke="#e9e3df" strokeOpacity={.4}/>
           <Legend wrapperStyle={{fontSize:11}}/>
           <Line type="monotone" dataKey="early" stroke="#f0edea" name="Early OOS" strokeWidth={2} dot={{r:3}}/>
           <Line type="monotone" dataKey="late" stroke="#ff725d" name="Late OOS" strokeWidth={2} dot={{r:3}}/>
          </LineChart>
         </ResponsiveContainer>
        </div>
       </div>
      </section>
      <section className="mt-5 rounded-2xl border border-white/10 bg-[#0d0e11] p-5 sm:p-8">
       <h2 className="text-xs font-black tracking-[.14em] text-[#ff9985]">{t.table}</h2>
       <div className="mt-5 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[750px] border-collapse text-left text-xs">
         <thead className="bg-white/[.045] text-[10px] uppercase tracking-[.07em] text-white/50"><tr>
          <th className="p-4">Scenario</th><th className="p-3">{t.changed}</th><th className="p-3">{t.base}</th>
          <th className="p-3">{t.model}</th><th className="p-3">{t.delta}</th><th className="p-3">{t.result}</th>
         </tr></thead>
         <tbody>{entries.map(x=><tr key={x.id} className="border-t border-white/[.07]">
          <td className="p-4 font-semibold text-white/85">{x.name}</td><td className="p-3 font-mono">{x.changed}</td>
          <td className="p-3 font-mono">{metric(x.baseline)}</td><td className="p-3 font-mono">{metric(x.frozen)}</td>
          <td className="p-3 font-mono text-[#ffab99]">{metric(x.delta)}</td><td className="p-3 text-white/65">{x.result}</td>
         </tr>)}</tbody>
        </table>
       </div>
       <p className="mt-5 flex items-start gap-2 border-l-2 border-[#ff614a] pl-4 text-xs leading-7 text-white/55">
        <ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff9985]"/>{t.verdict}
       </p>
       <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" onClick={()=>downloadJson({
          notice:"SYNTHETIC OOS COUNTERFACTUALS ONLY. Original source, if public-venue, was NOT the source of modified prices. No validated alpha or trade rights.",
          createdAtBrowser:new Date().toISOString(),
          report,
        })} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff614a]/40 bg-[#ff614a]/10 px-4 text-xs font-bold hover:bg-[#ff614a]/20">
          <Download className="size-4 text-[#ff9985]"/>{t.download}
        </button>
        <Link to="/academy/evidence" className="inline-flex min-h-12 items-center gap-2 text-xs font-bold text-white/60 hover:text-white">{t.next}<ArrowRight className="size-4"/></Link>
       </div>
      </section>
    </>}
   </div>
 </main>;
}
