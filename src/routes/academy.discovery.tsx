import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,BookOpen,Database,Download,FlaskConical,ShieldAlert,UploadCloud,GitBranch,LockKeyhole} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import {ACADEMY_LANGUAGES,useAcademyLanguage,type AcademyLanguage} from "@/lib/academy-language";
import {readCloseCsv,syntheticDemo,type CsvSeries} from "@/domain/education/research-lab";
import {EDUCATION_VENUE_COINS,type AcademyVenueCoin} from "@/domain/education/market-history-normalization";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {fetchBinanceAcademyHistory} from "@/data/market/academy-binance-history";
import {runDiscoveryBench,DISCOVERY_PROTOCOL,type DiscoveryResult} from "@/domain/education/discovery-bench";
import {createDiscoveryCapsule,replayDiscoveryCapsule} from "@/domain/education/discovery-capsule";
import {HypothesisRegistryPanel,type DiscoveryRunReport} from "@/components/academy/hypothesis-registry-panel";
import {ReplicationPanel} from "@/components/academy/replication-panel";

export const Route=createFileRoute("/academy/discovery")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({meta:[
    {title:"VETO Academy — Discovery Bench 011 | Financial Frontier"},
    {name:"description",content:"A read-only, precommitted candidate comparison of next-period absolute returns, with train-only model selection, chronological holdout and explicit negative findings."},
  ]}),
  component:DiscoveryWorkbench,
});

