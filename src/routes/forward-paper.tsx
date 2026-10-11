import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useState} from "react";
import {Activity,ArrowLeft,ArrowRight,BarChart3,Clock,Database,FlaskConical,LockKeyhole,RefreshCw,ShieldAlert,TrendingDown,WifiOff} from "lucide-react";
import {Line,LineChart,Area,AreaChart,ResponsiveContainer,CartesianGrid,Tooltip,XAxis,YAxis,ReferenceLine} from "recharts";
import {PublicNav} from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import {ForwardEvidenceObservatory} from "@/components/academy/forward-evidence-observatory";
import {ForwardResearchIntelligence} from "@/components/academy/forward-research-intelligence";
import {useAcademyLanguage,ACADEMY_LANGUAGES} from "@/lib/academy-language";
import {supabase} from "@/lib/supabase";
import {
  forwardSampleFreshness,parseForwardPublicSnapshot,
  FORWARD_PUBLIC_MODELS,type ForwardPublicModelName,type ForwardPublicSnapshot,
} from "@/domain/education/forward-paper-public";

export const Route=createFileRoute("/forward-paper")({
  head:()=>({meta:[
    {title:"VETO Forward Paper — Prospective Research Monitor"},
    {name:"description",content:"Opt-in VETO forward virtual portfolios and independently logged new price observations. Research demonstration, not order execution."},
  ]}),
  component:ForwardPaper,
});

