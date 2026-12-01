import { AcademyResearchPractice } from "@/components/academy/academy-practice-cards";
import { AcademyResearchMeaning } from "@/components/academy/academy-result-meaning";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import {useEffect,useMemo,useRef,useState} from "react";
import {Activity,ArrowRight,BookOpen,ChevronDown,Database,FileUp,RotateCcw,ShieldAlert} from "lucide-react";
import type {AcademyLanguage} from "@/lib/academy-language";
import {readCloseCsv,runWalkForwardResearch,syntheticDemo,type CsvSeries} from "@/domain/education/research-lab";
import {EDUCATION_VENUE_COINS,type AcademyVenueCoin,type VenueResearchSeries} from "@/domain/education/market-history-normalization";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {fetchBinanceAcademyHistory} from "@/data/market/academy-binance-history";
import {createResearchCapsule,validateResearchCapsule} from "@/domain/education/research-capsule";

const L={
  ru:{
    tag:"RESEARCH LAB / 009",title:"Стратегия на реальных данных: сначала проверка, потом вывод",
    desc:"Загрузи собственный CSV с историческими закрытиями или попробуй демонстрационный набор. Локальные данные проходят строгую проверку и никогда не отправляются на сервер.",
    drop:"Выбрать CSV · timestamp,close",format:"UTC: YYYY-MM-DD или ISO с Z · от 140 до 5000 строк · до 2 МБ",demo:"Синтетический пример",
    reset:"Вернуть демо",fee:"Односторонняя комиссия · bps",status:"ИСТОЧНИК ДАННЫХ",folds:"Проверок по времени",
    rows:"Свечей в проверке",selected:"Выбранные настройки SMA",oos:"Результат проверки после комиссий",
    baseline:"Просто удерживать актив",stress:"Стресс: двойная комиссия",beats:"Проверок лучше удержания",
    train:"ОБУЧЕНИЕ: 90 БАРОВ",test:"СЛЕДУЮЩАЯ ПРОВЕРКА: 30 БАРОВ",details:"Отложенные окна и выбранные параметры",
    fold:"Окно",period:"Проверка (UTC)",window:"SMA",net:"SMA OOS",hold:"Buy & Hold",twice:"×2 комиссия",
    conclusion:"НЕ ДОКАЗАНО",reason:"Это ретроспективная демонстрация walk-forward с одним типом сигнала. Выбор лучшего окна на обучении не гарантирует обобщения. Перебор собственных файлов, комиссий или параметров по результатам OOS разрушает независимость проверки.",
    caveat:"Локальный CSV не проверяет подлинность рыночных котировок. Метод использует только закрытия; сигнал для периода [t,t+1] знает цены не позднее t−1. Предполагается невозможная к гарантированию сделка точно по close[t], без bid/ask, funding, рыночного воздействия и ограничений биржи. Комиссии упрощены; 2× стресс отражает только их увеличение. Статистическая значимость, множественные тесты и рыночные режимы здесь НЕ доказаны.",
    error:"Ошибка данных",privacy:"CSV обрабатывается в браузере и не сохраняется на сервере.",market:"РЫНОЧНЫЕ СВЕЧИ · ТОЛЬКО ЧТЕНИЕ",provider:"Источник",capsule:"Сохранить проверяемый локальный снимок",replay:"Открыть сохранённый снимок",capsuleWarning:"Файл содержит исходные цены, параметры, результаты и SHA-256. Хеш подтверждает целостность снимка, но НЕ его подлинность на бирже. Импорт помечается как непроверенный локальный источник.",load:"Загрузить закрытые 1h свечи",loading:"Получаем историю...",loaded:"ИСТОРИЯ ПОЛУЧЕНА",marketDisclaimer:"Hyperliquid: около 500 часов публичных PERPETUAL-свечей. Binance USDⓈ-M: до 4320 часов (~180 дней) для BTCUSDT / ETHUSDT / SOLUSDT через последовательные запросы. Это НЕ spot, НЕ mark price, не одинаковые по валюте котировки и не исполнимые сделки. Без ключей или доступа к торговому боту. Пропуски и устаревшие данные отклоняются; биржа может быть недоступна из-за региона, CORS или ограничений API.",reader:"Читать главу об исследовательском протоколе",
  },
  en:{
    tag:"RESEARCH LAB / 009",title:"Research historical data. Do not mistake tests for proof.",
    desc:"Import your own CSV of historical closes, or use the synthetic demo. Imported observations are validated locally and are never sent to our server.",
    drop:"Choose CSV · timestamp,close",format:"UTC YYYY-MM-DD or ISO ending Z · 140–5000 rows · up to 2 MB",demo:"Synthetic example",
    reset:"Restore demo",fee:"One-way fee · bps",status:"DATA SOURCE",folds:"Rolling holdout folds",
    rows:"Observations",selected:"SMA settings selected in training",oos:"Holdout result after fees",
    baseline:"Matched Buy & Hold",stress:"Stress: doubled fee",beats:"Checks beating buy & hold",
    train:"TRAIN: 90 OBSERVATIONS",test:"NEXT TEST: 30 OBSERVATIONS",details:"Holdout folds and frozen selections",
    fold:"Fold",period:"Test period (UTC)",window:"SMA",net:"SMA OOS",hold:"Buy & Hold",twice:"2× fees",
    conclusion:"NOT VALIDATED",reason:"Retrospective walk-forward demonstration for one predefined rule family. Training winners do not establish transferable alpha. Retuning parameters, files or fees after viewing OOS consumes the independence of the test.",
    caveat:"Uploaded CSV prices are not independently authenticated. The signal for [t,t+1] uses closes through t−1 only, but assumes exact hypothetical close[t] execution. This omits live bid/ask, funding, market impact and venue rules. Doubled-fee stress checks only one type of sensitivity. No multiple-testing-adjusted statistical significance or market-regime validation is claimed.",
    error:"Input error",privacy:"All CSV processing happens in your browser, with no server storage.",market:"REAL EXCHANGE HISTORY · READ ONLY",provider:"Venue",capsule:"Export reproducible local capsule",replay:"Replay saved research capsule",capsuleWarning:"The file includes closes, settings, results and SHA-256. The hash verifies file integrity, NOT original exchange authenticity. Imported capsules become unverified local datasets.",load:"Load closed 1h candles",loading:"Reading history...",loaded:"VENUE HISTORY LOADED",marketDisclaimer:"Hyperliquid: ~500 public 1h perpetual bars. Binance USDⓈ-M: up to 4320 hourly bars (~180 days) for BTCUSDT / ETHUSDT / SOLUSDT through sequential public requests. NOT spot, mark price, equivalent quote currencies or guaranteed fills. No keys, accounts or trading bot. Gaps/staleness fail closed; regional restrictions, rate limits and CORS may block access.",reader:"Read the research protocol chapter",
  },
  hy:{
    tag:"RESEARCH LAB / 009",title:"Պատմական տվյալներ. փորձարկումը դեռ ապացույց չէ",
    desc:"Ներբեռնի՛ր քո CSV-ն պատմական փակման գներով կամ օգտագործի՛ր սինթետիկ օրինակը։ Ֆայլը մշակվում է տեղում և սերվեր չի ուղարկվում։",
    drop:"Ընտրել CSV · timestamp,close",format:"UTC YYYY-MM-DD կամ ISO Z վերջավորությամբ · 140–5000 տող · մինչև 2 ՄԲ",demo:"Սինթետիկ օրինակ",
    reset:"Վերադարձնել օրինակը",fee:"Միակողմանի վճար · bps",status:"ՏՎՅԱԼՆԵՐԻ ԱՂԲՅՈՒՐ",folds:"Հաջորդական փորձարկումներ",
    rows:"Դիտարկումներ",selected:"Ուսումնական ընտրված SMA",oos:"Միացված OOS արդյունք",
    baseline:"Նույն շրջանի Buy & Hold",stress:"Սթրես. կրկնակի վճար",beats:"Benchmark-ը գերազանցած փուլեր",
    train:"ՈՒՍՈՒՑՈՒՄ՝ 90 ԲԱՐ",test:"ՍՏՈՒԳՈՒՄ՝ 30 ԲԱՐ",details:"Անկախ փուլերի արդյունքներ",
    fold:"Փուլ",period:"Ստուգման շրջանը (UTC)",window:"SMA",net:"SMA OOS",hold:"Buy & Hold",twice:"2× վճար",
    conclusion:"ԱՊԱՑՈՒՑՎԱԾ ՉԷ",reason:"Սա հետադարձ walk-forward ուսումնական փորձ է։ Ուսուցման լավագույն պարամետրը չի երաշխավորում ապագա արդյունք։ OOS արդյունքը տեսնելուց հետո պարամետրերը փոփոխելը թուլացնում է անկախ ստուգումը։",
    caveat:"CSV տվյալների շուկայական իսկությունը չի ստուգվում։ [t,t+1] ազդանշանը օգտագործում է միայն մինչև t−1 փակման գները, բայց պայմանական կատարումը ենթադրում է ճշգրիտ close[t] գին։ Իրական spread, funding, շուկայական ազդեցություն և բորսայի պայմանները բացակայում են։ Վիճակագրական նշանակությունը կամ շուկայական ռեժիմի ճիշտ գնահատումը հաստատված չէ։",
    error:"Տվյալների սխալ",privacy:"CSV-ն մշակվում է միայն բրաուզերում։",market:"ԻՐԱԿԱՆ ԲՈՐՍԱՅԻՆ ՊԱՏՄՈՒԹՅՈՒՆ · ՄԻԱՅՆ ԸՆԹԵՐՑՈՒՄ",provider:"Բորսա",capsule:"Պահպանել ստուգվող տեղական փաթեթը",replay:"Բացել պահպանված հետազոտությունը",capsuleWarning:"Ֆայլում կան գներ, պարամետրեր, արդյունքներ և SHA-256։ Հեշը ստուգում է ֆայլի ամբողջականությունը, բայց ոչ բորսայի աղբյուրի իսկությունը։ Ներմուծված տվյալները չստուգված են։",load:"Բեռնել ավարտված 1h մոմերը",loading:"Ստանում ենք պատմությունը...",loaded:"ԲՈՐՍԱՅԻՆ ՏՎՅԱԼՆԵՐԸ ՍՏԱՑՎԵԼ ԵՆ",marketDisclaimer:"Hyperliquid՝ մոտ 500 հանրային 1h perpetual մոմ։ Binance USDⓈ-M՝ մինչև 4320 ժամ (~180 օր) BTCUSDT / ETHUSDT / SOLUSDT։ Ոչ spot կամ mark price, տարբեր գնանշման արժույթներ և ոչ իրական կատարում։ Առանց բանալիների, պատվերների կամ հաշիվների։ Տարածաշրջանային սահմանափակումները, CORS-ը և API-ի սխալները հնարավոր են։",reader:"Կարդալ հետազոտական կանոնների գլուխը",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;
const fmt=(x:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(x);
const pct=(x:number)=>(x>0?"+":"")+fmt(x)+"%";
function Stat({label,value,hot}:{label:string;value:string;hot?:boolean}){
  return <div className="min-w-0 rounded-xl border border-white/10 bg-[#0b0d10] p-3 sm:p-4">
    <div className="min-h-9 text-[11px] leading-5 text-white/50">{label}</div>
    <div className={`mt-2 break-all font-mono text-xl font-semibold ${hot?"text-[#d58fa5]":"text-white"}`}>{value}</div>
  </div>;
}
export function AcademyResearchLab({language}:{language:AcademyLanguage}){
  const t=L[language], [series,setSeries]=useState<CsvSeries>(syntheticDemo);
  const [fee,setFee]=useState(10),[error,setError]=useState("");
  const [venue,setVenue]=useState<"hyperliquid"|"binance">("hyperliquid");
  const [coin,setCoin]=useState<AcademyVenueCoin>("BTC");
  const [loadingMarket,setLoadingMarket]=useState(false);
  const [marketError,setMarketError]=useState("");
  const requestEpoch=useRef(0);
  const pendingNetwork=useRef<AbortController|null>(null);
  const [capsuleError,setCapsuleError]=useState("");
  useEffect(()=>()=>{requestEpoch.current++;pendingNetwork.current?.abort();},[]);
  const venueMetadata=series.kind==="venue" ? series as VenueResearchSeries : null;
  const cancelPending=()=>{requestEpoch.current++;pendingNetwork.current?.abort();pendingNetwork.current=null;setLoadingMarket(false);};
  const loadPublicMarket=async()=>{
    cancelPending();
    const epoch=++requestEpoch.current;
    const controller=new AbortController();
    pendingNetwork.current=controller;
    setLoadingMarket(true);setMarketError("");setError("");setCapsuleError("");
    try{
      const history=venue==="binance"
        ?await fetchBinanceAcademyHistory(coin,controller.signal)
        :await fetchAcademyPublicHistory(coin);
      if(epoch!==requestEpoch.current)return;
      setSeries(history);
    }catch(e){
      if(epoch!==requestEpoch.current)return;
      setMarketError(e instanceof Error?e.message:"Public feed is unavailable");
    }finally{
      if(epoch===requestEpoch.current){pendingNetwork.current=null;setLoadingMarket(false);}
    }
  };
  const exportCapsule=async()=>{
    setCapsuleError("");
    try{
      const capsule=await createResearchCapsule(series,fee);
      const content=JSON.stringify(capsule,null,2);
      const url=URL.createObjectURL(new Blob([content],{type:"application/json"}));
      const link=document.createElement("a");
      link.href=url;link.download="veto-research-"+series.kind+"-"+new Date().toISOString().slice(0,10)+".json";
      document.body.appendChild(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1500);
    }catch(e){setCapsuleError(e instanceof Error?e.message:"Export error");}
  };
  const importCapsule=async(e:React.ChangeEvent<HTMLInputElement>)=>{
    const file=e.currentTarget.files?.[0];e.currentTarget.value="";
    if(!file)return;
    cancelPending();const epoch=++requestEpoch.current;
    setCapsuleError("");setError("");setMarketError("");
    if(file.size>550_000){setCapsuleError("Capsule exceeds 550KB");return;}
    try{
      const replay=await validateResearchCapsule(await file.text());
      if(epoch!==requestEpoch.current)return;
      setSeries(replay.series);setFee(replay.feeBps);
    }catch(err){if(epoch===requestEpoch.current)setCapsuleError(err instanceof Error?err.message:"Invalid capsule");}
  };
  const r=useMemo(()=>runWalkForwardResearch(series,fee),[series,fee]);
  const onFile=async(e:React.ChangeEvent<HTMLInputElement>)=>{
    cancelPending();const epoch=++requestEpoch.current;
    setMarketError("");setCapsuleError("");
    const file=e.currentTarget.files?.[0];e.currentTarget.value="";
    if(!file)return;
    if(file.size>2_000_000){setError("File exceeds 2 MB");return;}
    try{const parsed=readCloseCsv(await file.text());if(epoch!==requestEpoch.current)return;setSeries(parsed);setError("");}
    catch(err){if(epoch===requestEpoch.current)setError(err instanceof Error?err.message:"Invalid CSV");}
  };
  return <section id="research-lab" className="mt-16 min-w-0 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.16em] text-[#a95270]"><Activity className="size-4"/>{t.tag}</div>
    <h2 className="mt-4 max-w-5xl break-words text-3xl font-black tracking-[-.05em] sm:text-5xl">{t.title}</h2>
    <AcademyLabIntro lab="research" language={language} details={t.desc}/>
    <div className="mt-8 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
      <div className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7">
        <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.15em] text-[#d58fa5]"><Database className="size-4"/>{t.status}</div>
        <div className="break-words rounded-xl border border-white/15 bg-[#090a0c] p-4 font-mono text-xs leading-6 text-white/75">{series.label}<div className="mt-2 text-white/40">{r.firstDate} → {r.lastDate}</div></div>
        <div className="rounded-xl border border-[#a95270]/25 bg-[#a95270]/[.045] p-4">
          <div className="mb-3 text-[10px] font-bold uppercase tracking-[.13em] text-[#d58fa5]">{t.market}</div>
          <div role="group" aria-label={t.provider} className="mb-3 grid grid-cols-2 gap-2">
            {(["hyperliquid","binance"] as const).map(value=><button type="button" key={value} disabled={loadingMarket} aria-pressed={venue===value}
              onClick={()=>{cancelPending();setVenue(value);setMarketError("");}}
              className={`min-h-12 min-w-0 break-words rounded-lg border p-2 text-xs font-bold transition ${venue===value?"border-[#a95270] bg-[#a95270]/[.13] text-white":"border-white/15 text-white/55"}`}>{value==="hyperliquid"?"Hyperliquid":"Binance USDⓈ-M"}</button>)}
          </div>
          <div role="group" aria-label="Public BTC ETH SOL perpetual market" className="grid grid-cols-3 gap-2">
            {EDUCATION_VENUE_COINS.map(value=><button key={value} type="button" aria-pressed={coin===value} disabled={loadingMarket}
              onClick={()=>{cancelPending();setCoin(value);setMarketError("");}}
              className={`min-h-11 min-w-0 rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${coin===value?"border-[#a95270] bg-[#a95270]/[.13] text-white":"border-white/15 text-white/55 hover:border-[#a95270]/50"}`}>{value}</button>)}
          </div>
          <button type="button" onClick={loadPublicMarket} disabled={loadingMarket}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#cb92a5] px-3 py-3 text-center text-xs font-bold text-[#1b0704] transition hover:bg-[#dfb3c1] disabled:cursor-wait disabled:opacity-60">
            <Database className="size-4"/>{loadingMarket?t.loading:t.load}
          </button>
          {venueMetadata&&<p className="mt-3 break-words font-mono text-[11px] leading-5 text-white/65">{t.loaded}: {venueMetadata.instrument} · {venueMetadata.bars} bars · {new Date(venueMetadata.lastClosedAt).toISOString().slice(0,16)} UTC</p>}
          {marketError&&<p role="alert" className="mt-3 break-words rounded-lg border border-[#a95270]/40 p-3 text-xs leading-5 text-[#e7adbd]">{t.error}: {marketError}</p>}
          <AcademyLabMore language={language} text={t.marketDisclaimer}/>
        </div>
        <label className="flex min-h-[60px] min-w-0 cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-[#a95270]/60 bg-[#a95270]/[.08] px-4 py-3 text-center text-xs font-bold text-white transition hover:bg-[#a95270]/[.16]">
          <FileUp className="size-5 shrink-0 text-[#d58fa5]"/>{t.drop}
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only"/>
        </label>
        <p className="text-[11px] leading-6 text-white/45">{t.format}</p>
        {error&&<p role="alert" className="rounded-xl border border-[#a95270]/40 bg-[#a95270]/10 px-3 py-3 text-xs text-[#e7adbd]">{t.error}: {error}</p>}
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/65 hover:bg-white/5"
          onClick={()=>{cancelPending();setMarketError("");setCapsuleError("");setSeries(syntheticDemo());setError("");}}><RotateCcw className="size-4"/>{t.reset}</button>
        <label className="block rounded-xl border border-white/10 bg-[#0b0c0f] p-4">
          <span className="flex items-center justify-between gap-3 text-xs text-white/70">{t.fee}<b className="font-mono text-white">{fee}</b></span>
          <input type="range" min="0" max="100" step="5" value={fee} onChange={e=>setFee(Number(e.target.value))} aria-label={t.fee}
            className="mt-3 h-9 w-full accent-[#a95270]"/>
        </label>
        <div className="rounded-xl border border-white/10 bg-[#080a0c] p-3 sm:p-4">
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
            <button type="button" onClick={exportCapsule}
              className="min-h-12 rounded-lg border border-[#a95270]/40 bg-[#a95270]/[.09] px-3 py-3 text-xs font-semibold text-white hover:bg-[#a95270]/[.17]">{t.capsule}</button>
            <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-white/15 px-3 py-3 text-center text-xs font-semibold text-white/70 hover:bg-white/5">
              {t.replay}<input type="file" accept=".json,application/json" className="sr-only" onChange={importCapsule}/>
            </label>
          </div>
          {capsuleError&&<p role="alert" className="mt-3 text-xs leading-6 text-[#e7adbd]">{capsuleError}</p>}
          <AcademyLabMore language={language} text={t.capsuleWarning}/>
        </div>
        <p className="text-xs leading-6 text-white/45">{t.privacy}</p>
      </div>
      <div className="min-w-0 rounded-2xl border border-[#a95270]/20 bg-[radial-gradient(circle_at_100%_0%,rgba(169,82,112,.10),transparent_55%),#0b0d10] p-3 min-[380px]:p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold tracking-[.14em] text-[#d58fa5]"><span>WALK-FORWARD / ROLLING</span><span className="rounded-full border border-[#a95270]/40 px-3 py-2">{t.conclusion}</span></div>
        <p className="mt-3 text-[11px] leading-6 text-white/45">{t.train} → {t.test}</p>
        <div className="mt-6 grid min-w-0 grid-cols-2 gap-3 min-[560px]:grid-cols-3">
          <Stat label={t.rows} value={String(r.rows)}/>
          <Stat label={t.folds} value={String(r.folds.length)}/>
          <Stat label={t.selected} value={r.distinctWinners.map(w=>"SMA "+w).join(" / ")}/>
          <Stat label={t.oos} value={pct(r.linkedOosReturnPct)} hot/>
          <Stat label={t.baseline} value={pct(r.linkedBenchmarkReturnPct)}/>
          <Stat label={t.stress} value={pct(r.linkedDoubleFeeReturnPct)} hot/>
          <Stat label={t.beats} value={r.oosBeatsBaselineCount+" / "+r.folds.length}/>
        </div>
        <AcademyResearchMeaning language={language} netReturnPct={r.linkedOosReturnPct}
          benchmarkReturnPct={r.linkedBenchmarkReturnPct} folds={r.folds.length}
          source={series.kind==="synthetic"?"synthetic":series.kind==="venue"?"venue":"local"}/>
        <AcademyLabMore language={language} text={t.reason}/>
      </div>
    </div>
    <details className="veto-academy-research-folds mt-5 min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[.025]">
      <summary><span><strong>{t.details}</strong><small>{r.folds.length} · {t.folds}</small></span><ChevronDown size={17}/></summary>
      <div className="grid min-w-0 gap-3 p-3 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
        {r.folds.map(f=><div key={f.number} className="min-w-0 rounded-xl border border-white/10 bg-[#0c0e11] p-4">
          <div className="flex justify-between gap-3 text-[10px] font-bold tracking-[.09em] text-[#d58fa5]"><span>{t.fold} {f.number}</span><span>SMA {f.selectedWindow}</span></div>
          <div className="mt-3 break-words font-mono text-[11px] text-white/50">{f.testStartUtc} → {f.testEndUtc}</div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 min-[480px]:grid-cols-3">
            <div className="min-w-0"><div className="text-[10px] text-white/45">{t.net}</div><div className="mt-1 break-all font-mono text-sm font-bold text-[#d58fa5]">{pct(f.testGainPct)}</div></div>
            <div className="min-w-0"><div className="text-[10px] text-white/45">{t.hold}</div><div className="mt-1 break-all font-mono text-sm font-semibold">{pct(f.baselineGainPct)}</div></div>
            <div className="min-w-0"><div className="text-[10px] text-white/45">{t.twice}</div><div className="mt-1 break-all font-mono text-sm font-semibold">{pct(f.stressDoubleFeePct)}</div></div>
          </div>
        </div>)}
      </div>
    </details>
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-6 text-white/55"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#d58fa5]"/><AcademyLabMore language={language} text={t.caveat}/></div>
    <AcademyResearchPractice
      key={`${series.kind}:${r.rows}:${r.firstDate}:${r.lastDate}:${r.linkedOosReturnPct}:${r.linkedBenchmarkReturnPct}:${fee}`}
      language={language} netReturnPct={r.linkedOosReturnPct} benchmarkReturnPct={r.linkedBenchmarkReturnPct}
      sourceKind={series.kind}/>
    <a href="/academy/book#chapter-28" className="mt-5 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[#d58fa5] hover:text-white"><BookOpen className="size-4"/>{t.reader}<ArrowRight className="size-4"/></a>
  </section>;
}
