import {createFileRoute,Link} from "@tanstack/react-router";
import {useMemo,useState} from "react";
import {Activity,ArrowLeft,ArrowRight,BarChart3,Beaker,BookOpen,Download,FlaskConical,Play,RefreshCw,ShieldAlert,Swords,Trophy} from "lucide-react";
import {PublicNav} from "@/components/public/public-nav";
import {ArenaAnalytics} from "@/components/academy/arena-analytics";
import {ArenaEvidenceStrip} from "@/components/academy/arena-evidence-strip";
import {FrontierBridge} from "@/components/academy/frontier-bridge";
import {useAcademyLanguage,ACADEMY_LANGUAGES,type AcademyLanguage} from "@/lib/academy-language";
import {fetchAcademyPublicHistory} from "@/data/market/academy-public-history";
import {EDUCATION_VENUE_COINS,type AcademyVenueCoin} from "@/domain/education/market-history-normalization";
import {syntheticReplayBars} from "@/domain/education/paper-replay";
import {ARENA_STRATEGIES,advanceArena,arenaResults,arenaSnapshot,createArena,type ArenaState,type ArenaStrategy} from "@/domain/education/paper-arena";

export const Route=createFileRoute("/research-arena")({
  head:()=>({meta:[
    {title:"VETO Research Arena — Paper Trading Laboratory"},
    {name:"description",content:"Five synchronized virtual models tested on the same historical market candles with realistic cost assumptions and explicit scientific limitations."},
  ]}),
  component:ResearchArena,
});

