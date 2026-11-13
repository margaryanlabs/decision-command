import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,BookOpen,Database,Download,FlaskConical,ShieldAlert,UploadCloud} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import {ACADEMY_LANGUAGES,useAcademyLanguage,type AcademyLanguage} from "@/lib/academy-language";
import {readCloseCsv,syntheticDemo,type CsvSeries} from "@/domain/education/research-lab";
import {EDUCATION_VENUE_COINS,type AcademyVenueCoin} from "@/domain/education/market-history-normalization";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {fetchBinanceAcademyHistory} from "@/data/market/academy-binance-history";
import {createFrontierEvidencePacket,inspectFrontierEvidencePacket} from "@/domain/education/frontier-evidence-packet";
import {formatQuantResearchMemo,runQuantVolatilityProtocol,type QuantLookback,type QuantResult} from "@/domain/education/quant-volatility-protocol";

export const Route=createFileRoute("/academy/quantitative")({
  head:()=>({meta:[
    {title:"VETO Academy Quantitative — The Regime Evidence Lab"},
    {name:"description",content:"An educational, past-only volatility regime protocol with a locked chronological holdout, regular-cadence validation, and transparent block-bootstrap limits."},
  ]}),
  component:QuantitativeResearch,
});

const LOCALES={
  ru:{
    back:"Академия",tag:"VETO ACADEMY / QUANTITATIVE · BETA",title:"НАХОДИ НЕОПРЕДЕЛЁННОСТЬ. НЕ ПРИДУМЫВАЙ ЗАКОНОМЕРНОСТЬ.",
    intro:"Первый воспроизводимый исследовательский эксперимент уровня Quantitative: отделяем ранее известную волатильность от следующего изменения цены. Калибруем порог только на первых 60% истории, затем описываем оставшиеся 40%. Ни одна цифра не считается доказанным торговым преимуществом.",
    note:"Проверяем не направление BTC и не будущую прибыль, а связь между прошлой изменчивостью цены и величиной следующего движения. Повторный просмотр или смена параметров после результатов делает проверку разведочной.",
    data:"ИСТОЧНИК ДАННЫХ",demo:"СИНТЕТИЧЕСКИЙ ПРИМЕР",upload:"Загрузить локальный CSV",format:"UTC timestamp,close · 140–5000 строк · регулярный интервал · ≤2 МБ",privacy:"CSV обрабатывается только на этом устройстве. Биржевое происхождение и исполнимость цен не проверяются.",reset:"Вернуть синтетический набор",
    method:"ПРОТОКОЛ",lookback:"Длина прошлого окна (свечей)",fit:"TRAIN / ПЕРВЫЕ 60%",holdout:"OOS / ПОСЛЕДНИЕ 40%",
    run:"Вычислить эксперимент",rerun:"Повторить — OOS уже просмотрен",reuse:"HOLDOUT REUSED · РЕЗУЛЬТАТ ТОЛЬКО ИССЛЕДОВАТЕЛЬСКИЙ",
    result:"РЕЗУЛЬТАТ ИССЛЕДОВАНИЯ",none:"Выполни эксперимент, чтобы увидеть результат.",invalid:"Данные не прошли проверку",
    source:"Данные",count:"Свечей",sample:"OOS-пар наблюдений",threshold:"Медиана волатильности на обучении, % за бар",
    hi:"HIGH: средний следующий |return|, %",low:"LOW: средний следующий |return|, %",
    difference:"HIGH − LOW, процентные пункты",ci:"Пробный 90% интервал из блочных повторных выборок, п.п.",
    groups:"Наблюдений HIGH / LOW",chart:"КЛАССИФИКАЦИЯ ВНЕ ОБУЧЕНИЯ",chartDesc:"Последние 100 OOS-баров. Высота столбца — предшествующая волатильность; цвет — превышение порога, зафиксированного ранее. Не торговый сигнал.",
    status:"НЕ ДОКАЗАНО",inadequate:"НЕДОСТАТОЧНО НАБЛЮДЕНИЙ ПО ГРУППАМ",warning:"Небольшая разница между группами — только ретроспективная ассоциация. Она не доказывает причинность, направление, доходность, торговую пригодность или устойчивость к смене режима. 10-барный круговой блочный bootstrap сохраняет часть зависимости, но предполагает приблизительную стационарность. Его интервал НЕ является проверкой гипотезы с поправкой на поиск параметров.",
    memo:"ИССЛЕДОВАТЕЛЬСКИЙ ПРОТОКОЛ",notes:"Что могло бы опровергнуть эту гипотезу? Укажи источник данных, риски интерпретации и следующий заранее заданный тест.",placeholder:"Например: в разных временных периодах эффект исчезает; инструмент меняется...",
    export:"Экспортировать отчёт (.md)",read:"Исходные главы",lab:"Открыть Research Lab 009",sourceFlag:"ПРОИСХОЖДЕНИЕ НЕ ПОДТВЕРЖДЕНО",
    again:"После первой проверки любые подборы данных, порогов и окон — новые исследования, а не повторно независимые доказательства.",
    labelSynthetic:"Учебная детерминированная история",labelUploaded:"Локальный CSV пользователя",
    labelVenue:"Публичные биржевые свечи (только чтение)",
    venueTitle:"ИСТОРИЧЕСКИЕ ДАННЫЕ БИРЖ",
    venueChoice:"Биржа",
    venueFetch:"Загрузить публичные свечи 1H",
    venueFetching:"Получаем историю…",
    venueDisc:"BTC / ETH / SOL. Hyperliquid — до 500 последних часов, Binance USDⓈ-M — до ~180 дней. Оба источника — perpetual-свечи, не цена реального исполнения. Только явный запрос, без ключей, без торговли. Доступность зависит от региона, CORS и API. Проверка биржевой подписи не выполняется.",
    venueLoaded:"Загружен исторический ряд",
    handoffTitle:"FINANCIAL FRONTIER / SCIENTIFIC HANDOFF",
    handoffDesc:"Передать результат в исследовательский процесс можно только как локальный проверяемый JSON-пакет с исходными ценами, математикой и пометкой QUARANTINED. Это НЕ публикация в VETO и НЕ разрешение запускать торговлю. JSON-файл сохраняется только по твоему действию.",
    handoffExport:"Сохранить исследовательский пакет (.json)",
    handoffImport:"Проверить сохранённый пакет",
    handoffReview:"ИМПОРТИРОВАНО: ПОНИЖЕНО ДО LOCAL UNVERIFIED · НЕ ДЛЯ ТОРГОВЛИ",
    handoffError:"Ошибка проверки пакета",
    handoffReady:"Пакет готов. Нужна независимая проверка гипотезы и источника.",
    frontierLedger:"Открыть публичный журнал Financial Frontier (файл автоматически не отправляется)",
  },
  en:{
    back:"Academy",tag:"VETO ACADEMY / QUANTITATIVE · BETA",title:"FIND UNCERTAINTY. DO NOT INVENT AN EDGE.",
    intro:"The first reproducible quantitative research experiment: separate known trailing volatility from the next price move. Fix the threshold using only the first 60% of history, then describe the remaining 40%. No outcome is validated trading alpha.",
    note:"We do not predict BTC direction or profit. We examine the association of trailing price dispersion with the magnitude of the next change. Repeated holdout inspection or parameter changes turn the result exploratory.",
    data:"DATA SOURCE",demo:"SYNTHETIC EXAMPLE",upload:"Load local CSV",format:"UTC timestamp,close · 140–5000 observations · constant interval · ≤2 MB",privacy:"CSV stays on this device. Exchange origin and executable prices remain unauthenticated.",reset:"Restore synthetic series",
    method:"PROTOCOL",lookback:"Past window (bars)",fit:"TRAIN / FIRST 60%",holdout:"OOS / LAST 40%",
    run:"Run experiment",rerun:"Run again — holdout already seen",reuse:"HOLDOUT REUSED · EXPLORATORY ONLY",
    result:"RESEARCH OUTPUT",none:"Run the experiment to display measurements.",invalid:"Data rejected by the validation gate",
    source:"Source",count:"Bars",sample:"OOS observation pairs",threshold:"Training-only median trailing volatility, % per bar",
    hi:"HIGH: mean next |return|, %",low:"LOW: mean next |return|, %",
    difference:"HIGH − LOW, percentage points",ci:"Exploratory 90% circular block-resampled range, points",
    groups:"HIGH / LOW observations",chart:"OUT-OF-TRAINING CLASSIFICATION",chartDesc:"Last 100 OOS bars. Height shows PAST trailing volatility, color whether the frozen training threshold is exceeded. Not a trading signal.",
    status:"NOT VALIDATED",inadequate:"INSUFFICIENT OBSERVATIONS BY GROUP",warning:"A difference across groups is retrospective association, not causality, directional forecasts, profitability or regime robustness. Circular ten-pair block resampling preserves some dependence but assumes approximate stationarity. Its interval is NOT a multiple-testing-adjusted hypothesis test.",
    memo:"RESEARCH MEMO",notes:"What might falsify this hypothesis? Record data provenance, interpretation risks, and the next preregistered test.",placeholder:"For example: the difference vanishes in a genuinely independent period...",
    export:"Export local research memo (.md)",read:"Related book chapters",lab:"Research Lab 009",sourceFlag:"PROVENANCE UNVERIFIED",
    again:"After the first examination, changing datasets or parameters constitutes additional exploratory research, not a fresh independent validation.",
    labelSynthetic:"Deterministic educational series",labelUploaded:"User-supplied local CSV",
    labelVenue:"Public exchange candles (read-only)",
    venueTitle:"PUBLIC EXCHANGE HISTORY",
    venueChoice:"Venue",
    venueFetch:"Load public 1h candles",
    venueFetching:"Fetching history…",
    venueDisc:"BTC / ETH / SOL. Hyperliquid offers up to the last 500 hourly bars; Binance USDⓈ-M up to ~180 days. Both are perpetual trade candles, not executable prices. User-triggered, no keys, no trading. Geo/CORS/rate limits apply; no exchange signature verification.",
    venueLoaded:"History loaded",
    handoffTitle:"FINANCIAL FRONTIER / SCIENTIFIC HANDOFF",
    handoffDesc:"A local JSON research packet holds the prices, reproducible model summary and QUARANTINED review status. This does NOT post results to VETO, grant trading authority or attest market origin. Only an explicit click creates a local file.",
    handoffExport:"Export review-only packet (.json)",
    handoffImport:"Inspect saved research packet",
    handoffReview:"IMPORTED: DOWNGRADED TO LOCAL UNVERIFIED · NEVER EXECUTABLE",
    handoffError:"Research packet rejected",
    handoffReady:"Review packet verified locally. Independent scientific and source verification is still required.",
    frontierLedger:"View Financial Frontier public research ledger (no automatic upload)",
  },
  hy:{
    back:"Ակադեմիա",tag:"VETO ACADEMY / QUANTITATIVE · ՓՈՐՁՆԱԿԱՆ",title:"ԳՏԻ՛Ր ԱՆՈՐՈՇՈՒԹՅՈՒՆԸ, ՄԻ՛ ՀՈՐԻՆԻՐ ԱՌԱՎԵԼՈՒԹՅՈՒՆ։",
    intro:"Առաջին վերարտադրելի քանակական փորձը․ անցյալում հայտնի տատանողականությունը համեմատվում է հաջորդ գնային շարժի մեծության հետ։ Շեմը որոշվում է միայն պատմության առաջին 60%-ով, մնացած 40%-ը նկարագրվում է առանձին։ Սա ապացուցված առևտրային առավելություն չէ։",
    note:"Մենք չենք կանխատեսում BTC-ի ուղղությունը կամ շահույթը։ Ուսումնասիրում ենք անցյալ տատանումների և հաջորդ փոփոխության մեծության կապը։ Արդյունքը տեսնելուց հետո պարամետրերի փոփոխությունը ստուգումը դարձնում է հետախուզական։",
    data:"ՏՎՅԱԼՆԵՐԻ ԱՂԲՅՈՒՐ",demo:"ՍԻՆԹԵՏԻԿ ՕՐԻՆԱԿ",upload:"Բեռնել տեղական CSV",format:"UTC timestamp,close · 140–5000 տող · հաստատուն միջակայք · ≤2 ՄԲ",privacy:"CSV-ն մշակվում է միայն այս սարքում։ Բորսայական ծագումն ու իրական կատարումը չեն հաստատվում։",reset:"Վերականգնել սինթետիկ շարքը",
    method:"ՄԵԹՈԴ",lookback:"Նախորդ պատուհան (բար)",fit:"ՈՒՍՈՒՑՈՒՄ / 60%",holdout:"ԱՌԱՆՁԻՆ ՍՏՈՒԳՈՒՄ / 40%",
    run:"Հաշվել փորձը",rerun:"Կրկնել՝ ստուգման տվյալներն արդեն տեսել ես",reuse:"ԿՐԿՆԱԿԻ ՍՏՈՒԳՈՒՄ · ՄԻԱՅՆ ՀԵՏԱԽՈՒԶԱԿԱՆ",
    result:"ՀԵՏԱԶՈՏՈՒԹՅԱՆ ԱՐԴՅՈՒՆՔ",none:"Արդյունքները տեսնելու համար սկսիր փորձը։",invalid:"Տվյալները մերժվել են",
    source:"Աղբյուր",count:"Բարեր",sample:"Ստուգման զույգեր",threshold:"Ուսուցման մեդիանային տատանողականություն, % մեկ բարում",
    hi:"HIGH՝ հաջորդ |return|-ի միջինը, %",low:"LOW՝ հաջորդ |return|-ի միջինը, %",
    difference:"HIGH − LOW, տոկոսային կետ",ci:"Պայմանական 90% բլոկային միջակայք, կետ",
    groups:"HIGH / LOW դիտարկումներ",chart:"ՈՒՍՈՒՑՈՒՄԻՑ ԴՈՒՐՍ ԳՆԱՀԱՏՈՒՄ",chartDesc:"Վերջին 100 դիտարկումները։ Սյան բարձրությունը նախկին տատանողականությունն է։ Գույնը ցույց է տալիս ուսուցմամբ հաստատված շեմի գերազանցումը։ Սա առևտրային ազդանշան չէ։",
    status:"ՉԻ ՀԱՍՏԱՏՎԵԼ",inadequate:"ԽՄԲԵՐՈՒՄ ԴԻՏԱՐԿՈՒՄՆԵՐԸ ՔԻՉ ԵՆ",warning:"Խմբերի տարբերությունը հետադարձ կապ է, ոչ պատճառականություն, գնային ուղղության կամ շահույթի կանխատեսում։ Տասը դիտարկման բլոկային կրկնընտրանքը ենթադրում է մոտավոր կայունություն։ Միջակայքը բազմակի ստուգումների հաշվառմամբ հիպոթեզի փորձարկում չէ։",
    memo:"ՀԵՏԱԶՈՏԱԿԱՆ ԱՐՁԱՆԱԳՐՈՒԹՅՈՒՆ",notes:"Ի՞նչը կարող է հերքել վարկածը։ Նշիր տվյալների աղբյուրը, սահմանափակումներն ու հաջորդ նախօրոք սահմանված ստուգումը։",placeholder:"Օրինակ՝ անկախ ժամանակահատվածում տարբերությունը վերանում է...",
    export:"Պահպանել տեղական հաշվետվություն (.md)",read:"Գրքի գլուխները",lab:"Research Lab 009",sourceFlag:"ԱՂԲՅՈՒՐԸ ՉԻ ՀԱՍՏԱՏՎԵԼ",
    again:"Առաջին ստուգումից հետո տվյալների կամ պարամետրերի փոփոխությունը նոր հետախուզական հետազոտություն է, ոչ անկախ ապացույց։",
    labelSynthetic:"Ուսումնական սինթետիկ շարք",labelUploaded:"Օգտատիրոջ տեղական CSV",
    labelVenue:"Հանրային բորսայական մոմեր (միայն ընթերցում)",
    venueTitle:"ԲՈՐՍԱՅԻ ՊԱՏՄԱԿԱՆ ՏՎՅԱԼՆԵՐ",
    venueChoice:"Բորսա",
    venueFetch:"Բեռնել հանրային 1H մոմերը",
    venueFetching:"Տվյալները բեռնվում են…",
    venueDisc:"BTC / ETH / SOL։ Hyperliquid՝ մինչև 500 ժամ, Binance USDⓈ-M՝ մինչև մոտ 180 օր։ Երկուսն էլ perpetual շուկայի մոմեր են, ոչ իրական կատարման գներ։ Միայն բացահայտ հարցմամբ, առանց բանալիների և առևտրի։ Տարածաշրջանային և API սահմանափակումները կարող են խանգարել։",
    venueLoaded:"Պատմությունը բեռնվել է",
    handoffTitle:"FINANCIAL FRONTIER / ՀԵՏԱԶՈՏԱԿԱՆ ՓԱԹԵԹ",
    handoffDesc:"Տեղական JSON փաթեթը ներառում է գներն ու հաշվարկը՝ QUARANTINED կարգավիճակով։ Սա VETO-ին չի տալիս գործարքի իրավունք և չի հաստատում տվյալների սկզբնաղբյուրը։ Ֆայլը պահպանվում է միայն քո գործողությամբ։",
    handoffExport:"Պահպանել հետազոտական փաթեթը (.json)",
    handoffImport:"Ստուգել պահպանված փաթեթը",
    handoffReview:"ՆԵՐՄՈՒԾՎԱԾ՝ LOCAL UNVERIFIED · ԱՌԱՆՑ ԱՌԵՎՏՐԻ",
    handoffError:"Փաթեթը չի անցել ստուգումը",
    handoffReady:"Տեղական ստուգումն անցավ։ Անհրաժեշտ է աղբյուրի և մեթոդի անկախ ուսումնասիրություն։",
    frontierLedger:"Բացել Financial Frontier-ի հանրային հետազոտությունները (ֆայլը չի ուղարկվում)",
  }
} as const satisfies Record<AcademyLanguage,Record<string,string>>;

