import {useMemo} from "react";
import {
  Activity,AlertTriangle,ArrowUpRight,BarChart3,Check,Clock3,
  Database,Download,FlaskConical,LockKeyhole,Radio,ScanSearch,
  ShieldAlert,TrendingUp,
} from "lucide-react";
import {
  Area,AreaChart,Bar,BarChart,CartesianGrid,Cell,Line,LineChart,
  ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis,
} from "recharts";
import {forwardQuality} from "@/domain/education/forward-paper-evidence";
import type {ForwardPublicSnapshot,ForwardPublicModelName} from "@/domain/education/forward-paper-public";
import type {AcademyLanguage} from "@/lib/academy-language";

const TX={
  ru:{
    tag:"VETO / FORWARD OBSERVABILITY / 015",title:"НЕ ВЕРЬ ПРОЦЕНТАМ.",title2:"ПРОВЕРЯЙ НАБЛЮДЕНИЯ.",
    subtitle:"Здесь можно проследить, какие именно новые цены получил сервер, когда они появились и какие условные сделки были рассчитаны после сигнала.",
    fresh:"ПУБЛИЧНЫЙ ЖУРНАЛ",unverified:"ИСТОЧНИК НЕ ПОДПИСАН БИРЖЕЙ",grade:"DESCRIPTIVE ONLY",
    samples:"Получено записей",recent:"В этом окне",median:"Медианная задержка источника",longest:"Максимальный перерыв",gaps:"Перерывов > 4 мин",
    skew:"Наблюдений с разницей часов",coverage:"Заполнение минутных интервалов",fills:"Виртуальных исполнений",
    source:"ПОЛУЧЕННЫЕ ЦЕНЫ BTC",sourceSub:"Реальные новые записи VETO feature snapshots, не исполнимые рыночные котировки. Данные не дорисованы.",
    latency:"ЗАДЕРЖКА ИСТОЧНИКА И ИНТЕРВАЛЫ",latencySub:"Каждый столбец — фактическая разница времени получения и метки исходного события. Отрицательная задержка означает расхождение часов источника и воркера, а не сверхбыстрое исполнение.",
    tape:"ПРОТОКОЛ ВИРТУАЛЬНЫХ ИСПОЛНЕНИЙ",tapeSub:"Фиксируем время сигнала и следующего полученного ценового наблюдения. Цена покупки/продажи смещена на условное проскальзывание.",
    audit:"ПОСЛЕДНИЕ НАБЛЮДЕНИЯ",auditSub:"Метки времени UTC. Записи поступают по факту; пропущенные интервалы не восстанавливаются задним числом.",
    cash:"Условный объём",fee:"Комиссия",slippage:"Смещение к исходной цене",order:"Время сигнала",execution:"Время моделирования",price:"Цена источника",virtual:"Условная цена",noFill:"Исполнений пока нет: стратегия может наблюдать рынок без открытия позиции.",
    observations:"наблюдений",observed:"получено",download:"Экспорт публичных доказательных данных",exportNote:"Выгружаются только уже публичные результаты, без ключей, счетов пользователей и приватных рыночных потоков.",
    caveat:"ИСКУССТВЕННАЯ УВЕРЕННОСТЬ ЗАПРЕЩЕНА",caveatText:"Этот журнал подтверждает, что сервер VETO записывал цены и модельные действия ПОСЛЕ регистрации эксперимента. Он не подтверждает происхождение котировок независимой биржевой подписью, возможность исполнения по таким ценам, статистическую значимость или будущую прибыль.",
    small:"Выборка ещё очень мала. Научные выводы запрещены.",volume:"Выборка недостаточна для статистической проверки.",utc:"UTC",
    m_sma:"SMA",m_breakout:"Пробой",m_reversion:"Возврат",m_hold:"Buy & Hold",m_cash:"Cash",
    buy:"ПОКУПКА",sell:"ПРОДАЖА",
  },
  en:{
    tag:"VETO / FORWARD OBSERVABILITY / 015",title:"DON'T TRUST RETURNS.",title2:"INSPECT THE OBSERVATIONS.",
    subtitle:"Trace the actual newly recorded source prices, their event/receive timestamps and every modeled fill calculated after an earlier signal.",
    fresh:"PUBLIC EVIDENCE LOG",unverified:"SOURCE IS NOT EXCHANGE-ATTESTED",grade:"DESCRIPTIVE ONLY",
    samples:"Total source observations",recent:"Displayed window",median:"Median source clock delta",longest:"Largest observation gap",gaps:"Gaps > 4 min",
    skew:"Negative source clock deltas",coverage:"Nominal minute bucket coverage",fills:"Modeled fills",
    source:"RECORDED BTC MARKS",sourceSub:"Genuinely newly recorded VETO feature snapshot prices, not executable exchange quotes. No invented bars.",
    latency:"SOURCE CLOCK DELTA AND SAMPLING",latencySub:"Each bar represents the recorded wall-time minus event-time difference. A negative delta indicates clock disagreement, not instantaneous execution.",
    tape:"MODELED EXECUTION PROTOCOL",tapeSub:"Earlier signal time and next received observation are kept separately. Fill prices include modeled adverse slippage.",
    audit:"LATEST OBSERVATIONS",auditSub:"All event timestamps UTC. Missed windows are never reconstructed as prospective performance.",
    cash:"Hypothetical notional",fee:"Fee",slippage:"Slippage vs mark",order:"Signal time",execution:"Modeled fill time",price:"Source mark",virtual:"Model fill mark",noFill:"No virtual fills yet: an active strategy may simply remain out of the market.",
    observations:"observations",observed:"received",download:"Export public evidence packet",exportNote:"Exports only already-published research results; never keys, private user portfolios or secret market feeds.",
    caveat:"NO FABRICATED CONFIDENCE",caveatText:"This log documents what VETO recorded after experiment pre-registration. It does NOT independently authenticate exchange quotes, prove tradability, validate statistical significance, or guarantee future returns.",
    small:"Very small sample. No scientific claims permitted.",volume:"Too few observations for statistical validation.",utc:"UTC",
    m_sma:"SMA",m_breakout:"Breakout",m_reversion:"Mean revert",m_hold:"Buy & Hold",m_cash:"Cash",
    buy:"BUY",sell:"SELL",
  },
  hy:{
    tag:"VETO / FORWARD OBSERVABILITY / 015",title:"ՄԻ՛ ՎՍՏԱՀԻՐ ՏՈԿՈՍՆԵՐԻՆ։",title2:"ՍՏՈՒԳԻՐ ԴԻՏԱՐԿՈՒՄՆԵՐԸ։",
    subtitle:"Տեսեք՝ իրականում ինչ նոր գներ է գրանցել սերվերը, երբ և որ ազդանշանից հետո են ստեղծվել վիրտուալ գործարքները։",
    fresh:"ՀՐԱՊԱՐԱԿԱՅԻՆ ԴԻՏԱՐԿՈՒՄՆԵՐ",unverified:"ԱՂԲՅՈՒՐԸ ԲՈՐՍԱՅՈՎ ՀԱՍՏԱՏՎԱԾ ՉԷ",grade:"DESCRIPTIVE ONLY",
    samples:"Դիտարկումներ",recent:"Տեսանելի պատուհան",median:"Աղբյուրի միջին ժամային շեղում",longest:"Ամենամեծ ընդմիջում",gaps:"Ընդմիջում > 4 րոպե",
    skew:"Ժամային բացասական շեղումներ",coverage:"Րոպեական ծածկույթ",fills:"Վիրտուալ գործարքներ",
    source:"ԳՐԱՆՑՎԱԾ BTC ԳՆԵՐ",sourceSub:"VETO-ի նոր գրանցված գները կատարվող բորսայական առաջարկներ չեն։ Հորինված տվյալներ չկան։",
    latency:"ԱՂԲՅՈՒՐԻ ԺԱՄԱՅԻՆ ՇԵՂՈՒՄԸ",latencySub:"Սյունակները ցույց են տալիս գրանցման և իրադարձության ժամանակների տարբերությունը։ Բացասականը ժամերի անհամապատասխանություն է։",
    tape:"ՎԻՐՏՈՒԱԼ ԿԱՏԱՐՈՒՄՆԵՐԻ ՄԱՏՅԱՆ",tapeSub:"Առանձին պահվում են ազդանշանի պահը և հաջորդ դիտարկման պայմանական գործարքը։",
    audit:"ՎԵՐՋԻՆ ԴԻՏԱՐԿՈՒՄՆԵՐԸ",auditSub:"UTC։ Բաց թողնված տվյալները չեն լրացվում հետադարձ կերպով։",
    cash:"Պայմանական գումար",fee:"Վճար",slippage:"Շեղում գներից",order:"Ազդանշան",execution:"Պայմանական կատարում",price:"Աղբյուրի գին",virtual:"Պայմանական գին",noFill:"Վիրտուալ գործարք դեռ չկա։",
    observations:"դիտարկում",observed:"գրանցվել է",download:"Արտահանել հանրային տվյալները",exportNote:"Միայն հանրային փորձի տվյալները՝ առանց բանալիների։",
    caveat:"ՉՍՏԵՂԾԵԼ ԱՐՀԵՍՏԱԿԱՆ ՎՍՏԱՀՈՒԹՅՈՒՆ",caveatText:"Սա VETO-ի գրանցած տվյալների մատյանն է, ոչ անկախ բորսայական հաստատում կամ ապագա եկամտաբերության ապացույց։",
    small:"Տվյալները դեռ քիչ են գիտական եզրակացության համար։",volume:"Անբավարար դիտարկումներ գիտական ստուգման համար։",utc:"UTC",
    m_sma:"SMA",m_breakout:"Ճեղքում",m_reversion:"Վերադարձ",m_hold:"Buy & Hold",m_cash:"Cash",
    buy:"ԳՆՈՒՄ",sell:"ՎԱՃԱՌՔ",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;
const nameKey:Record<ForwardPublicModelName,keyof typeof TX["en"]>={
  sma:"m_sma",breakout:"m_breakout","mean-reversion":"m_reversion","buy-hold":"m_hold",cash:"m_cash",
};
const dollar=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const localTime=(t:string)=>new Date(t).toISOString().slice(11,19);
const chartStyle={contentStyle:{background:"#0c1119",border:"1px solid rgba(255,255,255,.2)",borderRadius:12,fontSize:11,color:"#fff"},labelStyle:{color:"#aeb7c2"}};
function Stat({label,value,danger}:{label:string;value:string;danger?:boolean}){
  return <div className="min-w-0 border-l border-white/[.09] pl-4 first:border-l-0 first:pl-0"><p className="text-[9px] font-extrabold uppercase leading-5 tracking-[.095em] text-white/40">{label}</p><p className={`mt-2 break-words font-mono text-lg font-semibold tracking-[-.06em] sm:text-xl ${danger?"text-[#ff987e]":"text-[#edf1f5]"}`}>{value}</p></div>;
}
export function ForwardEvidenceObservatory({state,language}:{state:ForwardPublicSnapshot;language:AcademyLanguage}){
  const t=TX[language],q=useMemo(()=>forwardQuality(state.evidence,state.observationCount),[state]);
  const marks=state.evidence.recentMarks;
  const plot=useMemo(()=>marks.map((m,i)=>({
    i:i+1,at:localTime(m.time),mark:m.priceUsd,
    age:m.sourceAgeSeconds,gap:m.gapSeconds??0,
    clockSkew:m.sourceAgeSeconds<0,
  })),[marks]);
  const fills=useMemo(()=>[...state.evidence.recentFills].reverse().slice(0,15),[state]);
  const download=()=>{
    const packet={
      exportProtocol:"veto-research-public-evidence-015",exportedAt:new Date().toISOString(),
      methodology:"Public snapshot, new-source observations only; hypothetical model fills. No execution authority or independent attestation.",
      ...state,
    };
    const url=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;
    anchor.download=`veto-forward-${state.symbol.toLowerCase()}-${state.runKey}.json`;
    anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
  return <section id="forward-evidence" className="mt-10 min-w-0 border-t border-white/10 pt-10 sm:pt-14">
    <header className="relative min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_83%_16%,rgba(255,105,88,.11),transparent_55%),linear-gradient(140deg,#12161b,#080b11)] px-5 py-8 sm:px-9 sm:py-12">
      <div className="pointer-events-none absolute -right-6 top-4 select-none font-mono text-[120px] font-black leading-none tracking-[-.11em] text-white/[.025] sm:text-[180px]">015</div>
      <div className="relative flex items-center gap-2 font-mono text-[10px] font-black tracking-[.12em] text-[#ff8b78]"><ScanSearch className="size-4"/>{t.tag}</div>
      <h2 className="relative mt-6 max-w-5xl text-[clamp(1.9rem,5vw,4.3rem)] font-black leading-[.98] tracking-[-.072em]">{t.title}<br/><span className="text-[#ff715e]">{t.title2}</span></h2>
      <p className="relative mt-5 max-w-3xl text-sm leading-7 text-white/50">{t.subtitle}</p>
      <div className="relative mt-6 flex flex-wrap gap-2">
        <span className="rounded-full border border-white/15 bg-white/[.04] px-3 py-2 text-[9px] font-extrabold tracking-[.075em] text-white/65">{t.fresh}</span>
        <span className="rounded-full border border-[#ff6958]/25 bg-[#ff6958]/10 px-3 py-2 text-[9px] font-extrabold tracking-[.075em] text-[#ff9c8b]">{t.unverified}</span>
        <span className="rounded-full border border-white/15 bg-white/[.04] px-3 py-2 text-[9px] font-extrabold tracking-[.075em] text-white/65">{t.grade}</span>
      </div>
    </header>
    <div className="mt-4 grid min-w-0 grid-cols-2 gap-y-5 rounded-2xl border border-white/10 bg-[#0d1218] p-5 sm:grid-cols-3 lg:grid-cols-7">
      <Stat label={t.samples} value={String(q.fullObservationCount)}/>
      <Stat label={t.recent} value={String(q.windowObservations)}/>
      <Stat label={t.median} value={q.medianSourceAgeSeconds.toFixed(2)+" s"}/>
      <Stat label={t.longest} value={q.largestGapSeconds.toFixed(0)+" s"} danger={q.largestGapSeconds>240}/>
      <Stat label={t.gaps} value={String(q.gapCount)} danger={q.gapCount>0}/>
      <Stat label={t.skew} value={String(q.clockSkewCount)} danger={q.clockSkewCount>0}/>
      <Stat label={t.coverage} value={q.observedMinuteCoveragePct.toFixed(0)+"%"}/>
    </div>
    {q.smallSample&&<div role="status" className="mt-3 flex items-start gap-3 rounded-xl border border-[#ff6958]/25 bg-[#ff6958]/[.055] px-5 py-4 text-xs leading-6 text-[#ffb09f]"><AlertTriangle className="mt-0.5 size-4 shrink-0"/>{t.small}</div>}
    <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-2">
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[10px] font-black tracking-[.11em] text-[#ff8c78]"><TrendingUp className="size-4"/>{t.source}</div>
          <p className="mt-3 text-xs leading-6 text-white/45">{t.sourceSub}</p>
          <div className="mt-5 font-mono text-3xl font-bold tracking-[-.07em] sm:text-4xl">{dollar(q.latestPriceUsd)}<span className="ml-3 align-middle text-[10px] tracking-normal text-white/35">MID MARK / {state.symbol}</span></div>
        </div>
        <div className="h-[250px] w-full px-1 pb-3 sm:h-[310px] sm:px-3">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={plot} margin={{top:8,right:15,bottom:3,left:4}}>
              <defs><linearGradient id="veto-evidence-price" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f8715d" stopOpacity=".21"/><stop offset="100%" stopColor="#f8715d" stopOpacity=".005"/></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/>
              <XAxis dataKey="at" tick={{fill:"#7e8997",fontSize:10}} minTickGap={28} tickLine={false} axisLine={false}/>
              <YAxis domain={["auto","auto"]} width={73} tick={{fill:"#7e8997",fontSize:10}} tickFormatter={v=>"$"+Math.round(Number(v)).toLocaleString("en-US")} tickLine={false} axisLine={false}/>
              <Tooltip {...chartStyle} labelFormatter={v=>v+" UTC"} formatter={v=>[dollar(Number(v)),t.price]}/>
              <Area type="monotone" dataKey="mark" stroke="#ff715f" strokeWidth={2.8} fill="url(#veto-evidence-price)" dot={false} activeDot={{r:4,fill:"#ff715f"}} isAnimationActive={false}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="border-t border-white/[.075] px-5 py-3 font-mono text-[10px] text-white/40">{t.recent}: {marks.length} / 120 · {t.utc}</div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[10px] font-black tracking-[.11em] text-[#ff8c78]"><BarChart3 className="size-4"/>{t.latency}</div>
          <p className="mt-3 text-xs leading-6 text-white/45">{t.latencySub}</p>
          <div className="mt-5 font-mono text-3xl font-bold tracking-[-.07em] sm:text-4xl">{q.medianSourceAgeSeconds.toFixed(2)}<span className="ml-1 text-base text-white/50">s</span><span className="ml-3 align-middle text-[10px] tracking-normal text-white/35">MEDIAN SOURCE CLOCK DELTA</span></div>
        </div>
        <div className="h-[250px] w-full px-1 pb-3 sm:h-[310px] sm:px-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={plot} margin={{top:8,right:10,bottom:3,left:4}} barCategoryGap="13%">
              <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/>
              <XAxis dataKey="at" tick={{fill:"#7e8997",fontSize:10}} minTickGap={28} tickLine={false} axisLine={false}/>
              <YAxis width={48} tick={{fill:"#7e8997",fontSize:10}} tickFormatter={v=>Number(v).toFixed(0)+"s"} tickLine={false} axisLine={false}/>
              <Tooltip {...chartStyle} labelFormatter={v=>v+" UTC"} formatter={v=>[Number(v).toFixed(2)+" s",t.median]}/>
              <ReferenceLine y={0} stroke="#fff" strokeOpacity={.24}/>
              <Bar dataKey="age" radius={[3,3,0,0]} isAnimationActive={false}>{plot.map((p,i)=><Cell key={i} fill={p.clockSkew?"#ff8876":"#91a5bc"} fillOpacity={.9}/>)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="border-t border-white/[.075] px-5 py-3 font-mono text-[10px] text-white/40">{t.skew}: {q.clockSkewCount} / {marks.length}</div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.075] p-5 sm:p-6">
          <div><div className="flex items-center gap-2 text-[10px] font-black tracking-[.11em] text-[#ff8c78]"><Activity className="size-4"/>{t.tape}</div><p className="mt-3 max-w-xl text-xs leading-6 text-white/45">{t.tapeSub}</p></div>
          <div className="font-mono text-3xl font-bold">{q.virtualFillCountInWindow}</div>
        </div>
        <div className="max-h-[445px] min-h-[260px] overflow-y-auto p-4 sm:p-6">
          {!fills.length?<div className="flex min-h-[220px] flex-col items-center justify-center gap-4 text-center text-sm text-white/40"><Clock3 className="size-8 text-white/20"/>{t.noFill}</div>:
          <div className="space-y-3">{fills.map((fill,i)=>{
            const bp=10_000*(fill.virtualPriceUsd/fill.referencePriceUsd-1);
            return <div key={fill.strategy+fill.time+i} className="rounded-xl border border-white/[.08] bg-white/[.015] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><span className={`rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-black ${fill.side==="BUY"?"bg-[#93c4ab]/10 text-[#a8dac0]":"bg-[#ff7d69]/10 text-[#ff9283]"}`}>{fill.side==="BUY"?t.buy:t.sell}</span><span className="font-mono text-xs font-bold text-white/80">{t[nameKey[fill.strategy]]}</span></div><span className="font-mono text-xs text-white/80">{dollar(fill.notionalUsd)}</span></div>
              <div className="mt-4 grid gap-2 font-mono text-[10px] leading-5 text-white/45 sm:grid-cols-2">
                <p>{t.order}: <strong className="text-white/80">{localTime(fill.signalTime)} UTC</strong></p>
                <p>{t.execution}: <strong className="text-white/80">{localTime(fill.time)} UTC</strong></p>
                <p>{t.price}: <strong className="text-white/80">{dollar(fill.referencePriceUsd)}</strong></p>
                <p>{t.virtual}: <strong className="text-white/80">{dollar(fill.virtualPriceUsd)}</strong></p>
                <p>{t.fee}: <strong className="text-white/80">{dollar(fill.feeUsd)}</strong></p>
                <p>{t.slippage}: <strong className="text-[#ff9d8d]">{bp>0?"+":""}{bp.toFixed(1)} bps</strong></p>
              </div>
            </div>;
          })}</div>}
        </div>
        <div className="border-t border-white/[.075] px-5 py-3 font-mono text-[10px] text-white/40">{t.tape} · MOST RECENT 15 / 40</div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
        <div className="border-b border-white/[.075] p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[10px] font-black tracking-[.11em] text-[#ff8c78]"><Database className="size-4"/>{t.audit}</div>
          <p className="mt-3 text-xs leading-6 text-white/45">{t.auditSub}</p>
        </div>
        <div className="max-h-[445px] min-h-[260px] overflow-y-auto divide-y divide-white/[.05] px-5">{[...marks].reverse().slice(0,16).map((m,i)=>
          <div key={m.time} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)_auto]">
            <div><div className="font-mono text-[11px] font-bold text-white/75">{localTime(m.time)}</div><div className="mt-1 font-mono text-[9px] text-white/35">{t.utc} · #{state.observationCount-i}</div></div>
            <div className="hidden font-mono text-[10px] text-white/40 sm:block">{t.observed}: {localTime(m.receivedAt)}<br/><span className={m.sourceAgeSeconds<0?"text-[#ff917e]":""}>{m.sourceAgeSeconds.toFixed(2)}s</span> · Δ {m.gapSeconds==null?"—":m.gapSeconds.toFixed(0)+"s"}</div>
            <div className="text-right font-mono text-[12px] font-bold text-white/80">{dollar(m.priceUsd)}</div>
          </div>
        )}</div>
        <div className="border-t border-white/[.075] px-5 py-3 font-mono text-[10px] text-white/40">APPEND-ONLY MODELLED SOURCE EVENTS · VETO DB</div>
      </article>
    </div>
    <div className="mt-4 grid gap-4 rounded-2xl border border-[#ff6958]/25 bg-[linear-gradient(110deg,rgba(255,105,88,.065),rgba(255,105,88,.012))] p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-7">
      <ShieldAlert className="size-6 text-[#ff9180]"/>
      <div><h3 className="text-[10px] font-extrabold tracking-[.16em] text-[#ff9486]">{t.caveat}</h3><p className="mt-2 max-w-6xl text-xs leading-7 text-white/60">{t.caveatText}</p></div>
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[.018] p-5">
      <div className="flex max-w-2xl items-start gap-3"><LockKeyhole className="mt-1 size-4 shrink-0 text-[#ff8b78]"/><p className="text-[11px] leading-6 text-white/45">{t.exportNote}</p></div>
      <button type="button" onClick={download} className="inline-flex min-h-12 items-center gap-3 rounded-xl border border-white/20 bg-white/[.05] px-5 text-xs font-black text-white/80 transition hover:border-[#ff715e]/60 hover:bg-[#ff715e]/10"><Download className="size-4"/>{t.download}<ArrowUpRight className="size-3"/></button>
    </div>
  </section>;
}
