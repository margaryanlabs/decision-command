import {createFileRoute, Link} from "@tanstack/react-router";
import {useMemo,useState} from "react";
import {Activity,ArrowLeft,ArrowRight,BarChart3,BookOpen,Download,FlaskConical,PauseCircle,Play,RotateCcw,ShieldAlert,TrendingUp,Wallet} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import {PaperLabAnalytics} from "@/components/academy/paper-lab-analytics";
import {useAcademyLanguage,type AcademyLanguage,ACADEMY_LANGUAGES} from "@/lib/academy-language";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {EDUCATION_VENUE_COINS,type AcademyVenueCoin} from "@/domain/education/market-history-normalization";
import {advanceMany,advanceReplay,createPaperReplay,paperEquity,queueReplayIntent,replayMetrics,syntheticReplayBars,type ReplaySession,type ReplayStrategy} from "@/domain/education/paper-replay";

export const Route=createFileRoute("/paper-lab")({
  head:()=>({meta:[
    {title:"VETO Paper Laboratory — Historical Replay"},
    {name:"description",content:"Visual, local, cost-aware historical replay. Manual simulated orders and rule-driven experiments. Not live-forward paper trading or investment advice."},
  ]}),
  component:PaperLab,
});

const COPY={
  ru:{
    back:"В Академию",kicker:"VETO ACADEMY / EXPERIMENT 012",title:"PAPER LAB",subtitle:"ВИРТУАЛЬНЫЙ КАПИТАЛ. НАСТОЯЩАЯ ДИСЦИПЛИНА.",
    lead:"Торгуй вручную или испытывай заранее заданные правила на последовательных закрытых свечах. Будущие цены скрыты до шага. Комиссия и проскальзывание моделируются.",
    status:"ИСТОРИЧЕСКИЙ РЕПЛЕЙ · НЕ LIVE",reset:"Новый эксперимент",source:"ИСТОЧНИК",demo:"Синтетическая демонстрация",
    venue:"История биржи · PERPETUAL 1H",load:"Получить публичную историю",loading:"Загрузка...",
    sourceNote:"Свечи биржи — исторические закрытия perpetual, не исполнимые котировки. Реплей не является прямой торговлей, форвардным paper trading или подтверждением доходности.",
    capital:"СТАРТОВЫЙ ВИРТУАЛЬНЫЙ БАЛАНС",challenge:"Цель $1 000 000 — только учебный ориентир, не прогноз и не обещание.",
    equity:"Виртуальная стоимость",net:"Результат с расходами",drawdown:"Макс. просадка",hold:"Buy & Hold (без расходов)",
    chart:"ЦЕНОВАЯ ЛЕНТА / БУДУЩЕЕ СКРЫТО",played:"ПРОЙДЕНО",remaining:"Осталось свечей",next:"Следующая свеча",
    manual:"РУЧНОЙ РЕЖИМ",buy:"Поставить BUY",sell:"Поставить SELL",fraction:"Доля капитала / позиции",
    pending:"Заявка ожидает следующую свечу",manualNote:"Заявка формируется сейчас и исполняется по закрытию СЛЕДУЮЩЕЙ свечи с заданными расходами. Цена исполнения заранее неизвестна.",
    automation:"АВТОПИЛОТ / ПРАВИЛА",strategy:"Правило",sma:"SMA 8 / SMA 21",breakout:"Пробой 20 свечей",
    step:"1 свеча",run20:"20 свечей",run100:"100 свечей",autoNote:"Авто здесь — ускоренный прогон исторических баров, НЕ круглосуточный бот. Сигнал видит только уже открытые в реплее цены.",
    fills:"ЖУРНАЛ ИСПОЛНЕНИЙ",empty:"Исполнений пока нет.",time:"UTC",type:"Тип",price:"Цена",qty:"Количество",fee:"Комиссия",sourceMode:"Кем",
    manualTag:"ВРУЧНУЮ",ruleTag:"ПРАВИЛО",export:"Экспорт JSON",fees:"Комиссии",unreal:"Нереализованный P&L",
    limitation:"НАУЧНАЯ ГРАНИЦА",limits:"Это демонстрация исторического реплея с исполнением по будущему закрытию и условным проскальзыванием. Нет bid/ask, стакана, funding, задержек, частичных исполнений, ликвидаций или независимого теста. Не используйте доходность как доказанный alpha. Для настоящего форвардного paper trading нужен серверный журнал с непрерывной записью фактических наблюдений.",
    ended:"История завершена. Начни новый эксперимент.",ruleLabel:"Тестовый шаблон · не подтверждённая гипотеза Financial Frontier",
    copied:"История экспортируется только локально",start:"Старт",days:"Точка UTC",exposure:"Виртуальная экспозиция",
  },
  en:{
    back:"Back to Academy",kicker:"VETO ACADEMY / EXPERIMENT 012",title:"PAPER LAB",subtitle:"VIRTUAL CAPITAL. REAL DISCIPLINE.",
    lead:"Trade manually or test predefined rules on chronological closed candles. Future prices are hidden until you advance. Fees and slippage are modeled.",
    status:"HISTORICAL REPLAY · NOT LIVE",reset:"New experiment",source:"SOURCE",demo:"Synthetic demonstration",
    venue:"Exchange history · PERPETUAL 1H",load:"Load public history",loading:"Loading...",
    sourceNote:"Exchange candles are retrospective perpetual closes, not executable quotes. Replay is not live trading, forward paper trading or evidence of profitability.",
    capital:"STARTING VIRTUAL BALANCE",challenge:"$1,000,000 is a learning target only, not a prediction or promise.",
    equity:"Virtual equity",net:"Net P&L",drawdown:"Max drawdown",hold:"Buy & Hold (gross)",
    chart:"PRICE TAPE / FUTURE HIDDEN",played:"REVEALED",remaining:"Bars remaining",next:"Next bar",
    manual:"MANUAL ORDERS",buy:"Queue BUY",sell:"Queue SELL",fraction:"Share of cash / holding",
    pending:"Order queued for the next candle",manualNote:"Intent is formed now; simulated fill occurs at the NEXT candle close, with costs. The fill price is not known now.",
    automation:"RULE-DRIVEN REPLAY",strategy:"Rule",sma:"SMA 8 / SMA 21",breakout:"20-bar breakout",
    step:"1 bar",run20:"20 bars",run100:"100 bars",autoNote:"Auto means accelerated HISTORICAL replay, NOT a 24/7 live bot. Rules only see revealed past prices.",
    fills:"SIMULATED FILL LEDGER",empty:"No fills yet.",time:"UTC",type:"Type",price:"Price",qty:"Quantity",fee:"Fee",sourceMode:"Origin",
    manualTag:"MANUAL",ruleTag:"RULE",export:"Export JSON",fees:"Fees paid",unreal:"Unrealized P&L",
    limitation:"RESEARCH BOUNDARY",limits:"Historical replay, next-close fill assumption and hypothetical slippage. No executable bid/ask, depth, funding, latency, partial fills, liquidations or independent holdout. Performance is not validated alpha. True forward paper trading requires a continuously running server-side, timestamped observation and execution ledger.",
    ended:"End of history. Create a new experiment.",ruleLabel:"Predeclared demo template · not a validated Financial Frontier hypothesis",
    copied:"Export is local only",start:"Start",days:"UTC point",exposure:"Virtual exposure",
  },
  hy:{
    back:"Վերադառնալ Ակադեմիա",kicker:"VETO ACADEMY / EXPERIMENT 012",title:"PAPER LAB",subtitle:"ՎԻՐՏՈՒԱԼ ԿԱՊԻՏԱԼ։ ԻՐԱԿԱՆ ԿԱՐԳԱՊԱՀՈՒԹՅՈՒՆ։",
    lead:"Կատարիր պայմանական գործարքներ ձեռքով կամ փորձարկիր նախապես սահմանված կանոններ փակված մոմերով։ Ապագա գները թաքնված են մինչև հաջորդ քայլը։",
    status:"ՊԱՏՄԱԿԱՆ REPLAY · ՈՉ LIVE",reset:"Նոր փորձարկում",source:"ԱՂԲՅՈՒՐ",demo:"Սինթետիկ օրինակ",
    venue:"Բորսայի պատմություն · PERPETUAL 1H",load:"Բեռնել հանրային պատմությունը",loading:"Բեռնվում է...",
    sourceNote:"Բորսայի փակման գները պատմական են, ոչ իրական կատարելի գնանշումներ։ Սա live կամ forward paper trading չէ։",
    capital:"ՍԿԶԲՆԱԿԱՆ ՎԻՐՏՈՒԱԼ ԿԱՊԻՏԱԼ",challenge:"$1,000,000-ը միայն ուսումնական նպատակ է, ոչ խոստում։",
    equity:"Վիրտուալ կապիտալ",net:"Արդյունք ծախսերով",drawdown:"Առավելագույն անկում",hold:"Buy & Hold (առանց ծախսերի)",
    chart:"ԳՆԱՅԻՆ ԳՐԱՖԻԿ / ԱՊԱԳԱՆ ԹԱՔՆՎԱԾ Է",played:"ԲԱՑՎԱԾ",remaining:"Մնացած մոմեր",next:"Հաջորդ մոմը",
    manual:"ՁԵՌՔՈՎ ԳՈՐԾԱՐՔՆԵՐ",buy:"Դնել BUY",sell:"Դնել SELL",fraction:"Կապիտալի / դիրքի բաժինը",
    pending:"Հայտը սպասում է հաջորդ մոմին",manualNote:"Հայտը ձևավորվում է հիմա, պայմանական կատարումը՝ հաջորդ մոմի փակման գնով և ծախսերով։",
    automation:"ԿԱՆՈՆԱՅԻՆ REPLAY",strategy:"Կանոն",sma:"SMA 8 / SMA 21",breakout:"20 մոմի ճեղքում",
    step:"1 մոմ",run20:"20 մոմ",run100:"100 մոմ",autoNote:"Ավտոմատ ռեժիմը պատմական արագացված փորձարկում է, ոչ 24/7 առևտրային բոտ։",
    fills:"ՊԱՅՄԱՆԱԿԱՆ ԳՈՐԾԱՐՔՆԵՐ",empty:"Գործարքներ դեռ չկան։",time:"UTC",type:"Տեսակ",price:"Գին",qty:"Քանակ",fee:"Վճար",sourceMode:"Աղբյուր",
    manualTag:"ՁԵՌՔՈՎ",ruleTag:"ԿԱՆՈՆ",export:"Արտահանել JSON",fees:"Վճարներ",unreal:"Չիրացված P&L",
    limitation:"ԳԻՏԱԿԱՆ ՍԱՀՄԱՆՆԵՐ",limits:"Պատմական ուսումնական replay՝ պայմանական փակման գնով։ Չկան bid/ask, order book, funding, ուշացումներ, մասնակի կատարումներ կամ անկախ հաստատում։ Իրական forward paper trading-ի համար պետք է մշտապես աշխատող սերվերային մատյան։",
    ended:"Պատմությունն ավարտվել է։ Սկսիր նոր փորձ։",ruleLabel:"Ուսումնական կանոն · ոչ հաստատված Financial Frontier վարկած",
    copied:"Տվյալները արտահանվում են միայն տեղական ձևով",start:"Սկիզբ",days:"UTC",exposure:"Վիրտուալ դիրք",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

function money(n:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);}
function signed(n:number){return (n>0?"+":"")+n.toFixed(2)+"%";}
function stamp(n:number){return new Date(n).toISOString().slice(0,16).replace("T"," ")+" UTC";}
function Metric({name,value,red=false}:{name:string;value:string;red?:boolean}){
  return <div className="min-w-0 rounded-2xl border border-white/10 bg-[#0d1015]/90 p-4">
    <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-white/45">{name}</div>
    <div className={`mt-2 break-all font-mono text-xl font-bold tracking-[-.05em] sm:text-2xl ${red?"text-[#ff6652]":"text-white"}`}>{value}</div>
  </div>;
}
function Tape({s}:{s:ReplaySession}){
  const from=Math.max(0,s.pointer-99),visible=s.bars.slice(from,s.pointer+1);
  const w=960,h=340,left=22,right=18,top=18,bottom=22;
  const vals=visible.map(x=>x.close);
  const hi=Math.max(...vals)*1.003,lo=Math.min(...vals)*.997,range=Math.max(1e-9,hi-lo);
  const x=(i:number)=>left+i/(visible.length-1||1)*(w-left-right);
  const y=(v:number)=>top+(hi-v)/range*(h-top-bottom);
  const p=visible.map((v,i)=>`${x(i).toFixed(2)},${y(v.close).toFixed(2)}`).join(" ");
  const markers=s.fills.filter(f=>f.time>=visible[0]!.time && f.time<=visible[visible.length-1]!.time);
  const atTime=new Map(visible.map((r,i)=>[r.time,i]));
  return <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block h-[235px] w-full sm:h-[340px]" role="img" aria-label="Observed historical replay close-price path; future prices are not rendered">
    <defs><linearGradient id="paper-tape-fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fa624e" stopOpacity=".24"/><stop offset="1" stopColor="#fa624e" stopOpacity="0"/></linearGradient></defs>
    {[.15,.35,.55,.75,.95].map(z=><line key={z} x1={left} x2={w-right} y1={top+(h-top-bottom)*z} y2={top+(h-top-bottom)*z} stroke="#ffffff" strokeOpacity=".09" strokeDasharray="3 8"/>)}
    <polygon fill="url(#paper-tape-fill)" points={`${left},${h-bottom} ${p} ${x(visible.length-1)},${h-bottom}`}/>
    <polyline fill="none" stroke="#fa624e" strokeWidth="3" vectorEffect="non-scaling-stroke" points={p}/>
    {markers.map(f=>{const i=atTime.get(f.time);if(i===undefined)return null;const cx=x(i),cy=y(visible[i]!.close);return <g key={f.id}><circle cx={cx} cy={cy} r="9" stroke={f.side==="BUY"?"#a7e7bd":"#ffc0ae"} strokeWidth="2" fill="#101519"/><text x={cx} y={cy+3.5} textAnchor="middle" fontSize="11" fontWeight="900" fill={f.side==="BUY"?"#a7e7bd":"#ffc0ae"}>{f.side==="BUY"?"B":"S"}</text></g>;})}
    <circle cx={x(visible.length-1)} cy={y(visible[visible.length-1]!.close)} r="5" fill="white"/>
  </svg>;
}

function PaperLab(){
  const {language,changeLanguage}=useAcademyLanguage(),t=COPY[language];
  const [s,setS]=useState<ReplaySession>(()=>createPaperReplay(syntheticReplayBars(),100,"SYNTHETIC / EDUCATION"));
  const [budget,setBudget]=useState(100);
  const [coin,setCoin]=useState<AcademyVenueCoin>("BTC");
  const [fraction,setFraction]=useState(1);
  const [loading,setLoading]=useState(false);
  const [notice,setNotice]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const m=useMemo(()=>replayMetrics(s),[s]);
  const available=s.pointer<s.bars.length-1;
  const commit=(fn:()=>ReplaySession)=>{try{setS(fn());setError(null);}catch(e){setError(e instanceof Error?e.message:String(e));}};
  const reset=()=>{commit(()=>createPaperReplay(s.bars,budget,s.source,{strategy:s.strategy,feeBps:s.feeBps,slippageBps:s.slippageBps}));setNotice(null);};
  const synthetic=()=>{commit(()=>createPaperReplay(syntheticReplayBars(),budget,"SYNTHETIC / EDUCATION",{strategy:s.strategy}));setNotice(null);};
  const load=async()=>{
    setLoading(true);setError(null);
    try{
      const real=await fetchAcademyPublicHistory(coin);
      setS(createPaperReplay(real.rows,budget,`${real.venue} · ${coin} · PERPETUAL 1H · historical closes at ${new Date(real.fetchedAt).toISOString()}`,{strategy:s.strategy}));
      setNotice(`Loaded ${real.bars} completed historical bars; last close ${stamp(real.lastClosedAt)}. NOT live execution.`);
    }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setLoading(false);}
  };
  const save=()=>{
    const payload={schema:"veto.paper-lab.replay.v0.1",exportedAt:new Date().toISOString(),source:s.source,
      methodology:"Historical closed-bar replay, intent at t, synthetic full next-close fill at t+1, adverse slippage and fee. NOT forward paper.",session:s,summary:m};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="veto-paper-replay-"+Date.now()+".json";a.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),2000);setNotice(t.copied);
  };
  return <main className="min-h-screen min-w-0 overflow-x-clip bg-[#06080b] text-[#f3f3f1]">
    <PublicNav/>
    <div className="mx-auto max-w-[1600px] px-3 pb-24 pt-5 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
        <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#ff6652]/40 bg-[#ff6652]/10 px-3 py-2 text-[9px] font-extrabold tracking-[.1em] text-[#ff7964]">{t.status}</span>
          <div className="flex rounded-xl border border-white/10 bg-white/[.03] p-1">{ACADEMY_LANGUAGES.map(x=><button type="button" key={x.code} onClick={()=>changeLanguage(x.code)} aria-pressed={x.code===language} className={`min-h-9 rounded-md px-3 text-[10px] font-bold ${x.code===language?"bg-[#ff6652] text-[#170604]":"text-white/60 hover:text-white"}`}>{x.code.toUpperCase()}</button>)}</div>
        </div>
      </div>
      <header className="relative overflow-hidden border-b border-white/10 py-10 sm:py-16">
        <div className="pointer-events-none absolute right-0 top-0 hidden text-[clamp(7rem,18vw,19rem)] font-black leading-none tracking-[-.12em] text-white/[.035] lg:block">VETO.</div>
        <div className="relative max-w-4xl">
          <p className="flex items-center gap-2 text-[10px] font-bold tracking-[.25em] text-[#ff6652]"><FlaskConical className="size-4"/>{t.kicker}</p>
          <h1 className="mt-5 text-[clamp(3.5rem,10vw,8rem)] font-black leading-[.85] tracking-[-.09em]">{t.title}<span className="text-[#ff6652]">.</span></h1>
          <h2 className="mt-6 max-w-[800px] text-[clamp(1.2rem,3vw,2.3rem)] font-bold tracking-[-.05em]">{t.subtitle}</h2>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-white/55 sm:text-base">{t.lead}</p>
        </div>
      </header>
      <section className="mt-7 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(315px,.65fr)]">
        <div className="min-w-0 space-y-4">
          <div className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
            <Metric name={t.equity} value={money(m.equityUsd)}/>
            <Metric name={t.net} value={signed(m.netPct)} red={m.netPct<0}/>
            <Metric name={t.drawdown} value={m.drawdownPct.toFixed(2)+"%"} red={m.drawdownPct>10}/>
            <Metric name={t.hold} value={signed(m.rawHoldPct)}/>
          </div>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,100,80,.08),transparent_65%),#0a0d11]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4 sm:p-6">
              <div><div className="text-[10px] font-bold tracking-[.15em] text-white/50">{t.chart}</div><div className="mt-2 font-mono text-2xl font-bold">{money(s.bars[s.pointer]!.close)} <span className="text-xs text-white/35">{stamp(s.bars[s.pointer]!.time)}</span></div></div>
              <div className="flex items-center gap-2 text-xs text-white/50"><Activity className="size-4 text-[#ff6652]"/>{s.source.startsWith("SYNTHETIC")?"SYNTHETIC":"EXCHANGE HISTORY"}</div>
            </div>
            <div className="min-w-0 px-2 pt-3 sm:px-5"><Tape s={s}/></div>
            <div className="grid gap-2 border-t border-white/10 px-4 py-4 text-[11px] text-white/55 sm:grid-cols-3 sm:px-6">
              <span>{t.played}: <strong className="font-mono text-white">{s.pointer-s.startIndex} / {s.bars.length-1-s.startIndex}</strong></span>
              <span>{t.remaining}: <strong className="font-mono text-white">{s.bars.length-1-s.pointer}</strong></span>
              <span>{t.exposure}: <strong className="font-mono text-white">{money(s.quantity*s.bars[s.pointer]!.close)}</strong></span>
            </div>
          </div>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-5">
              <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-[.12em]"><Wallet className="size-4 text-[#ff6652]"/>{t.manual}</h3>
              <p className="mt-4 text-xs leading-6 text-white/50">{t.manualNote}</p>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-widest text-white/50">{t.fraction}</p>
              <div className="mt-2 grid grid-cols-3 gap-2">{([.25,.5,1] as const).map(x=><button type="button" key={x} onClick={()=>setFraction(x)} className={`min-h-11 rounded-xl border text-xs font-bold ${fraction===x?"border-[#ff6652] bg-[#ff6652]/10":"border-white/10 text-white/60"}`}>{x*100}%</button>)}</div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" disabled={!available||!!s.pending||s.cashUsd<.01} onClick={()=>commit(()=>queueReplayIntent(s,"BUY",fraction))} className="min-h-12 rounded-xl bg-[#ff6652] px-3 text-xs font-black text-[#180706] disabled:cursor-not-allowed disabled:opacity-30">{t.buy}</button>
                <button type="button" disabled={!available||!!s.pending||s.quantity<=0} onClick={()=>commit(()=>queueReplayIntent(s,"SELL",fraction))} className="min-h-12 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-30">{t.sell}</button>
              </div>
              {s.pending&&<p className="mt-3 text-xs font-semibold text-[#ff8674]">{t.pending} · {s.pending.side}</p>}
            </div>
            <div className="min-w-0 rounded-2xl border border-[#ff6652]/20 bg-[#ff6652]/[.025] p-5">
              <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-[.12em]"><TrendingUp className="size-4 text-[#ff6652]"/>{t.automation}</h3>
              <p className="mt-3 text-[10px] leading-5 text-[#ff8171]">{t.ruleLabel}</p>
              <label className="mt-3 block text-[10px] font-semibold tracking-widest text-white/50">{t.strategy}</label>
              <div className="mt-2 grid grid-cols-2 gap-2">{(["sma","breakout"] as const).map(rule=><button type="button" key={rule} onClick={()=>setS(v=>({...v,strategy:rule}))} aria-pressed={s.strategy===rule} className={`min-h-11 rounded-xl border px-2 text-[11px] font-bold ${s.strategy===rule?"border-[#ff6652] bg-[#ff6652]/15 text-white":"border-white/10 text-white/55"}`}>{rule==="sma"?t.sma:t.breakout}</button>)}</div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button type="button" disabled={!available} onClick={()=>commit(()=>advanceReplay(s,true))} className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2 text-[11px] font-bold disabled:opacity-30"><Play className="size-4"/>{t.step}</button>
                <button type="button" disabled={!available} onClick={()=>commit(()=>advanceMany(s,20,true))} className="min-h-12 rounded-xl border border-white/15 bg-white/10 px-2 text-[11px] font-bold disabled:opacity-30">{t.run20}</button>
                <button type="button" disabled={!available} onClick={()=>commit(()=>advanceMany(s,100,true))} className="min-h-12 rounded-xl border border-[#ff6652]/45 bg-[#ff6652]/15 px-2 text-[11px] font-bold disabled:opacity-30">{t.run100}</button>
              </div>
              <p className="mt-3 text-[11px] leading-5 text-white/45">{t.autoNote}</p>
            </div>
          </div>
          <PaperLabAnalytics session={s} language={language}/>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0f13]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4"><h3 className="flex items-center gap-2 text-xs font-extrabold tracking-widest"><BarChart3 className="size-4 text-[#ff6652]"/>{t.fills}</h3><button type="button" onClick={save} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-semibold text-white/70 hover:bg-white/10"><Download className="size-4"/>{t.export}</button></div>
            <div className="overflow-x-auto">{s.fills.length?<table className="w-full min-w-[650px] border-collapse text-left text-xs"><thead><tr className="border-b border-white/10 text-[10px] uppercase tracking-widest text-white/40">{[t.time,t.type,t.price,t.qty,t.fee,t.sourceMode].map(z=><th className="px-4 py-4 font-semibold" key={z}>{z}</th>)}</tr></thead><tbody>{[...s.fills].reverse().slice(0,40).map(f=><tr key={f.id} className="border-b border-white/[.06] text-white/70"><td className="whitespace-nowrap px-4 py-3 font-mono">{stamp(f.time)}</td><td className={`px-4 py-3 font-bold ${f.side==="BUY"?"text-[#91ddb0]":"text-[#ff8674]"}`}>{f.side}</td><td className="px-4 py-3 font-mono">{money(f.price)}</td><td className="px-4 py-3 font-mono">{f.quantity.toFixed(6)}</td><td className="px-4 py-3 font-mono">{money(f.feeUsd)}</td><td className="px-4 py-3">{f.provenance==="MANUAL"?t.manualTag:t.ruleTag}</td></tr>)}</tbody></table>:<div className="p-10 text-center text-sm text-white/35">{t.empty}</div>}</div>
            <div className="grid grid-cols-2 gap-3 border-t border-white/10 p-4"><Metric name={t.fees} value={money(s.feesUsd)}/><Metric name={t.unreal} value={money(m.unrealizedUsd)}/></div>
          </div>
        </div>
        <aside className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/[.025] p-5">
            <h3 className="flex items-center gap-2 text-xs font-bold tracking-widest"><FlaskConical className="size-4 text-[#ff6652]"/>{t.source}</h3>
            <div className="mt-4 rounded-xl border border-white/10 bg-[#0b0e12] px-4 py-3 text-xs leading-6 text-white/55">{s.source}</div>
            <div className="mt-4 text-[10px] font-bold uppercase tracking-widest text-white/45">{t.capital}</div>
            <div className="mt-2 grid grid-cols-2 gap-2">{[100,1000,100_000,1_000_000].map(x=><button type="button" key={x} aria-pressed={budget===x} onClick={()=>setBudget(x)} className={`min-h-11 rounded-xl border px-3 font-mono text-xs font-semibold ${budget===x?"border-[#ff6652] bg-[#ff6652]/10":"border-white/10 text-white/60"}`}>{money(x)}</button>)}</div>
            <p className="mt-3 text-xs leading-5 text-white/40">{t.challenge}</p>
            <button type="button" onClick={reset} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[.075] text-xs font-bold hover:bg-white/10"><RotateCcw className="size-4"/>{t.reset}</button>
            <button type="button" onClick={synthetic} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-xs text-white/60 hover:text-white">{t.demo}</button>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[.025] p-5">
            <div className="text-[10px] font-bold uppercase tracking-widest text-white/45">{t.venue}</div>
            <div className="mt-3 grid grid-cols-3 gap-2">{EDUCATION_VENUE_COINS.map(x=><button key={x} type="button" aria-pressed={coin===x} onClick={()=>setCoin(x)} className={`min-h-11 rounded-xl border px-2 text-xs font-bold ${coin===x?"border-[#ff6652] bg-[#ff6652]/10":"border-white/10 text-white/60"}`}>{x}</button>)}</div>
            <button type="button" disabled={loading} onClick={()=>void load()} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff6652] px-3 text-xs font-black text-[#170604] disabled:opacity-50">{loading?<PauseCircle className="size-4 animate-pulse"/>:<Activity className="size-4"/>}{loading?t.loading:t.load}</button>
            <p className="mt-3 text-[11px] leading-6 text-white/45">{t.sourceNote}</p>
          </div>
          <div className="rounded-2xl border border-[#ff6652]/25 bg-[#ff6652]/[.045] p-5">
            <h3 className="flex items-center gap-2 text-xs font-bold tracking-[.12em] text-[#ff8171]"><ShieldAlert className="size-5"/>{t.limitation}</h3>
            <p className="mt-4 text-xs leading-7 text-white/65">{t.limits}</p>
            <div className="mt-4 border-t border-white/10 pt-3 text-[11px] text-white/50">Fee: {s.feeBps} bps/side · Slippage: {s.slippageBps} bps/side · Long only · No leverage</div>
          </div>
          <Link to="/research-arena" className="group flex min-h-16 items-center justify-between rounded-2xl border border-[#ff6652]/35 bg-[#ff6652]/[.08] px-5 text-xs font-extrabold tracking-[.11em] text-[#ff8d7e] transition hover:border-[#ff6652] hover:bg-[#ff6652]/15"><span className="inline-flex items-center gap-2"><FlaskConical className="size-5"/>RESEARCH ARENA / 013</span><ArrowRight className="size-5 transition group-hover:translate-x-1"/></Link>
          <Link to="/academy/discovery" className="flex min-h-12 items-center justify-between rounded-2xl border border-white/10 px-5 text-xs font-bold text-white/60 hover:text-white"><span className="inline-flex items-center gap-2"><BookOpen className="size-4"/>DISCOVERY BENCH 011</span><ArrowRight className="size-4"/></Link>
        </aside>
      </section>
      {(notice||error||!available)&&<div role="status" className={`mt-5 rounded-xl border p-4 text-xs ${error?"border-[#ff6652]/50 text-[#ff8674]":"border-white/10 text-white/65"}`}>{error??(!available?t.ended:notice)}</div>}
      <p className="mt-8 text-center text-[10px] font-semibold uppercase tracking-[.2em] text-white/25">MARGARYAN LABS / VETO INTELLIGENCE / RESEARCH ONLY</p>
    </div>
  </main>;
}