function nfmt(value:number|null|undefined,language:AcademyLanguage,digits=4):string{
  if(value===null||value===undefined||!Number.isFinite(value))return "—";
  return value.toLocaleString(language==="ru"?"ru-RU":language==="hy"?"hy-AM":"en-US",{maximumFractionDigits:digits});
}

export function QuantitativeResearch(){
  const {language,changeLanguage}=useAcademyLanguage();
  const t=LOCALES[language];
  const [series,setSeries]=useState<CsvSeries>(syntheticDemo);
  const [lookback,setLookback]=useState<QuantLookback>(20);
  const [result,setResult]=useState<QuantResult|null>(null);
  const [error,setError]=useState("");
  const [hasExamined,setHasExamined]=useState(false);
  const [holdoutReused,setHoldoutReused]=useState(false);
  const [notes,setNotes]=useState("");
  const epoch=useRef(0);
  const marketAbort=useRef<AbortController|null>(null);
  const [venue,setVenue]=useState<"hyperliquid"|"binance">("hyperliquid");
  const [coin,setCoin]=useState<AcademyVenueCoin>("BTC");
  const [loadingVenue,setLoadingVenue]=useState(false);
  const [venueError,setVenueError]=useState("");
  const [packetError,setPacketError]=useState("");
  const [packetStatus,setPacketStatus]=useState("");
  const [importedReview,setImportedReview]=useState(false);
  useEffect(()=>()=>{epoch.current++;marketAbort.current?.abort();},[]);
  function cancelPending(){
    ++epoch.current;
    marketAbort.current?.abort();
    marketAbort.current=null;
    setLoadingVenue(false);
  }
  async function loadVenue(){
    cancelPending();
    const current=++epoch.current;
    const controller=new AbortController();
    marketAbort.current=controller;
    setLoadingVenue(true);
    setVenueError("");setPacketError("");setPacketStatus("");
    try{
      const history=venue==="binance"
        ?await fetchBinanceAcademyHistory(coin,controller.signal)
        :await fetchAcademyPublicHistory(coin);
      if(current!==epoch.current)return;
      setSeries(history);setResult(null);setError("");
      setImportedReview(false);
    }catch(e){
      if(current===epoch.current)setVenueError(e instanceof Error?e.message:"Public history unavailable");
    }finally{
      if(current===epoch.current){marketAbort.current=null;setLoadingVenue(false);}
    }
  }
  async function exportHandoff(){
    if(!result)return;
    setPacketError("");setPacketStatus("");
    try{
      const packet=await createFrontierEvidencePacket(series,lookback);
      const data=JSON.stringify(packet,null,2);
      const url=URL.createObjectURL(new Blob([data],{type:"application/json;charset=utf-8"}));
      const anchor=document.createElement("a");
      anchor.href=url;anchor.download="veto-frontier-review-q010-"+series.kind+".json";
      document.body.appendChild(anchor);anchor.click();anchor.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1200);
      setPacketStatus(t.handoffReady);
    }catch(e){setPacketError(e instanceof Error?e.message:"Packet export failed");}
  }
  async function importHandoff(file:File|undefined){
    if(!file)return;
    cancelPending();const current=++epoch.current;
    setPacketStatus("");setPacketError("");setVenueError("");
    try{
      if(file.size>600_000)throw new Error("Review packet exceeds 600 KB");
      const reviewed=await inspectFrontierEvidencePacket(await file.text());
      if(current!==epoch.current)return;
      setSeries(reviewed.series);setLookback(reviewed.lookback);
      setResult(reviewed.result);setError("");
      setHasExamined(true);setHoldoutReused(true);setImportedReview(true);
      setPacketStatus(t.handoffReady);
    }catch(e){if(current===epoch.current)setPacketError(e instanceof Error?e.message:"Packet invalid");}
  }


  function resetData(){
    cancelPending();
    setVenueError("");setPacketStatus("");setPacketError("");setImportedReview(false);
    setSeries(syntheticDemo());
    setResult(null);
    setError("");
  }
  async function loadFile(file:File|undefined){
    if(!file)return;
    cancelPending();
    const turn=++epoch.current;
    setResult(null);setError("");setVenueError("");setPacketStatus("");setPacketError("");setImportedReview(false);
    try{
      if(file.size>2_000_000)throw new Error("CSV > 2 MB");
      const source=readCloseCsv(await file.text());
      if(turn!==epoch.current)return;
      setSeries(source);
    }catch(e){
      if(turn!==epoch.current)return;
      setError(e instanceof Error?e.message:String(e));
    }
  }
  function run(){
    try{
      const analysis=runQuantVolatilityProtocol(series,lookback);
      setHoldoutReused(hasExamined);
      setHasExamined(true);
      setResult(analysis);
      setError("");
    }catch(e){
      setResult(null);
      setError(e instanceof Error?e.message:String(e));
    }
  }
  function exportMemo(){
    if(!result)return;
    const text=formatQuantResearchMemo(result,holdoutReused,notes);
    const url=URL.createObjectURL(new Blob([text],{type:"text/markdown;charset=utf-8"}));
    const anchor=document.createElement("a");
    anchor.href=url;anchor.download="veto-quant-lab-010-"+language+".md";
    document.body.appendChild(anchor);anchor.click();anchor.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const latest=result?.samples.slice(-100)??[];
  const maximum=Math.max(0.00001,...latest.map(x=>x.trailingVolPercent),result?.trainingThresholdPercent??0);
  return <main lang={language} className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-clip bg-[#050607] text-[#f4f5f2]">
    <PublicNav/>
    <div className="mx-auto w-full max-w-[1450px] min-w-0 px-3 pb-24 pt-6 min-[380px]:px-5 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[.03] p-1" role="group" aria-label="Academy language">
          {ACADEMY_LANGUAGES.map(l=><button key={l.code} type="button" onClick={()=>changeLanguage(l.code)} aria-pressed={language===l.code}
            className={`min-h-11 rounded-lg px-3 text-xs font-bold ${language===l.code?"bg-[#C54F49] text-white":"text-white/65 hover:bg-white/10"}`}>{l.code.toUpperCase()}</button>)}
        </div>
      </div>
      <header className="mt-10 max-w-[1120px] border-b border-white/10 pb-10 sm:mt-14 sm:pb-14">
        <div className="text-[10px] font-bold uppercase tracking-[.17em] text-[#ff806d]">{t.tag}</div>
        <h1 className="mt-5 break-words text-[clamp(2.1rem,6vw,5.8rem)] font-black leading-[1.01] tracking-[-.065em]">{t.title}</h1>
        <p className="mt-6 max-w-[840px] text-sm leading-8 text-white/65 sm:text-base">{t.intro}</p>
        <p className="mt-5 max-w-[840px] border-l-2 border-[#C54F49] pl-4 text-xs leading-7 text-white/50">{t.note}</p>
        <div className="mt-7 flex flex-wrap gap-2">
          <a href="/academy/book#chapter-29" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-semibold hover:bg-white/5"><BookOpen className="size-4 text-[#ff806d]"/>{t.read} · 28–30</a>
          <a href="/academy#research-lab" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#C54F49]/35 bg-[#C54F49]/[.07] px-4 text-xs font-semibold hover:bg-[#C54F49]/15"><FlaskConical className="size-4 text-[#ff806d]"/>{t.lab}<ArrowRight className="size-4"/></a>
        </div>
      </header>
      <div className="mt-10 grid min-w-0 items-start gap-7 lg:grid-cols-[330px_minmax(0,1fr)] lg:gap-10">
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-28">
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.03] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.13em] text-[#ff806d]"><Database className="size-4"/>{t.data}</h2>
            <div className="mt-4 rounded-xl border border-white/10 bg-[#0b0e10] p-4">
              <p className="break-words text-xs font-bold leading-6 text-white">{series.kind==="synthetic"?t.labelSynthetic:series.kind==="venue"?t.labelVenue:t.labelUploaded}</p>
              <p className="mt-2 text-[11px] text-white/55">{nfmt(series.rows.length,language)} · {series.label}</p>
            </div>
            <label className="mt-5 inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#C54F49]/40 bg-[#C54F49]/10 px-4 text-center text-sm font-semibold text-white hover:bg-[#C54F49]/15">
              <UploadCloud className="size-4 text-[#ff806d]"/>{t.upload}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e=>{const file=e.target.files?.[0];void loadFile(file);e.target.value="";}}/>
            </label>
            <button type="button" onClick={resetData} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/65 hover:bg-white/5">{t.reset}</button>
            <p className="mt-4 break-words text-[11px] leading-6 text-white/45">{t.format}</p>
            <p className="mt-2 break-words text-[11px] leading-6 text-[#ff9685]">{t.privacy}</p>
          </section>
          <section className="min-w-0 rounded-2xl border border-[#C54F49]/20 bg-[#C54F49]/[.025] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.13em] text-[#ff806d]"><Database className="size-4"/>{t.venueTitle}</h2>
            <div role="group" aria-label={t.venueChoice} className="mt-5 grid grid-cols-2 gap-2">
              {(["hyperliquid","binance"] as const).map(value=><button key={value} type="button" disabled={loadingVenue} aria-pressed={venue===value}
                onClick={()=>{cancelPending();setVenue(value);setVenueError("");}}
                className={`min-h-12 min-w-0 break-words rounded-lg border p-2 text-xs font-bold ${venue===value?"border-[#C54F49] bg-[#C54F49]/10 text-white":"border-white/15 text-white/65 hover:bg-white/5"}`}>
                {value==="hyperliquid"?"Hyperliquid":"Binance USDⓈ-M"}
              </button>)}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Public perpetual symbol">
              {EDUCATION_VENUE_COINS.map(item=><button key={item} type="button" disabled={loadingVenue} aria-pressed={coin===item}
                onClick={()=>{cancelPending();setCoin(item);setVenueError("");}}
                className={`min-h-11 rounded-lg border px-2 text-xs font-bold ${coin===item?"border-[#C54F49] bg-[#C54F49]/10 text-white":"border-white/15 text-white/65 hover:bg-white/5"}`}>{item}</button>)}
            </div>
            <button type="button" disabled={loadingVenue} onClick={()=>void loadVenue()} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C54F49] px-3 text-center text-xs font-black text-white hover:bg-[#D66660] disabled:opacity-55">
              <Database className="size-4"/>{loadingVenue?t.venueFetching:t.venueFetch}
            </button>
            {series.kind==="venue"&&<p className="mt-3 break-words font-mono text-[11px] leading-6 text-white/70">{t.venueLoaded}: {series.label} · {series.rows.length}</p>}
            {venueError&&<p role="alert" className="mt-3 rounded-lg border border-[#C54F49]/40 p-3 text-xs leading-6 text-[#ff9685]">{venueError}</p>}
            <p className="mt-4 text-[11px] leading-6 text-white/45">{t.venueDisc}</p>
          </section>
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.03] p-5 sm:p-6">
            <h2 className="text-[11px] font-bold uppercase tracking-[.13em] text-[#ff806d]">{t.method}</h2>
            <div className="mt-5 grid gap-2">
              <label htmlFor="quant-lookback" className="text-sm font-semibold text-white/75">{t.lookback}</label>
              <select id="quant-lookback" value={lookback} onChange={e=>{setLookback(Number(e.target.value) as QuantLookback);setResult(null);}}
                className="min-h-12 w-full rounded-xl border border-white/15 bg-[#090b0e] px-4 text-sm font-bold text-white outline-none focus:border-[#C54F49]">
                <option value="10">10</option><option value="20">20</option><option value="40">40</option>
              </select>
            </div>
            <div className="mt-6 flex overflow-hidden rounded-lg text-[10px] font-bold tracking-[.04em]" aria-label="Train/test chronological split">
              <div className="w-[60%] bg-white/10 px-2 py-3 text-center text-white/70">60%</div>
              <div className="w-[40%] bg-[#C54F49]/20 px-2 py-3 text-center text-[#ff806d]">40%</div>
            </div>
            <div className="mt-3 flex justify-between gap-2 text-[10px] leading-5 text-white/45"><span>{t.fit}</span><span className="text-right">{t.holdout}</span></div>
            <p className="mt-4 break-words text-xs leading-6 text-white/70">
              {series.label} · {nfmt(series.rows.length,language)}
              {series.rows.length>0&&<> · {new Date(series.rows[0]!.time).toISOString().slice(0,10)}
                {" – "}{new Date(series.rows.at(-1)!.time).toISOString().slice(0,10)}</>}
            </p>
            <button type="button" onClick={run} className="mt-4 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#C54F49] px-4 py-3 text-center text-sm font-black text-white hover:bg-[#D66660]">
              {hasExamined?t.rerun:t.run}<ArrowRight className="size-4"/>
            </button>
            {hasExamined&&<p className="mt-4 text-[11px] leading-6 text-[#ff998b]">{t.again}</p>}
          </section>
        </aside>
        <article className="min-w-0 space-y-5">
          <section className="min-w-0 rounded-2xl border border-[#C54F49]/20 bg-[radial-gradient(circle_at_90%_0%,rgba(255,96,74,.08),transparent_50%),#0b0c0e] p-5 sm:p-8" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-black uppercase tracking-[.13em] text-white">{t.result}</h2>
              <span className="rounded-full border border-[#C54F49]/35 px-3 py-1.5 text-[10px] font-black tracking-[.07em] text-[#ff8a78]">{t.status}</span>
            </div>
            {error&&<p role="alert" className="mt-5 break-words rounded-xl border border-[#C54F49]/30 bg-[#C54F49]/10 p-4 text-sm text-[#ffa096]">{t.invalid}: {error}</p>}
            {!result&&!error&&<p className="mt-7 text-sm leading-8 text-white/50">{t.none}</p>}
            {holdoutReused&&result&&<p role="status" className="mt-5 rounded-xl border border-[#C54F49]/40 bg-[#C54F49]/10 p-4 text-xs font-bold text-[#ff9d90]">{t.reuse}</p>}
            {result&&<>
              <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {([
                  [t.count,nfmt(result.observations,language)],
                  [t.sample,nfmt(result.testObservations,language)],
                  [t.threshold,nfmt(result.trainingThresholdPercent,language,6)],
                  [t.hi,nfmt(result.high.meanNextAbsPercent,language,5)],
                  [t.low,nfmt(result.low.meanNextAbsPercent,language,5)],
                  [t.difference,nfmt(result.meanDifferencePercentPoints,language,5)],
                ] as const).map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-white/[.07] bg-white/[.025] p-4">
                  <p className="min-h-[35px] break-words text-[11px] leading-5 text-white/50">{label}</p>
                  <p className="mt-2 break-all font-mono text-[clamp(1.05rem,2.1vw,1.8rem)] font-black tabular-nums">{value}</p>
                </div>)}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-white/60">
                <span className="rounded-lg border border-white/10 px-3 py-2">{t.groups}: {result.high.count} / {result.low.count}</span>
                <span className="rounded-lg border border-white/10 px-3 py-2">{result.verdict==="INSUFFICIENT_GROUPS"?t.inadequate:t.sourceFlag}</span>
              </div>
              <div className="mt-5 rounded-xl border border-white/10 bg-[#07090b] p-4 sm:p-6">
                <div className="text-[10px] font-black tracking-[.13em] text-[#ff8a78]">{t.chart}</div>
                <figure className="mt-5 min-w-0">
                  <svg role="img" aria-label={t.chartDesc} viewBox="0 0 1000 166" preserveAspectRatio="none" className="block h-32 w-full overflow-visible" >
                    <line x1="0" y1={154-(result.trainingThresholdPercent/maximum)*135} x2="1000" y2={154-(result.trainingThresholdPercent/maximum)*135} stroke="#ff937a" strokeWidth="1" strokeDasharray="9 7" opacity=".7"/>
                    {latest.map((sample,i)=><rect key={sample.featureTime} x={i*(1000/latest.length)+1} y={154-sample.trailingVolPercent/maximum*135} width={Math.max(1,1000/latest.length-2)} height={Math.max(0.4,sample.trailingVolPercent/maximum*135)} fill={sample.regime==="HIGH"?"#C54F49":"#9da2ae"} opacity={sample.regime==="HIGH"?.84:.4}/>)}
                    <line x1="0" y1="155" x2="1000" y2="155" stroke="#777" opacity=".35"/>
                  </svg>
                  <figcaption className="mt-4 text-[11px] leading-6 text-white/45">{t.chartDesc}</figcaption>
                </figure>
              </div>
              <div className="mt-5 rounded-xl border border-white/10 bg-white/[.025] p-4 sm:p-6">
                <h3 className="text-[11px] font-bold text-[#ff9685]">{t.ci}</h3>
                <p className="mt-4 font-mono text-2xl font-bold tabular-nums">{result.blockResampledExploratoryRange90
                  ?nfmt(result.blockResampledExploratoryRange90.lower,language,5)+"  …  "+nfmt(result.blockResampledExploratoryRange90.upper,language,5)
                  :"—"}</p>
                <p className="mt-4 text-xs leading-7 text-white/55">{t.warning}</p>
              </div>
            </>}
          </section>
          <section className="min-w-0 rounded-2xl border border-[#C54F49]/30 bg-[#C54F49]/[.035] p-5 sm:p-8">
            <h2 className="text-xs font-black uppercase tracking-[.13em] text-[#ff806d]">{t.handoffTitle}</h2>
            <p className="mt-4 text-xs leading-7 text-white/65">{t.handoffDesc}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={()=>void exportHandoff()} disabled={!result}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#C54F49]/45 bg-[#C54F49]/10 px-4 text-xs font-bold text-white hover:bg-[#C54F49]/20 disabled:cursor-not-allowed disabled:opacity-35">
                <Download className="size-4 text-[#ff806d]"/>{t.handoffExport}
              </button>
              <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/[.03] px-4 text-xs font-bold text-white/80 hover:bg-white/10">
                <UploadCloud className="size-4"/>{t.handoffImport}
                <input type="file" accept=".json,application/json" className="sr-only" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void importHandoff(f);}}/>
              </label>
            </div>
            {importedReview&&<p role="status" className="mt-4 rounded-xl border border-[#C54F49]/35 bg-[#C54F49]/10 px-4 py-3 text-xs font-bold leading-6 text-[#ff9889]">{t.handoffReview}</p>}
            {packetError&&<p role="alert" className="mt-4 break-words text-xs leading-6 text-[#ff8d7c]">{t.handoffError}: {packetError}</p>}
            {packetStatus&&<p role="status" className="mt-4 text-xs leading-6 text-white/65">{packetStatus}</p>}
            <a href="/frontier" className="mt-5 inline-flex min-h-11 items-center gap-2 break-words text-xs font-semibold leading-6 text-[#ff9889] underline underline-offset-4 hover:text-white">
              {t.frontierLedger}<ArrowRight className="size-4 shrink-0"/>
            </a>
          </section>
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.02] p-5 sm:p-8">
            <h2 className="text-xs font-bold uppercase tracking-[.14em] text-[#ff806d]">{t.memo}</h2>
            <label className="mt-5 block text-sm leading-7 text-white/65">{t.notes}
              <textarea rows={4} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={t.placeholder}
                className="mt-3 block min-h-32 w-full resize-y rounded-xl border border-white/15 bg-[#090b0d] p-4 text-sm leading-7 text-white outline-none placeholder:text-white/30 focus:border-[#C54F49]"/>
            </label>
            <button disabled={!result} type="button" onClick={exportMemo} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#C54F49]/40 bg-[#C54F49]/10 px-5 text-xs font-bold text-white hover:bg-[#C54F49]/20 disabled:cursor-not-allowed disabled:opacity-35">
              <Download className="size-4 text-[#ff806d]"/>{t.export}
            </button>
          </section>
          <Link to="/academy/discovery" className="flex min-h-14 w-full items-center justify-between gap-4 rounded-xl border border-[#C54F49]/30 bg-[#C54F49]/[.065] px-5 py-4 text-sm font-semibold text-white hover:bg-[#C54F49]/15">
            <span className="min-w-0 break-words">{language==="ru"?"Следующее исследование: Discovery Bench 011":language==="hy"?"Հաջորդ հետազոտությունը՝ Discovery Bench 011":"Next research study: Discovery Bench 011"}</span>
            <ArrowRight className="size-5 shrink-0 text-[#ff8a76]"/>
          </Link>
          <p className="flex gap-3 border-t border-white/10 pt-5 text-xs leading-7 text-white/45"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff806d]"/>{t.warning}</p>
        </article>
      </div>
    </div>
  </main>;
}