const I18N={
 ru:{
  back:"В Академию",kicker:"MARGARYAN LABS / VETO ACADEMY / DISCOVERY 011 · BETA",
  title:"НАУЧИТЬСЯ ОПРОВЕРГАТЬ СОБСТВЕННЫЙ АЛГОРИТМ.",
  intro:"Новый исследовательский стенд. Три заранее зафиксированные модели соревнуются на учебной части истории. Победитель выбирается ДО проверки на более поздних наблюдениях. Сравниваем его с простой базовой моделью — и публикуем отрицательные результаты.",
  scope:"Это НЕ автономная машина открытий, не научно доказанный сигнал и не торговый бот. Исследуем абсолютное следующее движение, а не его направление или доходность.",
  heading:"01 / ПОДГОТОВИТЬ ИСТОЧНИК",synthetic:"Синтетические данные",uploaded:"Локальный файл пользователя",venueSource:"Публичные данные биржи",
  csv:"Открыть CSV · timestamp,close",csvHint:"UTC-метки и равные интервалы; 200–5000 строк; максимум 2 МБ. Файл не отправляется на сервер.",
  reset:"Вернуть синтетический пример",provider:"ВЫБОР БИРЖИ / PERPETUAL 1H",load:"Загрузить публичные свечи",loading:"Получение истории...",
  venueCaveat:"Только публичные сделки-свечи. Binance — до 180 дней, Hyperliquid — около 500 часов. Это не исполнимые цены, не mark price и не подтверждение подлинности биржевой подписью. Возможны региональные и API-ограничения.",
  method:"02 / ЗАРАНЕЕ ФИКСИРОВАННЫЙ ПРОТОКОЛ",methodDesc:"Контрольная модель: SMA последних 10 абсолютных доходностей. Конкуренты: EWMA с α=0,35; EWMA с α=0,08; SMA30. Критерий на обучении — минимальная средняя абсолютная ошибка. Никакого подбора по OOS.",
  train:"ПЕРВЫЕ 60% / ВЫБОР",test:"ПОСЛЕДНИЕ 40% / ПРОВЕРКА",run:"Запустить слепой относительно OOS расчёт",rerun:"Перезапустить — результаты ранее просмотрены",
  rerunWarn:"OOS был просмотрен в этой сессии. Повторный анализ нельзя объявлять независимым подтверждением.",
  output:"03 / ПРОТОКОЛ РЕЗУЛЬТАТА",empty:"Начни исследование, чтобы получить расчёт и честный итог.",error:"Исследование отклонено",
  trainCandidate:"КАНДИДАТЫ / ТОЛЬКО TRAIN",chosen:"Выбранная модель",baseline:"Базовая модель",baselineErr:"Ошибка baseline на OOS, MAE",candidateErr:"Ошибка выбранной модели, MAE",
  delta:"Снижение ошибки (baseline − модель)",relative:"Изменение относительно baseline",early:"Первый отрезок OOS",late:"Второй отрезок OOS",
  bootstrap:"Разведочный 90% блочный диапазон для разницы MAE",rows:"OOS-наблюдений",
  interpretation:"Положительная разница означает только меньшую ошибку при описании следующей величины движения в этой выборке. Не гарантирует прибыли, предсказания направления, стабильности, корректного доверительного интервала или научного открытия. Параметры и данные после просмотра holdout нельзя использовать как новый независимый тест.",
  fail:"НЕ ПРЕВЗОШЛА BASELINE",fragile:"НЕУСТОЙЧИВО / РАЗВЕДОЧНО",promising:"УЛУЧШЕНИЕ НАБЛЮДАЛОСЬ · НЕ ПОДТВЕРЖДЕНО",
  visual:"04 / РАЗНИЦА В ОШИБКАХ ПО ВРЕМЕНИ",visualHint:"Последние 80 наблюдений. Выше оси — кандидат ошибался меньше простой модели; ниже — больше. График показывает оценку, а не торговые сделки.",
  packet:"05 / ДОКАЗАТЕЛЬСТВА И ПЕРЕДАЧА",packetDesc:"Экспортируй весь исходный ряд и пересчитываемый научный протокол в локальный JSON. Контрольная сумма выявляет изменение файла, но не удостоверяет биржу. Импорт всегда понижает источник до UNVERIFIED; автоматического переноса в Financial Frontier или торговлю нет.",
  export:"Экспортировать научный пакет (.json)",import:"Проверить сохранённый пакет",importOK:"ПАКЕТ ПРОВЕРЕН · ИСТОЧНИК НЕ ПОДТВЕРЖДЁН · ТОРГОВЛЯ ЗАПРЕЩЕНА",
  journal:"Открыть научный журнал Financial Frontier",quant:"Предыдущий эксперимент — Quantitative 010",
  disclaimer:"СТАТУС: NOT STATISTICALLY VALIDATED. Никакого автопринятия решений, ключей биржи, ордеров или рекомендаций по позициям. Проверка на реальном рынке, независимый holdout, учет множественных попыток и экспертиза не выполнены.",
 },
 en:{
  back:"Back to Academy",kicker:"MARGARYAN LABS / VETO ACADEMY / DISCOVERY 011 · BETA",
  title:"LEARN TO DISPROVE YOUR OWN ALGORITHM.",
  intro:"A research test bench. Three predeclared candidates compete on training history. The winner is chosen BEFORE evaluation on later observations. Compare it with a simple baseline — and publish failures too.",
  scope:"NOT an autonomous discovery machine, scientifically validated signal or trading bot. We model next-period absolute movement, not direction or profitability.",
  heading:"01 / SELECT DATA",synthetic:"Synthetic learning series",uploaded:"Local user file",venueSource:"Public exchange data",
  csv:"Open CSV · timestamp,close",csvHint:"UTC and uniform cadence; 200–5000 observations; at most 2 MB. File stays on your device.",
  reset:"Restore synthetic dataset",provider:"VENUE / 1H PERPETUAL",load:"Load public candles",loading:"Fetching history...",
  venueCaveat:"Public trade candles only. Binance up to 180 days; Hyperliquid about 500 hours. Not executable prices, mark prices or independently authenticated venue data. Geo, CORS and API limits may prevent loading.",
  method:"02 / PREDECLARED TEST PROTOCOL",methodDesc:"Baseline: SMA of last 10 absolute returns. Challengers: EWMA α=0.35; EWMA α=0.08; SMA30. Selection on training minimises mean absolute error. No OOS-based tuning.",
  train:"FIRST 60% / SELECT",test:"LAST 40% / TEST",run:"Run precommitted OOS comparison",rerun:"Rerun — holdout was already observed",
  rerunWarn:"OOS has been examined in this page session. Further attempts cannot claim to be independent confirmation.",
  output:"03 / EVIDENCE RESULT",empty:"Run the comparison to see results and a truthful outcome.",error:"Study rejected",
  trainCandidate:"CANDIDATES / TRAIN ONLY",chosen:"Selected model",baseline:"Baseline",baselineErr:"OOS baseline error (MAE)",candidateErr:"OOS selected-model error (MAE)",
  delta:"Error improvement (baseline − model)",relative:"Improvement vs baseline",early:"First half of OOS",late:"Second half of OOS",
  bootstrap:"Exploratory 90% block-resampled range of MAE difference",rows:"OOS observations",
  interpretation:"A positive difference only means lower error predicting the next absolute movement on these observations. It does not show profits, direction, robustness, valid inferential confidence bounds, or a scientific discovery. Reusing examined holdouts is not independent validation.",
  fail:"FAILED TO BEAT BASELINE",fragile:"FRAGILE / EXPLORATORY",promising:"IMPROVEMENT OBSERVED · NOT VALIDATED",
  visual:"04 / PAIRED ERROR DIFFERENCES",visualHint:"Last 80 evaluation observations. Above zero means selected model made a smaller error; below means it made a larger one. Not trades or a strategy equity curve.",
  packet:"05 / EVIDENCE HANDOFF",packetDesc:"Export every source observation and a reproducible scientific summary as a local JSON. SHA-256 detects modification but cannot attest an exchange source. Replay always downgrades data to UNVERIFIED; no automatic Frontier submission or bot authority.",
  export:"Export scientific packet (.json)",import:"Inspect saved packet",importOK:"PACKET VERIFIED · SOURCE UNVERIFIED · TRADING DISABLED",
  journal:"Open Financial Frontier research journal",quant:"Previous study — Quantitative 010",
  disclaimer:"STATUS: NOT STATISTICALLY VALIDATED. No auto-decisions, keys, orders, position advice. Independent holdout, multiple-testing correction, tradability and peer review remain open.",
 },
 hy:{
  back:"Վերադառնալ ակադեմիա",kicker:"MARGARYAN LABS / VETO ACADEMY / DISCOVERY 011 · ՓՈՐՁՆԱԿԱՆ",
  title:"ՍՈՎՈՐԻ՛Ր ՀԵՐՔԵԼ ՍԵՓԱԿԱՆ ԱԼԳՈՐԻԹՄԸ։",
  intro:"Ուսումնական հետազոտական միջավայր։ Երեք նախապես սահմանված մոդելներ համեմատվում են ուսուցման պատմության վրա։ Հաղթողը ընտրվում է նախքան ավելի ուշ տվյալների ստուգումը։ Արձանագրում ենք նաև բացասական արդյունքները։",
  scope:"Սա ինքնավար հայտնագործությունների համակարգ, հաստատված առևտրային ազդանշան կամ բոտ չէ։ Չափվում է հաջորդ շարժման մեծությունը, ոչ ուղղությունը կամ շահույթը։",
  heading:"01 / ՏՎՅԱԼՆԵՐԻ ԱՂԲՅՈՒՐ",synthetic:"Ուսումնական սինթետիկ շարք",uploaded:"Տեղական ֆայլ",venueSource:"Բորսայի հանրային տվյալներ",
  csv:"Բացել CSV · timestamp,close",csvHint:"UTC, հավասար միջակայքեր; 200–5000 տող; առավելագույնը 2 ՄԲ։ Ֆայլը մնում է սարքում։",
  reset:"Վերականգնել սինթետիկ օրինակը",provider:"ԲՈՐՍԱ / PERPETUAL 1H",load:"Բեռնել հանրային մոմերը",loading:"Տվյալները բեռնվում են...",
  venueCaveat:"Միայն հանրային գործարքների մոմեր։ Binance՝ մինչև 180 օր, Hyperliquid՝ մոտ 500 ժամ։ Սրանք իրական կատարման կամ mark գներ չեն։ Հնարավոր են API և տարածաշրջանային սահմանափակումներ։",
  method:"02 / ՆԱԽԱՊԵՍ ՍԱՀՄԱՆՎԱԾ ՍՏՈՒԳՈՒՄ",methodDesc:"Համեմատության հիմքը՝ վերջին 10 բացարձակ եկամտաբերության SMA։ Մրցակիցներ՝ EWMA α=0,35; EWMA α=0,08; SMA30։ Ընտրությունը միայն ուսուցման սխալով է, ոչ OOS արդյունքով։",
  train:"ԱՌԱՋԻՆ 60% / ԸՆՏՐՈՒԹՅՈՒՆ",test:"ՎԵՐՋԻՆ 40% / ՍՏՈՒԳՈՒՄ",run:"Սկսել փորձը",rerun:"Կրկնել՝ ստուգման արդյունքները արդեն տեսել ես",
  rerunWarn:"Ստուգման տվյալներն արդեն դիտվել են այս սեսիայում։ Կրկնությունը անկախ հաստատում չէ։",
  output:"03 / ՀԵՏԱԶՈՏԱԿԱՆ ԱՐԴՅՈՒՆՔ",empty:"Սկսիր փորձը՝ արդյունքները տեսնելու համար։",error:"Տվյալները մերժվել են",
  trainCandidate:"ՄՈԴԵԼՆԵՐ / ՄԻԱՅՆ ՈՒՍՈՒՑՈՒՄ",chosen:"Ընտրված մոդել",baseline:"Հիմնական մոդել",baselineErr:"Ստուգման հիմնական MAE",candidateErr:"Ընտրված մոդելի MAE",
  delta:"Սխալի նվազումը",relative:"Փոփոխությունը հիմքից",early:"Ստուգման առաջին կես",late:"Ստուգման երկրորդ կես",
  bootstrap:"Պայմանական 90% բլոկային միջակայք",rows:"Ստուգման դիտարկումներ",
  interpretation:"Դրական տարբերությունը ցույց է տալիս միայն փոքր սխալ տվյալ ընտրանքում։ Այն չի ապացուցում շահույթ, ուղղության կանխատեսում, կայունություն կամ գիտական նոր օրենք։ Կրկնակի դիտարկումն անկախ ստուգում չէ։",
  fail:"ՀԻՄՆԱԿԱՆ ՄՈԴԵԼԻՑ ԼԱՎ ՉԷ",fragile:"ԱՆԿԱՅՈՒՆ / ՀԵՏԱԽՈՒԶԱԿԱՆ",promising:"ԲԱՐԵԼԱՎՈՒՄ ՆԿԱՏՎԵԼ Է · ՉԻ ՀԱՍՏԱՏՎԵԼ",
  visual:"04 / ՍԽԱԼՆԵՐԻ ՏԱՐԲԵՐՈՒԹՅՈՒՆ",visualHint:"Վերջին 80 դիտարկումները։ Զրոյից վեր՝ ավելի փոքր սխալ, ներքև՝ ավելի մեծ։ Սա առևտրային արդյունք չէ։",
  packet:"05 / ՀԵՏԱԶՈՏԱԿԱՆ ՓԱԹԵԹ",packetDesc:"Պահպանի՛ր տվյալներն ու վերարտադրելի հաշվարկը տեղական JSON-ում։ SHA-256-ը չի հաստատում բորսայական աղբյուրը։ Ներմուծումը միշտ նշվում է UNVERIFIED, առանց ավտոմատ փոխանցման կամ առևտրի թույլտվության։",
  export:"Պահպանել հետազոտական փաթեթը (.json)",import:"Ստուգել փաթեթը",importOK:"ՓԱԹԵԹԸ ՍՏՈՒԳՎԱԾ Է · ԱՂԲՅՈՒՐԸ ՉԻ ՀԱՍՏԱՏՎԵԼ · ԱՌԵՎՏՈՒՐՆ ԱՐԳԵԼՎԱԾ Է",
  journal:"Բացել Financial Frontier-ի հետազոտությունները",quant:"Նախորդ ուսումնասիրությունը՝ Quantitative 010",
  disclaimer:"ԿԱՐԳԱՎԻՃԱԿ՝ NOT STATISTICALLY VALIDATED։ Ոչ մի ավտոմատ գործարք, բանալի կամ ներդրումային խորհուրդ։ Անկախ տվյալները, բազմակի փորձերը և գիտական գնահատումը դեռ անհրաժեշտ են։",
 },
} as const;
function format(n:number|null,lang:AcademyLanguage,digits=5){
  if(n===null||!Number.isFinite(n))return "—";
  return n.toLocaleString(lang==="ru"?"ru-RU":lang==="hy"?"hy-AM":"en-US",{maximumFractionDigits:digits});
}
function DiscoveryWorkbench(){
  const {language,changeLanguage}=useAcademyLanguage(),t=I18N[language];
  const [series,setSeries]=useState<CsvSeries>(syntheticDemo);
  const [venue,setVenue]=useState<"hyperliquid"|"binance">("hyperliquid");
  const [coin,setCoin]=useState<AcademyVenueCoin>("BTC");
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<DiscoveryResult|null>(null);
  const [examined,setExamined]=useState(false);
  const [reused,setReused]=useState(false);
  const [replay,setReplay]=useState(false);
  const [runReport,setRunReport]=useState<DiscoveryRunReport|null>(null);
  const reportCounter=useRef(0);
  const [notice,setNotice]=useState("");
  const epoch=useRef(0),request=useRef<AbortController|null>(null);
  useEffect(()=>()=>{epoch.current++;request.current?.abort();},[]);
  function cancel(){
    epoch.current++;
    request.current?.abort();
    request.current=null;
    setLoading(false);
  }
  function reset(){
    cancel();setSeries(syntheticDemo());setResult(null);setError("");setNotice("");setReplay(false);
  }
  async function openCsv(file:File|undefined){
    if(!file)return;
    cancel();const at=++epoch.current;
    setError("");setNotice("");setResult(null);setReplay(false);
    try{
      if(file.size>2_000_000)throw new Error("CSV exceeds 2 MB");
      const parsed=readCloseCsv(await file.text());
      if(epoch.current!==at)return;
      setSeries(parsed);
    }catch(e){if(epoch.current===at)setError(e instanceof Error?e.message:String(e));}
  }
  async function openVenue(){
    cancel();const at=++epoch.current;
    const abort=new AbortController();request.current=abort;
    setLoading(true);setError("");setNotice("");setResult(null);setReplay(false);
    try{
      const data=venue==="binance"?await fetchBinanceAcademyHistory(coin,abort.signal):await fetchAcademyPublicHistory(coin);
      if(epoch.current!==at)return;
      setSeries(data);
    }catch(e){if(epoch.current===at)setError(e instanceof Error?e.message:"Provider unavailable");}
    finally{if(epoch.current===at){request.current=null;setLoading(false);}}
  }
  function run(){
    setError("");setNotice("");setReplay(false);
    try{
      const next=runDiscoveryBench(series);
      setResult(next);setReused(examined);setExamined(true);
      setRunReport({id:++reportCounter.current,series,result:next,examinedBefore:examined});
    }catch(e){setResult(null);setError(e instanceof Error?e.message:"Study failed");}
  }
  async function exportPacket(){
    if(!result)return;
    setError("");setNotice("");
    try{
      const capsule=await createDiscoveryCapsule(series);
      const blob=new Blob([JSON.stringify(capsule,null,2)],{type:"application/json;charset=utf-8"});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;link.download="veto-discovery-011-"+series.kind+".json";
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1200);
      setNotice("QUARANTINED · LOCAL ONLY · NOT AN EXCHANGE SIGNATURE");
    }catch(e){setError(e instanceof Error?e.message:"Export failed");}
  }
  async function inspect(file:File|undefined){
    if(!file)return;
    cancel();const at=++epoch.current;
    setNotice("");setError("");
    try{
      if(file.size>700_000)throw new Error("Capsule > 700 KB");
      const found=await replayDiscoveryCapsule(await file.text());
      if(epoch.current!==at)return;
      setSeries(found.series);setResult(found.result);setExamined(true);setReused(true);setReplay(true);
    }catch(e){if(epoch.current===at)setError(e instanceof Error?e.message:"Capsule rejected");}
  }
  const bars=result?.rows.slice(-80)??[];
  const maximum=Math.max(.0000001,...bars.map(x=>Math.abs(x.improvement)));
  return <main lang={language} className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-clip bg-[#050607] text-[#f6f5f2]">
    <PublicNav/>
    <div className="mx-auto w-full max-w-[1460px] min-w-0 px-3 pb-24 pt-6 min-[380px]:px-5 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/60 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="flex gap-1 rounded-xl border border-white/15 p-1" role="group" aria-label="Academy language">
          {ACADEMY_LANGUAGES.map(x=><button key={x.code} type="button" aria-pressed={language===x.code} onClick={()=>changeLanguage(x.code)}
            className={`min-h-11 rounded-lg px-3 text-xs font-bold ${language===x.code?"bg-[#ff604a] text-black":"text-white/65 hover:bg-white/10"}`}>{x.code.toUpperCase()}</button>)}
        </div>
      </div>
      <header className="mt-10 max-w-5xl border-b border-white/10 pb-11 sm:mt-14">
        <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#ff8a76]">{t.kicker}</p>
        <h1 className="mt-6 break-words text-[clamp(2.1rem,6vw,5.3rem)] font-black leading-[1.04] tracking-[-.065em]">{t.title}</h1>
        <p className="mt-6 text-sm leading-8 text-white/65 sm:text-base">{t.intro}</p>
        <p className="mt-5 border-l-2 border-[#ff604a] pl-4 text-xs leading-7 text-white/50">{t.scope}</p>
        <div className="mt-7 flex flex-wrap gap-2">
          <a href="/academy/quantitative" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-semibold hover:bg-white/5"><BookOpen className="size-4 text-[#ff806d]"/>{t.quant}</a>
          <a href="/frontier" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#ff604a]/40 bg-[#ff604a]/[.07] px-3 text-xs font-semibold hover:bg-[#ff604a]/15"><GitBranch className="size-4 text-[#ff806d]"/>{t.journal}</a>
          <a href="#replication-gate" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#ff604a]/30 px-3 text-xs font-semibold hover:bg-[#ff604a]/10"><LockKeyhole className="size-4 text-[#ff806d]"/>{language==="ru"?"Replication Gate 013":language==="hy"?"Անկախ ստուգում 013":"Replication Gate 013"}</a>
        </div>
      </header>
      <div className="mt-9 grid min-w-0 items-start gap-7 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10">
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
            <h2 className="text-xs font-bold uppercase tracking-[.13em] text-[#ff8a76]">{t.heading}</h2>
            <p className="mt-4 break-words rounded-lg border border-white/10 bg-[#0b0c0f] p-3 font-mono text-xs leading-6 text-white/75">{series.label} · {series.rows.length}</p>
            <label className="mt-4 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#ff604a]/50 px-3 text-center text-xs font-bold hover:bg-[#ff604a]/10">
              <UploadCloud className="size-4 text-[#ff8a76]"/>{t.csv}
              <input className="sr-only" type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void openCsv(f);}}/>
            </label>
            <p className="mt-3 text-[11px] leading-6 text-white/45">{t.csvHint}</p>
            <button type="button" onClick={reset} className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-white/15 px-3 text-xs font-semibold text-white/65 hover:bg-white/5">{t.reset}</button>
            <h3 className="mt-7 text-[10px] font-black tracking-[.14em] text-[#ff8a76]">{t.provider}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["hyperliquid","binance"] as const).map(v=><button key={v} type="button" disabled={loading} aria-pressed={venue===v} onClick={()=>{cancel();setVenue(v);}}
                className={`min-h-12 min-w-0 break-words rounded-lg border p-2 text-xs font-bold ${venue===v?"border-[#ff604a] bg-[#ff604a]/10 text-white":"border-white/15 text-white/55 hover:bg-white/5"}`}>{v==="hyperliquid"?"Hyperliquid":"Binance USDⓈ-M"}</button>)}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {EDUCATION_VENUE_COINS.map(c=><button key={c} type="button" disabled={loading} aria-pressed={coin===c} onClick={()=>{cancel();setCoin(c);}}
                className={`min-h-11 rounded-lg border text-xs font-bold ${coin===c?"border-[#ff604a] bg-[#ff604a]/10":"border-white/15 text-white/65"}`}>{c}</button>)}
            </div>
            <button type="button" disabled={loading} onClick={()=>void openVenue()} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff604a] px-3 text-xs font-bold text-black hover:bg-[#ff806e] disabled:opacity-40"><Database className="size-4"/>{loading?t.loading:t.load}</button>
            <p className="mt-4 text-[11px] leading-6 text-white/45">{t.venueCaveat}</p>
          </section>
          <section className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
            <h2 className="text-xs font-bold uppercase tracking-[.13em] text-[#ff8a76]">{t.method}</h2>
            <p className="mt-4 text-xs leading-7 text-white/70">{t.methodDesc}</p>
            <div className="mt-5 flex overflow-hidden rounded-lg text-[10px] font-bold">
              <span className="w-[60%] bg-white/10 px-2 py-3 text-center">60%</span>
              <span className="w-[40%] bg-[#ff604a]/20 px-2 py-3 text-center text-[#ff8a76]">40%</span>
            </div>
            <div className="mt-3 flex justify-between gap-3 text-[10px] text-white/45"><span>{t.train}</span><span className="text-right">{t.test}</span></div>
            <button type="button" onClick={run} className="mt-6 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#ff604a] px-4 text-center text-xs font-black text-black hover:bg-[#ff806e]">
              {examined?t.rerun:t.run}<ArrowRight className="size-4"/>
            </button>
            <a href="#discovery-registry" className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[#ff604a]/25 px-3 text-center text-[11px] font-bold leading-5 text-[#ffb6a9] hover:bg-[#ff604a]/10">
              {language==="ru"?"Сначала зарегистрировать проверяемую гипотезу ↓":language==="hy"?"Նախ գրանցել հերքելի վարկածը ↓":"Preregister a falsifiable hypothesis first ↓"}
            </a>
            {examined&&<p className="mt-3 text-xs leading-6 text-[#ff9888]">{t.rerunWarn}</p>}
          </section>
        </aside>
        <article className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-[#ff604a]/25 bg-[radial-gradient(circle_at_100%_0%,rgba(255,96,74,.09),transparent_46%),#0c0d10] p-5 sm:p-8" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-black uppercase tracking-[.15em] text-white">{t.output}</h2>
              <span className="rounded-full border border-[#ff604a]/30 px-3 py-2 text-[10px] font-black tracking-[.08em] text-[#ff8d7a]">NOT VALIDATED</span>
            </div>
            {error&&<p role="alert" className="mt-5 break-words rounded-xl border border-[#ff604a]/40 p-4 text-xs leading-6 text-[#ff9888]">{t.error}: {error}</p>}
            {!result&&!error&&<p className="mt-7 text-sm leading-8 text-white/50">{t.empty}</p>}
            {(reused||replay)&&result&&<p className="mt-5 rounded-xl border border-[#ff604a]/40 bg-[#ff604a]/10 p-4 text-xs font-bold leading-6 text-[#ff9c8b]">{t.rerunWarn}</p>}
            {result&&<>
              <div className="mt-6 rounded-xl border border-white/10 bg-white/[.025] p-4 sm:p-5">
                <h3 className="text-[10px] font-black tracking-[.15em] text-[#ff806d]">{t.trainCandidate}</h3>
                <div className="mt-4 space-y-2">
                  {result.trainCandidates.map(c=><div key={c.id} className={`flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${c.id===result.selectedCandidate?"border-[#ff604a]/50 bg-[#ff604a]/[.07] text-white":"border-white/10 text-white/60"}`}>
                    <span className="min-w-0 break-all font-mono">{c.id}</span>
                    <strong className="font-mono tabular-nums">{format(c.trainMAE,language,6)}</strong>
                  </div>)}
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {([
                  [t.chosen,result.selectedCandidate],
                  [t.rows,String(result.testSamples)],
                  [t.baseline,DISCOVERY_PROTOCOL.baseline],
                  [t.baselineErr,format(result.baselineMAE,language,6)],
                  [t.candidateErr,format(result.candidateMAE,language,6)],
                  [t.delta,format(result.improvementMAE,language,6)],
                  [t.relative,format(result.improvementPercentOfBaseline,language,3)+"%"],
                  [t.early,format(result.earlyImprovement,language,6)],
                  [t.late,format(result.lateImprovement,language,6)],
                ] as const).map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-white/[.08] bg-white/[.025] p-4">
                  <p className="min-h-8 text-[11px] leading-5 text-white/50">{label}</p>
                  <p className="mt-3 break-all font-mono text-[clamp(.95rem,2vw,1.35rem)] font-bold tabular-nums">{value}</p>
                </div>)}
              </div>
              <div className="mt-4 rounded-xl border border-[#ff604a]/35 bg-[#ff604a]/[.07] p-5 text-sm font-black text-[#ff9888]">
                {result.verdict==="NO_IMPROVEMENT"?t.fail:result.verdict==="FRAGILE_EXPLORATORY"?t.fragile:t.promising}
              </div>
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[.025] p-4">
                <p className="text-[11px] font-bold text-white/60">{t.bootstrap}</p>
                <p className="mt-3 font-mono text-xl font-bold tabular-nums">{result.blockBootstrapExploratory90?
                  format(result.blockBootstrapExploratory90.lower,language,6)+" … "+format(result.blockBootstrapExploratory90.upper,language,6):"—"}</p>
                <p className="mt-4 text-xs leading-7 text-white/50">{t.interpretation}</p>
              </div>
            </>}
          </section>
          {result&&<section className="rounded-2xl border border-white/10 bg-[#090b0d] p-5 sm:p-8">
            <h2 className="text-xs font-bold tracking-[.13em] text-[#ff806d]">{t.visual}</h2>
            <figure className="mt-5 min-w-0">
              <svg viewBox="0 0 1000 240" preserveAspectRatio="none" className="block h-40 w-full" role="img" aria-label={t.visualHint}>
                <line x1="0" x2="1000" y1="120" y2="120" stroke="#d4d6de" opacity=".34"/>
                {bars.map((bar,i)=>{
                  const half=Math.max(.3,Math.min(100,Math.abs(bar.improvement)/maximum*96));
                  return <rect key={bar.timeUtc} x={i*(1000/bars.length)+1}
                    y={bar.improvement>=0?120-half:120} width={Math.max(1,1000/bars.length-2)} height={half}
                    fill={bar.improvement>=0?"#ff604a":"#89909e"} opacity=".75"/>;
                })}
              </svg>
              <figcaption className="mt-3 text-xs leading-6 text-white/45">{t.visualHint}</figcaption>
            </figure>
          </section>}
          <section className="rounded-2xl border border-[#ff604a]/25 bg-[#ff604a]/[.03] p-5 sm:p-8">
            <h2 className="text-xs font-black uppercase tracking-[.13em] text-[#ff806d]">{t.packet}</h2>
            <p className="mt-4 text-xs leading-7 text-white/60">{t.packetDesc}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" disabled={!result} onClick={()=>void exportPacket()} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff604a]/40 bg-[#ff604a]/10 px-4 text-xs font-bold hover:bg-[#ff604a]/20 disabled:opacity-30"><Download className="size-4 text-[#ff806d]"/>{t.export}</button>
              <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-bold text-white/70 hover:bg-white/5">
                <UploadCloud className="size-4"/>{t.import}
                <input type="file" accept=".json,application/json" className="sr-only" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void inspect(f);}}/>
              </label>
            </div>
            {replay&&<p role="status" className="mt-5 rounded-xl border border-[#ff604a]/35 p-3 text-xs font-bold leading-6 text-[#ff9c8b]">{t.importOK}</p>}
            {notice&&<p role="status" className="mt-5 break-words text-xs leading-6 text-white/60">{notice}</p>}
            <a href="/frontier" className="mt-6 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[#ff9a8b] underline underline-offset-4 hover:text-white">{t.journal}<ArrowRight className="size-4"/></a>
          </section>
          <div id="discovery-registry" className="scroll-mt-28">
            <HypothesisRegistryPanel language={language} series={series} runReport={runReport} examined={examined}/>
          </div>
          <ReplicationPanel language={language} source={series}/>
          <Link to="/academy/evidence" className="group flex min-h-20 items-center justify-between gap-4 rounded-2xl border border-[#ff604a]/40 bg-[#ff604a]/[.075] p-5 hover:bg-[#ff604a]/15">
            <div className="min-w-0"><p className="text-[10px] font-black tracking-[.14em] text-[#ff947e]">EVIDENCE REVIEW / 014</p>
              <p className="mt-2 break-words text-sm font-semibold leading-6">{language==="ru"?"Следующий этап: проверить два исследовательских файла независимым пересчётом":language==="hy"?"Հաջորդ փուլ՝ անկախ վերահաշվարկել երկու հետազոտական ֆայլերը":"Next step: independently recompute your two research evidence files"}</p>
            </div>
            <ArrowRight className="size-5 shrink-0 text-[#ff8a76] transition group-hover:translate-x-1"/>
          </Link>
          <p className="flex gap-3 border-t border-white/10 pt-5 text-xs leading-7 text-white/45"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff806d]"/>{t.disclaimer}</p>
        </article>
      </div>
    </div>
  </main>;
}