const TXT={
  ru:{
    back:"PAPER LAB",kicker:"MARGARYAN LABS / EXPERIMENTAL MARKETS 013",
    title:"RESEARCH",titleSecond:"ARENA.",
    deck:"ПЯТЬ МОДЕЛЕЙ. ОДИН РЫНОК. ОДИНАКОВЫЙ КАПИТАЛ.",
    intro:"Исследовательский турнир: стратегии получают одинаковую историю, комиссии и стартовый виртуальный капитал. Сравниваем реальные расчёты модельных сделок, а не обещания.",
    historical:"ИСТОРИЧЕСКИЙ РЕПЛЕЙ · НЕ LIVE",
    demo:"СИНТЕТИЧЕСКИЕ ДАННЫЕ",
    live:"ПУБЛИЧНАЯ ИСТОРИЯ БИРЖИ · НЕ ФОРВАРД",
    leaderboard:"ЛАБОРАТОРНЫЙ РЕЙТИНГ",headline:"Лучший результат — ещё не доказанная стратегия",
    chart:"ЭВОЛЮЦИЯ ВИРТУАЛЬНОГО КАПИТАЛА",chartNote:"Каждая линия — независимый виртуальный счёт. Правило видит только уже открытые свечи. Заполнение на следующем закрытии.",
    first:"Старт",latest:"Текущий шаг",progress:"ХОД ЭКСПЕРИМЕНТА",remaining:"Осталось свечей",
    startCapital:"ВИРТУАЛЬНЫЙ СТАРТ",reset:"Заново / зафиксировать параметры",
    buy:"Цена наблюдения",costs:"ИЗДЕРЖКИ НА СТОРОНУ",fee:"Комиссия (bps)",slip:"Проскальзывание (bps)",
    source:"ИСТОЧНИК",asset:"АКТИВ",load:"Загрузить историю BTC / ETH / SOL",loading:"Проверяем свечи...",
    demoButton:"Взять синтетическую историю",simulation:"ПРОВЕСТИ ЭКСПЕРИМЕНТ",step:"1 свеча",run20:"20 свечей",run100:"100 свечей",
    result:"Виртуальный результат",drawdown:"Макс. просадка",fees:"Сумма комиссий",fills:"Исполнения",realized:"Закрытые сделки",
    rank:"ПОЗИЦИЯ",counter:"ПРОТИВ КЭШ",relative:"ПРОТИВ BUY & HOLD",compare:"СРАВНИВАЕМЫЕ ГИПОТЕЗЫ",
    na:"Н/Д",success:"Впереди по наблюдаемой доходности",none:"Пока недостаточно пройденных свечей",
    export:"Скачать протокол JSON",method:"НАУЧНАЯ ЧЕСТНОСТЬ",notes:"Важное ограничение: рейтинг сортируется по доходности только на просмотренной истории. Это не независимый эксперимент, не подтверждённое альфа-преимущество и не форвардный paper trading. Есть только LONG без плеча; нет стакана, funding, bid/ask, задержек и очередей заявок. Успех победителя может быть случайностью или подгонкой.",
    forward:"Forward Paper · ожидает запуска",
    frontier:"Исследования Financial Frontier",paper:"Ручной Paper Lab",evidence:"ПРОТОКОЛ ИССЛЕДОВАНИЯ · НЕ ДЛЯ ТОРГОВЛИ",
    m_sma:"Инерция SMA 8/21",m_breakout:"Пробой 20 свечей",m_reversion:"Возврат к среднему",m_hold:"Покупка и удержание",m_cash:"Контроль: наличные",
    d_sma:"Движение продолжается, когда короткая средняя обходит длинную.",
    d_breakout:"Выход выше предыдущего диапазона даёт продолжение движения.",
    d_reversion:"Отклонение ниже средней иногда компенсируется отскоком.",
    d_hold:"Пассивная экспозиция без тактических решений.",
    d_cash:"Нулевой риск цены — контрольная группа.",
    modelDisclaimer:"ДЕМОНСТРАЦИОННОЕ ПРАВИЛО · НЕ ПОДТВЕРЖДЕНО FRONTIER",
    loaded:"Данные получены. Это исторические закрытия; не цены гарантированного исполнения.",
    end:"Достигнут конец исторической выборки.",repo:"Все результаты хранятся только на этой странице; обновление сбрасывает эксперимент.",
  },
  en:{
    back:"PAPER LAB",kicker:"MARGARYAN LABS / EXPERIMENTAL MARKETS 013",
    title:"RESEARCH",titleSecond:"ARENA.",
    deck:"FIVE MODELS. ONE MARKET. EQUAL CAPITAL.",
    intro:"A controlled strategy contest: identical historical candles, costs and starting virtual capital. Test hypothetical execution arithmetic instead of promises.",
    historical:"HISTORICAL REPLAY · NOT LIVE",
    demo:"SYNTHETIC OBSERVATIONS",
    live:"PUBLIC EXCHANGE HISTORY · NOT FORWARD",
    leaderboard:"LABORATORY SCOREBOARD",headline:"Best observed result is not a validated edge",
    chart:"VIRTUAL EQUITY EVOLUTION",chartNote:"Every line is an independent virtual account. Rule sees revealed closes only. Simulated fill follows at the next candle close.",
    first:"Start",latest:"Current step",progress:"EXPERIMENT PROGRESS",remaining:"Bars left",
    startCapital:"VIRTUAL STARTING CAPITAL",reset:"Reset / lock inputs",
    buy:"Observed price",costs:"PER-SIDE EXECUTION COSTS",fee:"Fee (bps)",slip:"Slippage (bps)",
    source:"SOURCE",asset:"ASSET",load:"Load BTC / ETH / SOL history",loading:"Validating candles...",
    demoButton:"Use synthetic data",simulation:"RUN EXPERIMENT",step:"1 bar",run20:"20 bars",run100:"100 bars",
    result:"Virtual return",drawdown:"Max drawdown",fees:"Fees paid",fills:"Fills",realized:"Closed exits",
    rank:"RANK",counter:"VS CASH",relative:"VS BUY & HOLD",compare:"COMPARATIVE HYPOTHESES",
    na:"N/A",success:"Leads observed virtual returns",none:"Advance the experiment to see results",
    export:"Download protocol JSON",method:"EVIDENCE FIRST",notes:"Ranking is only on observed historical returns. Not an independent test, validated alpha or forward paper trading. Long-only, no leverage; order book, funding, bid/ask, latency and queue priority are not modeled. Leading outcomes can be selection bias or chance.",
    forward:"Forward Paper · standby",
    frontier:"Financial Frontier research",paper:"Manual Paper Lab",evidence:"EXPERIMENTAL RESEARCH ONLY · NO TRADE AUTHORITY",
    m_sma:"SMA 8/21 momentum",m_breakout:"20-bar breakout",m_reversion:"Mean reversion",m_hold:"Buy and hold",m_cash:"Cash control",
    d_sma:"Momentum persists when fast moving average rises above slow average.",
    d_breakout:"A move beyond the prior range may continue.",
    d_reversion:"Large deviation below a moving average may mean-revert.",
    d_hold:"Passive exposure without timing rules.",
    d_cash:"Zero price risk control condition.",
    modelDisclaimer:"DEMO RULE · NOT A FRONTIER-VALIDATED HYPOTHESIS",
    loaded:"History loaded. These retrospective closes are not guaranteed fill prices.",
    end:"Reached the end of historical sample.",repo:"Local-only results. Reloading this page resets the experiment.",
  },
  hy:{
    back:"PAPER LAB",kicker:"MARGARYAN LABS / EXPERIMENTAL MARKETS 013",
    title:"RESEARCH",titleSecond:"ARENA.",
    deck:"ՀԻՆԳ ՄՈԴԵԼ։ ՄԵԿ ՇՈՒԿԱ։ ՆՈՒՅՆ ԿԱՊԻՏԱԼ։",
    intro:"Փորձարարական մրցույթ՝ նույն պատմական մոմերը, ծախսերը և մեկնարկային վիրտուալ կապիտալը։ Համեմատում ենք պայմանական գործարքների հաշվարկները։",
    historical:"ՊԱՏՄԱԿԱՆ REPLAY · ՈՉ LIVE",
    demo:"ՍԻՆԹԵՏԻԿ ԴԻՏԱՐԿՈՒՄՆԵՐ",
    live:"ԲՈՐՍԱՅԻ ՀՐԱՊԱՐԱԿԱՅԻՆ ՊԱՏՄՈՒԹՅՈՒՆ · ՈՉ FORWARD",
    leaderboard:"ԼԱԲՈՐԱՏՈՐ ԱՂՅՈՒՍԱԿ",headline:"Լավագույն արդյունքը ապացուցված առավելություն չէ",
    chart:"ՎԻՐՏՈՒԱԼ ԿԱՊԻՏԱԼԻ ԴԻՆԱՄԻԿԱՆ",chartNote:"Յուրաքանչյուր գիծ առանձին վիրտուալ հաշիվ է։ Կանոնը տեսնում է միայն արդեն բացված մոմերը։",
    first:"Սկիզբ",latest:"Ընթացիկ քայլ",progress:"ՓՈՐՁԱՐԿՄԱՆ ԸՆԹԱՑՔ",remaining:"Մնաց",
    startCapital:"ՍԿԶԲՆԱԿԱՆ ՎԻՐՏՈՒԱԼ ԿԱՊԻՏԱԼ",reset:"Վերսկսել / ամրագրել",
    buy:"Դիտարկված գին",costs:"ԿԱՏԱՐՄԱՆ ԾԱԽՍԵՐ",fee:"Վճար (bps)",slip:"Սահք (bps)",
    source:"ԱՂԲՅՈՒՐ",asset:"ԱԿՏԻՎ",load:"Բեռնել BTC / ETH / SOL պատմությունը",loading:"Ստուգում...",
    demoButton:"Սինթետիկ տվյալներ",simulation:"ՍԿՍԵԼ ՓՈՐՁԸ",step:"1 մոմ",run20:"20 մոմ",run100:"100 մոմ",
    result:"Վիրտուալ արդյունք",drawdown:"Առավելագույն անկում",fees:"Վճարներ",fills:"Գործարքներ",realized:"Փակված դիրքեր",
    rank:"ԴԻՐՔ",counter:"ԸՆԴԴԵՄ ԿԱՆԽԻԿ",relative:"ԸՆԴԴԵՄ BUY & HOLD",compare:"ՀԱՄԵՄԱՏՎՈՂ ՎԱՐԿԱԾՆԵՐ",
    na:"Չկա",success:"Առաջատար ըստ դիտված եկամտաբերության",none:"Շարունակիր փորձը արդյունքների համար",
    export:"Արտահանել JSON",method:"ԳԻՏԱԿԱՆ ՍԱՀՄԱՆ",notes:"Դասակարգումը միայն անցյալում դիտված արդյունքներով է։ Սա անկախ ստուգում, ապացուցված առավելություն կամ forward paper trading չէ։ Միայն LONG, առանց լծակի։ Չկան order book, funding, bid/ask և իրական ուշացումներ։",
    forward:"Forward Paper · դեռ չի գործարկվել",
    frontier:"Financial Frontier հետազոտություններ",paper:"Ձեռքով Paper Lab",evidence:"ՄԻԱՅՆ ՓՈՐՁԱՐԱՐԱԿԱՆ · ՈՉ ԱՌԵՎՏՐԻ ՀԱՄԱՐ",
    m_sma:"SMA 8/21 իմպուլս",m_breakout:"20 մոմի ճեղքում",m_reversion:"Միջինի վերադարձ",m_hold:"Գնել և պահել",m_cash:"Կանխիկ՝ վերահսկիչ",
    d_sma:"Կարճ միջինի գերազանցումը երկարին կարող է ցույց տալ միտում։",
    d_breakout:"Դիապազոնի ճեղքումից հետո շարժումը կարող է շարունակվել։",
    d_reversion:"Մեծ շեղումը միջինից կարող է վերականգնվել։",
    d_hold:"Պասիվ մասնակցություն առանց որոշման կանոնի։",
    d_cash:"Առանց գնի ռիսկի վերահսկիչ խումբ։",
    modelDisclaimer:"ՈՒՍՈՒՄՆԱԿԱՆ ԿԱՆՈՆ · FRONTIER-Ը ՉԻ ՀԱՍՏԱՏԵԼ",
    loaded:"Պատմությունը բեռնված է. փակման գները երաշխավորված կատարման գներ չեն։",
    end:"Պատմական հատվածն ավարտվեց։",repo:"Արդյունքները միայն այս էջում են։ Վերբեռնումը վերսկսում է փորձը։",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

const COLORS:Record<ArenaStrategy,string>={
  sma:"#fb6356",breakout:"#f5f5f2","mean-reversion":"#86b7d8",
  "buy-hold":"#cfaf7f",cash:"#88919d",
};
const ROW_COPY:Record<ArenaStrategy,[keyof typeof TXT["ru"],keyof typeof TXT["ru"]]>={
  sma:["m_sma","d_sma"],breakout:["m_breakout","d_breakout"],
  "mean-reversion":["m_reversion","d_reversion"],
  "buy-hold":["m_hold","d_hold"],cash:["m_cash","d_cash"],
};
const usd=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const pct=(n:number)=>(n>0?"+":"")+n.toFixed(2)+"%";
const utc=(v:number)=>new Date(v).toISOString().slice(0,16).replace("T"," ")+"Z";

function ResultsGraph({state,active}:{state:ArenaState;active:ArenaStrategy}){
  const [hover,setHover]=useState<number|null>(null);
  const len=state.sessions.sma.curve.length;
  const values=ARENA_STRATEGIES.flatMap(id=>state.sessions[id].curve.map(p=>p.equityUsd));
  const low=Math.min(...values)*.995,high=Math.max(...values)*1.005;
  const w=1040,h=380,padX=26,padY=22,span=Math.max(1e-8,high-low);
  const X=(i:number)=>padX+(i/Math.max(1,len-1))*(w-padX*2);
  const Y=(v:number)=>h-padY-(v-low)/span*(h-padY*2);
  const pts=(id:ArenaStrategy)=>state.sessions[id].curve.map((p,i)=>`${X(i).toFixed(2)},${Y(p.equityUsd).toFixed(2)}`).join(" ");
  const selectedIndex=hover===null?len-1:hover;
  const selected=state.sessions[active].curve[selectedIndex];
  const onMove=(event:React.MouseEvent<SVGSVGElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect();
    setHover(Math.min(len-1,Math.max(0,Math.round(((event.clientX-rect.left)/Math.max(1,rect.width))*(len-1)))));
  };
  return <div className="relative w-full overflow-hidden rounded-xl border border-white/[.06] bg-[linear-gradient(180deg,#0e131a,#090b10)]">
    <div className="pointer-events-none absolute left-4 top-4 z-10 rounded-lg border border-white/10 bg-[#0b0e13]/90 px-3 py-2 font-mono text-xs text-white/75">
      <span className="text-white/35">{state.sessions.sma.curve.length>1?"UTC / ":"START / "}</span>{selected?utc(selected.time):"—"} <span style={{color:COLORS[active]}} className="ml-2 font-bold">{selected?usd(selected.equityUsd):"—"}</span>
    </div>
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-[260px] w-full sm:h-[390px]" preserveAspectRatio="none"
      role="img" aria-label="Historical simulated virtual equity for five strategies"
      onMouseMove={onMove} onMouseLeave={()=>setHover(null)}>
      {[0,.25,.5,.75,1].map(a=><g key={a}><line x1={padX} x2={w-padX} y1={padY+a*(h-2*padY)} y2={padY+a*(h-2*padY)} stroke="white" strokeOpacity=".09" strokeDasharray="4 8"/></g>)}
      <line x1={padX} x2={w-padX} y1={Y(state.capitalUsd)} y2={Y(state.capitalUsd)} stroke="white" strokeOpacity=".28" strokeDasharray="8 8"/>
      {ARENA_STRATEGIES.map(id=><polyline key={id} fill="none" points={pts(id)} stroke={COLORS[id]}
         strokeOpacity={id===active?1:.34} strokeWidth={id===active?3.7:1.9}
         strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
      {len>1&&<line x1={X(selectedIndex)} x2={X(selectedIndex)} y1={padY} y2={h-padY} stroke="white" strokeOpacity=".32" strokeDasharray="4 4"/>}
      {selected&&<circle cx={X(selectedIndex)} cy={Y(selected.equityUsd)} r={5.5} fill={COLORS[active]} stroke="#fff" strokeWidth="1.5"/>}
    </svg>
    <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-white/10 px-4 py-3">
      {ARENA_STRATEGIES.map(id=><div key={id} className="flex items-center gap-2 font-mono text-[10px] text-white/50"><span className="h-[3px] w-5" style={{backgroundColor:COLORS[id]}}/>{id.toUpperCase()}</div>)}
    </div>
  </div>;
}

function ArenaMetric({label,value,muted=false}:{label:string;value:string;muted?:boolean}){
  return <div className="rounded-xl border border-white/10 bg-white/[.025] p-3">
    <div className="text-[10px] uppercase tracking-[.11em] text-white/40">{label}</div>
    <div className={`mt-2 break-all font-mono text-lg font-semibold sm:text-xl ${muted?"text-white/55":"text-white"}`}>{value}</div>
  </div>;
}

function ResearchArena(){
  const {language,changeLanguage}=useAcademyLanguage(),t=TXT[language];
  const [state,setState]=useState<ArenaState>(()=>createArena(syntheticReplayBars(),1000,"SYNTHETIC / EDUCATION"));
  const [active,setActive]=useState<ArenaStrategy>("sma");
  const [budget,setBudget]=useState(1000),[fee,setFee]=useState(10),[slip,setSlip]=useState(5);
  const [coin,setCoin]=useState<AcademyVenueCoin>("BTC");
  const [loading,setLoading]=useState(false),[error,setError]=useState<string|null>(null),[notice,setNotice]=useState<string|null>(null);
  const results=useMemo(()=>arenaResults(state),[state]);
  const main=state.sessions.sma,position=main.pointer-main.startIndex;
  const total=main.bars.length-1-main.startIndex,progress=position/total*100;
  const winner=results[0]!,activeRow=results.find(row=>row.id===active)!;
  const bh=results.find(row=>row.id==="buy-hold")!;
  const nextAvailable=main.pointer<main.bars.length-1;
  const reset=(fromDemo=false)=>{
    try{
      setState(createArena(fromDemo?syntheticReplayBars():main.bars,budget,fromDemo?"SYNTHETIC / EDUCATION":state.source,{feeBps:fee,slippageBps:slip,dataStatus:fromDemo?"SYNTHETIC_DEMONSTRATION":state.dataStatus}));
      setError(null);setNotice(null);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
  };
  const run=(count:number)=>{
    try{setState(previous=>advanceArena(previous,count));setError(null);}
    catch(e){setError(e instanceof Error?e.message:String(e));}
  };
  const getMarket=async()=>{
    setLoading(true);setError(null);setNotice(null);
    try{
      const data=await fetchAcademyPublicHistory(coin);
      setState(createArena(data.rows,budget,`${data.venue} / ${coin} PERPETUAL 1H / fetched ${new Date(data.fetchedAt).toISOString()}`,
        {feeBps:fee,slippageBps:slip,dataStatus:"PUBLIC_EXCHANGE_CANDLES_UNVERIFIED"}));
      setNotice(t.loaded);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setLoading(false);}
  };
  const exportPacket=()=>{
    const packet={exportedUtc:new Date().toISOString(),...arenaSnapshot(state),riskCaveat:t.notes,sourceTrusted:false,tradeAuthority:false};
    const url=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="veto-research-arena-"+Date.now()+".json";anchor.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
  return <main className="min-h-screen min-w-0 overflow-x-clip bg-[#06080b] text-white">
    <PublicNav/>
    <div className="mx-auto w-full max-w-[1640px] px-3 pb-24 pt-5 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
        <Link to="/paper-lab" className="flex min-h-11 items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#ff6652]/45 bg-[#ff6652]/10 px-3 py-2 text-[10px] font-black tracking-[.12em] text-[#ff7664]">{t.historical}</span>
          <div className="flex rounded-xl border border-white/10 p-1">{ACADEMY_LANGUAGES.map(l=><button key={l.code} type="button" onClick={()=>changeLanguage(l.code)} aria-pressed={l.code===language} className={`min-h-9 rounded-lg px-3 text-[10px] font-bold ${l.code===language?"bg-[#ff6652] text-black":"text-white/50"}`}>{l.code.toUpperCase()}</button>)}</div>
        </div>
      </div>
      <header className="relative isolate overflow-hidden border-b border-white/10 py-12 sm:py-20">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_73%_45%,rgba(251,99,86,.13),transparent_52%)]"/>
        <div className="pointer-events-none absolute -right-10 top-6 hidden text-[220px] font-black leading-none tracking-[-.1em] text-white/[.025] xl:block">VETO.</div>
        <div className="mb-6 flex items-center gap-3 text-[10px] font-extrabold tracking-[.18em] text-[#ff7765]"><Swords className="size-4"/>{t.kicker}</div>
        <h1 className="text-[clamp(3.7rem,10vw,9rem)] font-black leading-[.79] tracking-[-.09em]">{t.title}<br/><span className="text-[#fb6356]">{t.titleSecond}</span></h1>
        <p className="mt-9 max-w-4xl text-[clamp(1.1rem,3vw,2rem)] font-black tracking-[-.045em]">{t.deck}</p>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-white/55">{t.intro}</p>
      </header>
      <ArenaEvidenceStrip state={state} language={language}/>
      <div className="mt-7 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,.65fr)]">
        <section className="min-w-0 space-y-5">
          <div className="min-w-0 rounded-2xl border border-white/10 bg-[#0a0d12] p-4 sm:p-6">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div><div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.16em] text-[#ff7664]"><Activity className="size-4"/>{t.chart}</div>
                <p className="mt-2 max-w-xl text-xs leading-5 text-white/40">{t.chartNote}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[.035] px-4 py-3 text-right">
                <div className="text-[9px] uppercase tracking-widest text-white/45">{t.buy}</div>
                <div className="mt-1 font-mono text-xl font-bold">{usd(main.bars[main.pointer]!.close)}</div>
              </div>
            </div>
            <ResultsGraph state={state} active={active}/>
            <div className="mt-5 flex flex-wrap justify-between gap-3 text-xs text-white/55">
              <span>{t.latest}: <strong className="font-mono text-white/85">{utc(main.bars[main.pointer]!.time)}</strong></span>
              <span>{t.first}: <strong className="font-mono text-white/85">{utc(main.bars[main.startIndex]!.time)}</strong></span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ArenaMetric label={t.result} value={pct(activeRow.metrics.netPct)}/>
            <ArenaMetric label={t.drawdown} value={activeRow.metrics.drawdownPct.toFixed(2)+"%"}/>
            <ArenaMetric label={t.fees} value={usd(activeRow.feesUsd)}/>
            <ArenaMetric label={t.relative} value={pct(activeRow.metrics.netPct-bh.metrics.netPct)}/>
          </div>
          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0e13]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 p-5">
              <div><div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.18em] text-[#ff7664]"><Trophy className="size-4"/>{t.leaderboard}</div><h2 className="mt-3 text-xl font-black tracking-[-.035em] sm:text-2xl">{t.headline}</h2></div>
              <button type="button" onClick={exportPacket} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-bold text-white/60 hover:bg-white/10"><Download className="size-4"/>{t.export}</button>
            </div>
            <div className="divide-y divide-white/[.06]">
              {results.map((row,index)=>{
                const selected=row.id===active,copy=ROW_COPY[row.id];
                return <button key={row.id} type="button" aria-pressed={selected} onClick={()=>setActive(row.id)}
                  className={`grid w-full min-w-0 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 text-left transition hover:bg-white/[.045] sm:grid-cols-[42px_minmax(0,1.5fr)_minmax(0,.6fr)_minmax(0,.6fr)_minmax(0,.6fr)] sm:px-5 ${selected?"bg-white/[.06]":""}`}>
                  <span className="font-mono text-xl font-black text-white/25">{String(index+1).padStart(2,"0")}</span>
                  <span className="min-w-0"><span className="flex items-center gap-2 text-sm font-bold"><span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{backgroundColor:COLORS[row.id]}}/>{t[copy[0]]}</span><span className="mt-1 block text-[11px] leading-5 text-white/40">{t[copy[1]]}</span></span>
                  <span className={`text-right font-mono text-sm font-bold sm:text-left sm:text-lg ${row.metrics.netPct>=0?"text-white":"text-[#ff8d7e]"}`}>{pct(row.metrics.netPct)}</span>
                  <span className="hidden text-xs font-mono text-white/55 sm:block">{row.metrics.drawdownPct.toFixed(2)}% DD</span>
                  <span className="hidden text-xs font-mono text-white/55 sm:block">{row.metrics.tradeCount} FILLS</span>
                </button>;
              })}
            </div>
            <div className="border-t border-white/10 bg-[#ff6652]/[.035] px-5 py-4 text-xs leading-6 text-white/50">{t.modelDisclaimer}</div>
          </section>
          <div className="rounded-2xl border border-[#ff6652]/25 bg-[#ff6652]/[.045] p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-[.12em] text-[#ff8a7a]"><ShieldAlert className="size-5"/>{t.method}</h3>
            <p className="mt-3 text-xs leading-7 text-white/65">{t.notes}</p>
          </div>
        </section>
        <aside className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-[#ff6652]/25 bg-[linear-gradient(160deg,rgba(255,91,71,.095),rgba(12,14,19,.95)_45%)] p-5">
            <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.15em] text-[#ff7664]"><Play className="size-4"/>{t.simulation}</div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-white/50">{t.progress}</span><strong className="font-mono text-xl">{position} <span className="text-sm text-white/35">/ {total}</span></strong></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#ff6652] transition-[width] duration-500" style={{width:progress+"%"}}/></div>
            <p className="mt-3 text-xs text-white/45">{t.remaining}: {total-position}</p>
            <div className="mt-5 grid grid-cols-3 gap-2">
              {[1,20,100].map(n=><button type="button" key={n} disabled={!nextAvailable} onClick={()=>run(n)} className={`min-h-12 rounded-xl border px-2 text-[11px] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-30 ${n===100?"border-[#ff6652] bg-[#ff6652] text-[#190706]":"border-white/20 bg-white/[.065] hover:bg-white/10"}`}>{n===1?t.step:n===20?t.run20:t.run100}</button>)}
            </div>
            <p className="mt-4 text-[11px] leading-6 text-white/45">{nextAvailable?t.repo:t.end}</p>
          </section>
          <section className="rounded-2xl border border-white/10 bg-white/[.025] p-5">
            <h3 className="flex items-center gap-2 text-[10px] font-bold tracking-widest text-white/65"><Beaker className="size-4 text-[#ff7664]"/>{t.source}</h3>
            <p className="mt-3 break-words rounded-lg border border-white/10 bg-[#0b0e13] p-3 text-[11px] leading-5 text-white/55">{state.source}</p>
            <div className="mt-3 text-[10px] font-bold tracking-widest text-white/40">{state.dataStatus==="SYNTHETIC_DEMONSTRATION"?t.demo:t.live}</div>
            <p className="mt-5 text-[10px] font-extrabold tracking-widest text-white/45">{t.asset}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">{EDUCATION_VENUE_COINS.map(id=><button key={id} type="button" aria-pressed={coin===id} onClick={()=>setCoin(id)}
              className={`min-h-11 rounded-xl border text-xs font-bold ${coin===id?"border-[#ff6652] bg-[#ff6652]/10":"border-white/10 text-white/60"}`}>{id}</button>)}</div>
            <button type="button" disabled={loading} onClick={()=>void getMarket()} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff6652] px-3 text-xs font-extrabold text-[#190706] disabled:opacity-50"><Activity className="size-4"/>{loading?t.loading:t.load}</button>
            <button type="button" onClick={()=>reset(true)} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/15 text-xs font-bold text-white/65 hover:bg-white/[.06]"><RefreshCw className="size-4"/>{t.demoButton}</button>
          </section>
          <section className="rounded-2xl border border-white/10 bg-white/[.025] p-5">
            <div className="text-[10px] font-extrabold tracking-widest text-white/55">{t.startCapital}</div>
            <div className="mt-3 grid grid-cols-2 gap-2">{[100,1000,10_000,1_000_000].map(x=><button type="button" key={x} onClick={()=>setBudget(x)} aria-pressed={x===budget} className={`min-h-11 rounded-xl border px-3 font-mono text-xs font-bold ${budget===x?"border-[#ff6652] bg-[#ff6652]/10":"border-white/10 text-white/55"}`}>{usd(x)}</button>)}</div>
            <div className="mt-5 text-[10px] font-bold tracking-widest text-white/50">{t.costs}</div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="text-[11px] text-white/50">{t.fee}<input type="number" min={0} max={200} step={5} value={fee} onChange={e=>setFee(Number(e.target.value))} className="mt-2 min-h-11 w-full rounded-xl border border-white/15 bg-[#0b0e13] px-3 font-mono text-sm text-white outline-none focus:border-[#ff6652]"/></label>
              <label className="text-[11px] text-white/50">{t.slip}<input type="number" min={0} max={200} step={5} value={slip} onChange={e=>setSlip(Number(e.target.value))} className="mt-2 min-h-11 w-full rounded-xl border border-white/15 bg-[#0b0e13] px-3 font-mono text-sm text-white outline-none focus:border-[#ff6652]"/></label>
            </div>
            <p className="mt-3 text-[11px] text-white/40">ACTIVE RUN: {state.capitalUsd.toLocaleString("en-US")} USD · {state.feeBps} bps fee · {state.slippageBps} bps slippage</p>
            <button type="button" onClick={()=>reset()} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 text-xs font-bold hover:bg-white/[.15]"><RefreshCw className="size-4"/>{t.reset}</button>
          </section>
          <section className="rounded-2xl border border-white/10 bg-white/[.025] p-5">
            <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-widest text-[#ff7664]"><FlaskConical className="size-4"/>{t.compare}</div>
            <div className="mt-4 rounded-xl border border-white/10 bg-[#0b0e13] px-4 py-3">
              <div className="flex items-center justify-between gap-3 text-xs"><span className="text-white/45">{t.rank}</span><strong className="font-mono">{results.findIndex(x=>x.id===active)+1} / 5</strong></div>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs"><span className="text-white/45">{t.result}</span><strong className="font-mono">{usd(activeRow.metrics.equityUsd)}</strong></div>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs"><span className="text-white/45">{t.fills}</span><strong className="font-mono">{activeRow.metrics.tradeCount}</strong></div>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs"><span className="text-white/45">{t.realized}</span><strong className="font-mono">{activeRow.closedExits}</strong></div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs"><span className="text-white/45">{t.success}</span><strong className="font-mono">{winner.id===active?"01":"—"}</strong></div>
            </div>
            <div className="mt-4 grid gap-2">
              <Link to="/forward-paper" className="flex min-h-14 items-center justify-between rounded-xl border border-[#ff6958]/35 bg-[#ff6958]/[.06] px-3 text-xs font-extrabold text-[#ff907e] hover:bg-[#ff6958]/15">{t.forward}<ArrowRight className="size-4"/></Link>
              <Link to="/paper-lab" className="flex min-h-12 items-center justify-between rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/70 hover:bg-white/10">{t.paper}<ArrowRight className="size-4"/></Link>
              <Link to="/frontier" className="flex min-h-12 items-center justify-between rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/70 hover:bg-white/10">{t.frontier}<ArrowRight className="size-4"/></Link>
            </div>
          </section>
        </aside>
      </div>
      <ArenaAnalytics state={state} active={active} language={language}/>
      <FrontierBridge language={language}/>
      {(error||notice)&&<div role="status" className={`mt-6 rounded-xl border p-4 text-xs ${error?"border-[#ff6652]/50 text-[#ff8d7e]":"border-white/10 text-white/60"}`}>{error??notice}</div>}
      <div className="mt-12 flex flex-wrap items-center gap-2 border-t border-white/10 pt-7 text-[10px] font-bold tracking-[.13em] text-white/30"><ShieldAlert className="size-4 text-[#ff6652]"/>{t.evidence} <span className="ml-auto">PROTOCOL VETO-ARENA-HISTORICAL-V02</span></div>
    </div>
  </main>;
}