const LABELS={
  ru:{
    breadcrumb:"VETO ACADEMY",eyebrow:"MARGARYAN LABS / FORWARD RESEARCH / 014",
    headA:"FORWARD",headB:"PAPER.",deck:"ДАННЫЕ ПОСТУПАЮТ. МОДЕЛИ ПРОВЕРЯЮТСЯ. ВЫВОДЫ НЕ ПОДМЕНЯЮТСЯ.",
    summary:"Здесь отображаются исключительно новые рыночные наблюдения, записанные после регистрации эксперимента. Пять независимых виртуальных счетов и объективные контрольные модели. Историческая симуляция не выдаётся за форвард.",
    state:"РЕЖИМ",fresh:"НОВЫЕ НАБЛЮДЕНИЯ ПОСТУПАЮТ",stale:"ПОСЛЕДНИЙ МАРК УСТАРЕЛ",halt:"ИССЛЕДОВАНИЕ ОСТАНОВЛЕНО",
    idle:"ИССЛЕДОВАНИЕ ПОКА НЕ ОПУБЛИКОВАНО",idleTitle:"FORWARD PAPER НА ОЖИДАНИИ.",
    idleDetail:"Серверный код создан, но публичный эксперимент появится здесь только после проверки миграции, запуска существующего VETO worker, явной регистрации стратегии и разрешения на публикацию. Ни одного вымышленного графика.",
    error:"Пока невозможно получить подтверждённую публичную проекцию из базы. Возможные причины: эксперимент не активирован, функция чтения не установлена или сервис недоступен.",
    age:"Время последней рыночной записи",observations:"Новых наблюдений",balance:"Виртуальный счёт",
    equity:"КРИВЫЕ ФОРВАРД-КАПИТАЛА",equitySub:"Все пять моделей получают одну и ту же последовательность новых наблюдений. Линии — модельный результат после комиссии и проскальзывания.",
    drawdown:"ПРОСАДКИ ВИРТУАЛЬНОГО КАПИТАЛА",drawdownSub:"Максимальные потери от предыдущего пика виртуального счёта. Это не реальные убытки.",
    exposure:"РЫНОЧНАЯ ЭКСПОЗИЦИЯ",exposureSub:"Сколько виртуальных долларов остаётся под риском изменения цены у выбранной модели.",
    leaderboard:"ТАБЛИЦА МОДЕЛЕЙ",model:"Модель",returns:"Доходность",peak:"Просадка",fees:"Комиссии",halted:"БЛОКИРОВКА РИСКА",
    noTrade:"КОНТРОЛЬ БЕЗ ТОРГОВЛИ",noVerified:"Публичный источник VETO не подтверждён подписью биржи.",
    limitations:"КРИТИЧЕСКИЕ ОГРАНИЧЕНИЯ",limits:"Записи используют свежие канонические цены VETO, но не исполнимые биржевые котировки. Условные fills на следующем наблюдении, без стакана, funding, очереди и реальной задержки. Выбор победителя не доказывает alpha. Стратегии не торгуют реальными деньгами и не имеют торгового доступа.",
    how:"Как работает эксперимент",step1:"Регистрируем модели",step2:"Получаем новые цены",step3:"Исполняем виртуальные заявки",step4:"Обновляем графики и риски",
    openArena:"Открыть VETO Academy",footer:"EXPERIMENTAL PAPER ONLY / NO REAL ORDERS / NOT SCIENTIFICALLY VALIDATED",
    updated:"Последний источник UTC",pending:"Ожидание верификации",retry:"Повторить проверку",
    icon:"АВТОРИЗАЦИЯ: ТОЛЬКО ПУБЛИЧНЫЕ ИТОГИ",run:"Протокол",counter:"Источник",
    m_sma:"SMA 8/21",m_breakout:"Пробой",m_reversion:"Возврат к среднему",m_hold:"Buy & Hold",m_cash:"Cash Control",
  },
  en:{
    breadcrumb:"VETO ACADEMY",eyebrow:"MARGARYAN LABS / FORWARD RESEARCH / 014",
    headA:"FORWARD",headB:"PAPER.",deck:"NEW OBSERVATIONS. FROZEN RULES. NO SHORTCUTS TO EVIDENCE.",
    summary:"Only observations received after prospective experiment registration appear here. Five independent virtual accounts, including passive and cash controls. Retrospective data are never relabeled as forward.",
    state:"STATE",fresh:"FRESH OBSERVATIONS",stale:"MARKET SOURCE STALE",halt:"RESEARCH HALTED",
    idle:"NO APPROVED PUBLIC RUN",idleTitle:"FORWARD PAPER ON STANDBY.",
    idleDetail:"The backend is implemented, but a public experiment appears here only after a reviewed DB migration, opt-in existing worker startup, explicit registration, and publication approval. No fabricated graphs.",
    error:"No verified public projection can be fetched. The run may be unpublished, the read RPC undeployed, or the service unavailable.",
    age:"Last source observation",observations:"New observations",balance:"Virtual account",
    equity:"FORWARD EQUITY CURVES",equitySub:"All five models face the same new marks. Virtual outcomes include simulated fees and adverse slippage.",
    drawdown:"VIRTUAL CAPITAL DRAWDOWNS",drawdownSub:"Peak-to-current loss for each model's virtual capital. Not actual losses.",
    exposure:"MARKET EXPOSURE",exposureSub:"Virtual dollar capital exposed to the underlying market by the selected model.",
    leaderboard:"MODEL LEADERBOARD",model:"Model",returns:"Return",peak:"Drawdown",fees:"Fees",halted:"RISK HALTED",
    noTrade:"NO-TRADE CONTROL",noVerified:"VETO public source is not exchange-signed.",
    limitations:"SCIENTIFIC BOUNDARIES",limits:"Fresh VETO canonical marks are not executable exchange quotes. Fills are modeled at next observation; order book, funding, queues and real latency are absent. Winner selection does not prove alpha. Strategies cannot trade real money or gain trading permissions.",
    how:"Experimental protocol",step1:"Pre-register models",step2:"Observe new prices",step3:"Model hypothetical fills",step4:"Update risk and equity",
    openArena:"Open VETO Academy",footer:"EXPERIMENTAL PAPER ONLY / NO REAL ORDERS / NOT SCIENTIFICALLY VALIDATED",
    updated:"Last observation UTC",pending:"Awaiting verification",retry:"Retry data check",
    icon:"PERMISSIONS: PUBLIC SUMMARY ONLY",run:"Protocol",counter:"Source",
    m_sma:"SMA 8/21",m_breakout:"Breakout",m_reversion:"Mean reversion",m_hold:"Buy & Hold",m_cash:"Cash Control",
  },
  hy:{
    breadcrumb:"VETO ACADEMY",eyebrow:"MARGARYAN LABS / FORWARD RESEARCH / 014",
    headA:"FORWARD",headB:"PAPER.",deck:"ՆՈՐ ԴԻՏԱՐԿՈՒՄՆԵՐ։ ՖԻՔՍՎԱԾ ԿԱՆՈՆՆԵՐ։ ԳԻՏԱԿԱՆ ՍՏՈՒԳՈՒՄ։",
    summary:"Միայն փորձի գրանցումից հետո դիտարկված գները։ Հինգ առանձին վիրտուալ հաշիվ՝ պասիվ և կանխիկ վերահսկիչ մոդելներով։",
    state:"ՎԻՃԱԿ",fresh:"ԹԱՐՄ ԴԻՏԱՐԿՈՒՄՆԵՐ",stale:"ՇՈՒԿԱՅԻ ՏՎՅԱԼԸ ՀՆԱՑԱԾ Է",halt:"ՓՈՐՁԱՐԿՈՒՄԸ ԿԱՆԳՆԱԾ Է",
    idle:"ՀՐԱՊԱՐԱԿՎԱԾ ՓՈՐՁ ՉԿԱ",idleTitle:"FORWARD PAPER-Ը ՍՊԱՍՈՒՄ Է։",
    idleDetail:"Սերվերային կոդը պատրաստ է, սակայն տվյալները կհայտնվեն միայն միգրացիայից, worker-ի միացումից, գրանցումից և հրապարակման թույլտվությունից հետո։",
    error:"Հրապարակային արդյունքները դեռ հասանելի չեն։ Գուցե փորձը չի հրապարակվել կամ տվյալների ծառայությունը հասանելի չէ։",
    age:"Վերջին գրանցումը",observations:"Նոր դիտարկումներ",balance:"Վիրտուալ հաշիվ",
    equity:"ՖՈՐՎԱՐԴ ԿԱՊԻՏԱԼԻ ԳՐԱՖԻԿՆԵՐ",equitySub:"Հինգ մոդելն աշխատում են նոր նույն գների վրա՝ պայմանական ծախսերով։",
    drawdown:"ՎԻՐՏՈՒԱԼ ԿԱՊԻՏԱԼԻ ԱՆԿՈՒՄՆԵՐ",drawdownSub:"Առավելագույնից անկում՝ միայն վիրտուալ հաշվում։",
    exposure:"ՇՈՒԿԱՅԱԿԱՆ ԷՔՍՊՈԶԻՑԻԱ",exposureSub:"Ընտրված մոդելի վիրտուալ շուկայական ռիսկը դոլարով։",
    leaderboard:"ՄՈԴԵԼՆԵՐԻ ԱՂՅՈՒՍԱԿ",model:"Մոդել",returns:"Եկամտաբերություն",peak:"Անկում",fees:"Վճարներ",halted:"ՌԻՍԿԻ ԿԱՆԳ",
    noTrade:"ԱՌԱՆՑ ԳՈՐԾԱՐՔԻ ՎԵՐԱՀՍԿՈՒՄ",noVerified:"VETO-ի տվյալները բորսայի ստորագրությամբ չեն հաստատվում։",
    limitations:"ԳԻՏԱԿԱՆ ՍԱՀՄԱՆԱՓԱԿՈՒՄՆԵՐ",limits:"VETO-ի թարմ գները իրական կատարվող գներ չեն։ Գործարքները վիրտուալ են։ Չկան իրական order book, funding, հերթեր կամ ուշացումներ։ Արդյունքները շահույթի ապացույց չեն։",
    how:"Փորձարկման ընթացք",step1:"Գրանցել մոդելները",step2:"Դիտարկել նոր գները",step3:"Վիրտուալ կատարումներ",step4:"Թարմացնել ռիսկի գրաֆիկները",
    openArena:"Բացել VETO Academy",footer:"EXPERIMENTAL PAPER ONLY / NO REAL ORDERS / NOT SCIENTIFICALLY VALIDATED",
    updated:"Վերջին գրանցումը UTC",pending:"Սպասում է ստուգման",retry:"Կրկին ստուգել",
    icon:"ՄԻԱՅՆ ՀՐԱՊԱՐԱԿԱՅԻՆ ԱՐԴՅՈՒՆՔՆԵՐ",run:"Արձանագրություն",counter:"Աղբյուր",
    m_sma:"SMA 8/21",m_breakout:"Ճեղքում",m_reversion:"Միջինի վերադարձ",m_hold:"Buy & Hold",m_cash:"Cash Control",
  },
} as const;
const CC:Record<ForwardPublicModelName,string>={
  sma:"#fa6455",breakout:"#f0f1ef","mean-reversion":"#85b7da",
  "buy-hold":"#c9ac7b",cash:"#7a8792",
};
const FM:Record<ForwardPublicModelName,keyof typeof LABELS["ru"]>={
  sma:"m_sma",breakout:"m_breakout","mean-reversion":"m_reversion",
  "buy-hold":"m_hold",cash:"m_cash",
};
const dollar=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const signed=(n:number)=>(n>0?"+":"")+n.toFixed(2)+"%";
const tt={contentStyle:{background:"#0c1118",border:"1px solid rgba(255,255,255,.16)",borderRadius:12,fontSize:12,color:"#fff"},labelStyle:{color:"#b1b8c2"}};

function ForwardPaper(){
  const {language,changeLanguage}=useAcademyLanguage(),t=LABELS[language];
  const [state,setState]=useState<ForwardPublicSnapshot|null>(null);
  const [phase,setPhase]=useState<"LOADING"|"STANDBY"|"ERROR"|"PUBLISHED">("LOADING");
  const [active,setActive]=useState<ForwardPublicModelName>("sma");
  const [recheck,setRecheck]=useState(0);
  useEffect(()=>{
    let alive=true;
    const poll=async()=>{
      if(!supabase){if(alive){setPhase("ERROR");setState(null);}return;}
      try{
        const {data,error}=await supabase.rpc("veto_research_forward_public_snapshot");
        if(error)throw error;
        const next=data==null?null:parseForwardPublicSnapshot(data);
        if(alive){setState(next);setPhase(next?"PUBLISHED":"STANDBY");}
      }catch{
        if(alive){setPhase("ERROR");setState(null);}
      }
    };
    void poll();
    const interval=window.setInterval(()=>void poll(),60000);
    return ()=>{alive=false;window.clearInterval(interval);};
  },[recheck]);
  const measured=useMemo(()=>{
    if(!state)return null;
    const models=state.models.map(m=>{
      const last=m.equityCurve.at(-1)!;
      return {...m,last,
        returnPct:100*(last.equityUsd/state.startingEquityUsd-1),
        maxDrawdownPct:Math.max(...m.equityCurve.map(v=>v.drawdownPct)),
      };
    }).sort((a,b)=>b.returnPct-a.returnPct);
    const chart=state.models[0]!.equityCurve.map((point,i)=>{
      const row:Record<string,number|string>={index:i,time:point.time};
      for(const model of state.models){
        row[model.strategy]=100*(model.equityCurve[i]!.equityUsd/state.startingEquityUsd-1);
        row[model.strategy+"-dd"]=-model.equityCurve[i]!.drawdownPct;
        row[model.strategy+"-exposure"]=model.equityCurve[i]!.exposureUsd;
      }
      return row;
    });
    return {models,chart};
  },[state]);
  const freshness=state?forwardSampleFreshness(state.lastMarketTs):null;
  const isCurrent=phase==="PUBLISHED"&&state?.status==="ACTIVE"&&freshness?.fresh===true;
  const status=state?.status==="HALTED"?t.halt:isCurrent?t.fresh:phase==="PUBLISHED"?t.stale:t.idle;
  const activeModel=measured?.models.find(m=>m.strategy===active)??null;

  return <main className="veto-research-detail min-h-screen min-w-0 overflow-x-clip bg-[#06080b] text-white">
    <PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <div className="mx-auto w-full max-w-[1550px] px-3 pb-24 pt-5 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
        <Link to="/academy" className="flex min-h-11 items-center gap-2 text-xs font-semibold text-white/65 hover:text-white"><ArrowLeft className="size-4"/>{t.breadcrumb}</Link>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#ff6958]/35 bg-[#ff6958]/10 px-3 text-[10px] font-extrabold tracking-[.09em] text-[#ff9587]"><span className={`size-2 rounded-full ${isCurrent?"bg-[#b1cbb2]":"bg-[#ff6958]"}`}/>{status}</div>
          <div className="flex rounded-xl border border-white/10 p-1">{ACADEMY_LANGUAGES.map(l=><button key={l.code} type="button" onClick={()=>changeLanguage(l.code)} aria-pressed={l.code===language} className={`min-h-9 rounded-lg px-3 text-[10px] font-bold ${l.code===language?"bg-[#ff6958] text-black":"text-white/50"}`}>{l.code.toUpperCase()}</button>)}</div>
        </div>
      </div>
      <header className="relative overflow-hidden border-b border-white/10 pb-12 pt-14 sm:pb-16 sm:pt-20">
        <div className="pointer-events-none absolute -right-8 top-1 hidden select-none text-[250px] font-black leading-none text-white/[.024] xl:block">014</div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_82%_38%,rgba(255,90,75,.1),transparent_55%)]"/>
        <div className="relative flex items-center gap-2 text-[10px] font-black tracking-[.18em] text-[#ff8272]"><FlaskConical className="size-4"/>{t.eyebrow}</div>
        <h1 className="relative mt-7 text-[clamp(3.8rem,11vw,10rem)] font-black leading-[.77] tracking-[-.09em]">{t.headA}<br/><span className="text-[#fb6657]">{t.headB}</span></h1>
        <h2 className="relative mt-9 max-w-4xl text-[clamp(1.05rem,2.7vw,1.85rem)] font-black tracking-[-.04em]">{t.deck}</h2>
        <p className="relative mt-4 max-w-3xl text-sm leading-7 text-white/50">{t.summary}</p>
      </header>
      <div className="mt-6 grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold tracking-[.1em] text-white/45">{t.state}</p><p className="mt-3 text-xs font-bold leading-5 text-[#ff9587]">{status}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold tracking-[.1em] text-white/45">{t.observations}</p><p className="mt-3 font-mono text-xl font-semibold">{state?.observationCount.toLocaleString("en-US")??"—"}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold tracking-[.1em] text-white/45">{t.balance}</p><p className="mt-3 font-mono text-xl font-semibold">{state?dollar(state.startingEquityUsd):"—"}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold tracking-[.1em] text-white/45">{t.age}</p><p className="mt-3 break-words font-mono text-xs font-semibold leading-6">{state?new Date(state.lastMarketTs).toISOString().replace("T"," ").slice(0,19)+" UTC":"—"}</p></div>
      </div>
      {phase!=="PUBLISHED"||!state||!measured?
        <section className="relative mt-6 overflow-hidden rounded-2xl border border-[#ff6958]/20 bg-[linear-gradient(130deg,#14151b,#090d13)] px-6 py-20 text-center sm:px-12 sm:py-28">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,105,88,.07),transparent_67%)]"/>
          <div className="relative mx-auto flex size-16 items-center justify-center rounded-2xl border border-[#ff6958]/25 bg-[#ff6958]/10 text-[#ff8272]">{phase==="ERROR"?<WifiOff className="size-7"/>:phase==="LOADING"?<RefreshCw className="size-7 animate-spin"/>:<LockKeyhole className="size-7"/>}</div>
          <div className="relative mt-6 text-[10px] font-extrabold tracking-[.17em] text-[#ff8272]">{phase==="ERROR"?"PUBLIC PROJECTION UNAVAILABLE":t.pending}</div>
          <h2 className="relative mt-4 text-[clamp(1.8rem,5vw,3rem)] font-black tracking-[-.05em]">{t.idleTitle}</h2>
          <p className="relative mx-auto mt-4 max-w-2xl text-sm leading-8 text-white/50">{phase==="ERROR"?t.error:t.idleDetail}</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={()=>{setPhase("LOADING");setRecheck(x=>x+1);}} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-5 text-xs font-bold hover:bg-white/15"><RefreshCw className="size-4"/>{t.retry}</button>
            <Link to="/academy" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ff6958] px-5 text-xs font-black text-black">{t.openArena}<ArrowRight className="size-4"/></Link>
          </div>
        </section>:
        <>
          <section className="mt-7 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,.65fr)]">
            <div className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f15]">
              <div className="p-5 sm:p-6"><div className="flex items-center gap-2 text-[10px] font-black tracking-[.13em] text-[#ff8575]"><Activity className="size-4"/>{t.equity}</div><p className="mt-3 text-xs leading-6 text-white/45">{t.equitySub}</p></div>
              <div className="h-[300px] w-full px-1 pb-3 sm:h-[420px] sm:px-4">
                <ResponsiveContainer height="100%" width="100%">
                  <LineChart data={measured.chart} margin={{top:10,right:13,bottom:5,left:2}}>
                    <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.075} strokeDasharray="4 7"/>
                    <XAxis dataKey="index" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c98a5"}}/>
                    <YAxis width={58} tickFormatter={v=>v+"%"} tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c98a5"}}/>
                    <Tooltip {...tt} labelFormatter={v=>`Observation #${v}`} formatter={(v,name)=>[Number(v).toFixed(2)+"%",String(name)]}/>
                    <ReferenceLine y={0} stroke="#fff" strokeOpacity={.25}/>
                    {FORWARD_PUBLIC_MODELS.map(name=><Line key={name} dataKey={name} type="monotone" name={t[FM[name]]} stroke={CC[name]} strokeOpacity={active===name?1:.43} strokeWidth={active===name?3.2:1.8} dot={false} isAnimationActive={false}/>)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-white/10 p-4">{FORWARD_PUBLIC_MODELS.map(id=><button key={id} type="button" onClick={()=>setActive(id)} aria-pressed={id===active} className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 text-[11px] font-semibold ${active===id?"border-[#ff6958]/50 bg-[#ff6958]/10":"border-white/10 text-white/55"}`}><span className="size-2.5 rounded-full" style={{background:CC[id]}}/>{t[FM[id]]}</button>)}</div>
            </div>
            <div className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f15]">
              <div className="border-b border-white/10 p-5"><div className="flex items-center gap-2 text-[10px] font-black tracking-[.13em] text-[#ff8575]"><BarChart3 className="size-4"/>{t.leaderboard}</div></div>
              <div className="divide-y divide-white/[.07]">{measured.models.map((m,i)=><button key={m.strategy} type="button" onClick={()=>setActive(m.strategy)} className={`grid w-full grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 text-left transition hover:bg-white/[.04] ${m.strategy===active?"bg-white/[.04]":""}`}>
                <span className="font-mono text-lg font-black text-white/30">{String(i+1).padStart(2,"0")}</span>
                <span className="min-w-0"><span className="flex items-center gap-2 text-xs font-bold"><span className="size-2.5 shrink-0 rounded-full" style={{background:CC[m.strategy]}}/>{t[FM[m.strategy]]}</span><span className="mt-2 block font-mono text-[11px] text-white/45">{dollar(m.last.equityUsd)}</span>{m.halted&&<span className="mt-1 block text-[9px] font-bold text-[#ff8877]">{t.halted}</span>}</span>
                <span className={`font-mono text-sm font-bold ${m.returnPct>=0?"text-[#d5e2d6]":"text-[#ff9789]"}`}>{signed(m.returnPct)}</span>
              </button>)}</div>
              <div className="border-t border-white/10 p-5 text-[10px] leading-6 text-white/45">{t.noVerified}<br/>{state.protocol} / {state.symbol}</div>
            </div>
          </section>
          <section className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
            <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f15]"><div className="p-5"><div className="flex items-center gap-2 text-[10px] font-black tracking-widest text-[#ff8575]"><TrendingDown className="size-4"/>{t.drawdown}</div><p className="mt-2 text-xs leading-6 text-white/45">{t.drawdownSub}</p></div>
              <div className="h-[260px] w-full px-1 pb-5 sm:h-[310px] sm:px-3"><ResponsiveContainer width="100%" height="100%"><LineChart data={measured.chart} margin={{top:10,right:12,bottom:5,left:2}}><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.075} strokeDasharray="4 7"/><XAxis dataKey="index" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c98a5"}}/><YAxis width={54} tickFormatter={v=>v+"%"} tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c98a5"}}/><Tooltip {...tt} labelFormatter={v=>`Observation #${v}`} formatter={v=>[Number(v).toFixed(2)+"%"]}/><ReferenceLine y={0} stroke="#fff" strokeOpacity={.25}/>{FORWARD_PUBLIC_MODELS.map(id=><Line key={id} name={t[FM[id]]} dataKey={id+"-dd"} type="monotone" stroke={CC[id]} strokeOpacity={active===id?1:.32} strokeWidth={active===id?2.9:1.3} dot={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer></div>
            </article>
            <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f15]"><div className="p-5"><div className="flex items-center gap-2 text-[10px] font-black tracking-widest text-[#ff8575]"><BarChart3 className="size-4"/>{t.exposure}</div><p className="mt-2 text-xs leading-6 text-white/45">{t.exposureSub}</p></div>
              <div className="h-[260px] w-full px-1 pb-5 sm:h-[310px] sm:px-3"><ResponsiveContainer width="100%" height="100%"><AreaChart data={measured.chart} margin={{top:10,right:12,bottom:5,left:2}}><defs><linearGradient id="forward-exposure-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff6958" stopOpacity=".23"/><stop offset="100%" stopColor="#ff6958" stopOpacity=".018"/></linearGradient></defs><CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.075} strokeDasharray="4 7"/><XAxis dataKey="index" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c98a5"}}/><YAxis width={58} tickFormatter={v=>"$"+Math.round(Number(v)).toLocaleString("en-US")} tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8c98a5"}}/><Tooltip {...tt} labelFormatter={v=>`Observation #${v}`} formatter={v=>[dollar(Number(v)),t.exposure]}/><Area type="monotone" dataKey={active+"-exposure"} stroke="#ff6958" strokeWidth={2.4} fill="url(#forward-exposure-fill)" dot={false} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>
              <div className="grid grid-cols-3 gap-2 border-t border-white/10 px-5 py-4"><div className="min-w-0"><p className="text-[9px] text-white/40">{t.returns}</p><p className="mt-2 break-all font-mono text-sm font-bold">{activeModel?signed(activeModel.returnPct):"—"}</p></div><div className="min-w-0"><p className="text-[9px] text-white/40">{t.peak}</p><p className="mt-2 break-all font-mono text-sm font-bold">{activeModel?activeModel.maxDrawdownPct.toFixed(2)+"%":"—"}</p></div><div className="min-w-0"><p className="text-[9px] text-white/40">{t.fees}</p><p className="mt-2 break-all font-mono text-sm font-bold">{activeModel?dollar(activeModel.feesUsd):"—"}</p></div></div>
            </article>
          </section>
        </>}
      {phase==="PUBLISHED"&&state&&<ForwardEvidenceObservatory state={state} language={language}/>}
      {phase==="PUBLISHED"&&state&&<ForwardResearchIntelligence snapshot={state} language={language}/>}
      <Link to="/research-replication" className="mt-5 flex min-h-20 flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#a8bfd3]/25 bg-[#a8bfd3]/[.045] px-5 py-5 text-[#cdddeb] transition hover:border-[#a8bfd3]/55 sm:px-7"><div><p className="font-mono text-[10px] font-black tracking-[.15em]">FINANCIAL FRONTIER / EXTERNAL HOLDOUT H022</p><p className="mt-2 text-lg font-black text-white">{language==="ru"?"Проверить закономерность на двух биржах":language==="hy"?"Ստուգել վարկածը երկու բորսաներում":"Test the hypothesis across two exchanges"}</p><p className="mt-2 text-[11px] leading-6 text-white/50">{language==="ru"?"OKX и Coinbase, 60 будущих дней и формулы до результата. Пока нет данных — нет графика точности.":language==="hy"?"OKX և Coinbase, ապագա 60 օր և նախապես ֆիքսված կանոններ։":"OKX and Coinbase, 60 future days and fixed equations before results. No fabricated forecast curves."}</p></div><ArrowRight className="size-5 shrink-0"/></Link>
      <Link to="/research-review" className="mt-5 flex min-h-20 flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ff826e]/25 bg-[#ff826e]/[.04] px-5 py-5 text-[#ffb4a3] transition hover:border-[#ff826e]/55 sm:px-7"><div><p className="font-mono text-[10px] font-black tracking-[.15em]">FINANCIAL FRONTIER / METHODOLOGY REVIEW 021</p><p className="mt-2 text-lg font-black text-white">{language==="ru"?"Проверить научные выводы":language==="hy"?"Ստուգել գիտական եզրակացությունները":"Review scientific claims"}</p><p className="mt-2 text-[11px] leading-6 text-white/45">{language==="ru"?"Где теория ещё не выдерживает проверку? Одиннадцать критериев и честные ограничения.":language==="hy"?"Մեթոդաբանության 11 ստուգումներ և ապացույցների սահմանափակումներ։":"11 explicit scientific admission checks, including source evidence and false discovery risk."}</p></div><ArrowRight className="size-5 shrink-0"/></Link>
       <Link to="/research-health" className="mt-5 flex min-h-20 flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#9aabc2]/25 bg-[linear-gradient(120deg,rgba(120,152,193,.1),rgba(120,152,193,.012))] px-5 py-5 text-[#c5d4e5] transition hover:border-[#a2b8d1]/60 hover:bg-[#91b3d6]/[.06] sm:px-7"><div><p className="font-mono text-[10px] font-black tracking-[.15em]">VETO / RESEARCH MONITOR 020 · SCIENCE-QUALITY CONTROL</p><p className="mt-2 text-lg font-black tracking-[-.04em] text-white">{language==="ru"?"Проверить работу лаборатории":language==="hy"?"Ստուգել լաբորատորիայի աշխատանքը":"Verify laboratory integrity"}</p><p className="mt-2 max-w-3xl text-[11px] leading-6 text-white/45">{language==="ru"?"Фактическая полнота данных, пять моделей на каждую цену, задержки источника и проверка виртуального баланса.":language==="hy"?"Իրական դիտարկումներ, հինգ մոդելների ամբողջականություն և ժամային ընդմիջումներ։":"Five virtual ledgers per observation, precise source gaps, account reconciliation and live data freshness."}</p></div><ArrowRight className="size-6 shrink-0"/></Link>
      <Link to="/frontier/h017" className="mt-5 flex min-h-20 flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ff7462]/35 bg-[linear-gradient(120deg,rgba(255,110,92,.1),rgba(255,110,92,.02))] px-5 py-5 text-[#ffae9e] transition hover:border-[#ff7462]/70 hover:bg-[#ff7462]/10 sm:px-7"><div><p className="font-mono text-[10px] font-black tracking-[.15em]">FINANCIAL FRONTIER / H017 · PRE-REGISTERED SCIENCE</p><p className="mt-2 text-lg font-black tracking-[-.04em] text-white">{language==="ru"?"Новая гипотеза: 8 наблюдений против 32":language==="hy"?"Նոր վարկած․ 8 դիտարկում ընդդեմ 32-ի":"New prospective hypothesis: 8 observations versus 32"}</p><p className="mt-2 max-w-3xl text-[11px] leading-6 text-white/45">{language==="ru"?"Прогноз до следующей цены, зафиксированные правила, проверяемые ошибки. Никакой автоматической торговли.":language==="hy"?"Արձանագրված կանոններ, նոր կանխատեսումներ և միայն վիրտուալ տվյալներ։":"Frozen equations and timestamped predictions before outcomes. Scientific evidence only — no automated orders."}</p></div><ArrowRight className="size-6 shrink-0"/></Link>
      <section className="mt-7 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,.7fr)]">
        <div className="rounded-2xl border border-white/10 bg-white/[.025] p-5 sm:p-7"><h3 className="text-[10px] font-black tracking-[.15em] text-[#ff8575]">{t.how}</h3><div className="mt-5 grid gap-3 sm:grid-cols-4">{[t.step1,t.step2,t.step3,t.step4].map((label,i)=><div key={label} className="flex items-start gap-2"><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#ff6958]/10 font-mono text-xs font-black text-[#ff8575]">{i+1}</span><span className="pt-1 text-[11px] font-bold leading-5 text-white/65">{label}</span></div>)}</div><p className="mt-6 flex items-start gap-2 text-[11px] leading-6 text-white/40"><LockKeyhole className="mt-1 size-4 shrink-0 text-[#ff8575]"/>{t.icon}</p></div>
        <div className="rounded-2xl border border-[#ff6958]/20 bg-[#ff6958]/[.035] p-5 sm:p-7"><h3 className="flex items-center gap-2 text-[10px] font-black tracking-[.15em] text-[#ff8575]"><ShieldAlert className="size-4"/>{t.limitations}</h3><p className="mt-4 text-[11px] leading-7 text-white/55">{t.limits}</p></div>
      </section>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[10px] font-bold tracking-widest text-white/30"><span>{t.footer}</span><Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-[#ff8272] hover:text-white">{t.openArena}<ArrowRight className="size-4"/></Link></div>
    </div>
  </main>;
}
