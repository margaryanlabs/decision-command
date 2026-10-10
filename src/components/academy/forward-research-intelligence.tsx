import {useMemo} from "react";
import {Link} from "@tanstack/react-router";
import {
  Activity,ArrowRight,AlertTriangle,BookOpenCheck,ChartNoAxesCombined,
  Check,Clock,Database,FlaskConical,Scale,ShieldAlert,Target,TrendingDown,Waypoints,
} from "lucide-react";
import {
  CartesianGrid,Line,LineChart,Bar,BarChart,Cell,ResponsiveContainer,ReferenceLine,
  Tooltip,XAxis,YAxis,
} from "recharts";
import {analyzeForwardExperiment,type ReviewReason,type ReviewStage} from "@/domain/education/forward-research-intelligence";
import type {ForwardPublicSnapshot,ForwardPublicModelName} from "@/domain/education/forward-paper-public";
import type {AcademyLanguage} from "@/lib/academy-language";

const T={
  ru:{
    lab:"MARGARYAN LABS / SCIENTIFIC REVIEW 016",big:"КАКАЯ СТРАТЕГИЯ ЛУЧШЕ?",sub:"ПОКА МЫ НЕ ЗНАЕМ.",
    desc:"Рейтинг доходности легко показать. Научная проверка сложнее: мы сравниваем пять счетов на одних наблюдениях, проверяем арифметику капитала и открыто показываем границы вывода.",
    stage:"НАУЧНЫЙ СТАТУС",collect:"СБОР НАБЛЮДЕНИЙ",hold:"ПРОВЕРКА КАЧЕСТВА ПРИОСТАНОВЛЕНА",descOnly:"ТОЛЬКО ОПИСАТЕЛЬНЫЕ ДАННЫЕ",halt:"РИСК-ОГРАНИЧЕНИЕ",
    notValidated:"НАУЧНАЯ ГИПОТЕЗА НЕ ПОДТВЕРЖДЕНА",never:"Ни один результат ниже не даёт разрешения на реальную торговлю.",
    observations:"Наблюдений за всё время",age:"Время с регистрации",visible:"Окно расчётов",candidates:"Кандидаты + контроль",window:"ПОСЛЕДНИЕ 120 МЕТОК",
    gate:"МАТРИЦА ДОПУСКА ДАННЫХ",gateSub:"Каждый пункт — ограничение доказательств. Отсутствие проблем не означает подтверждения торгового преимущества.",
    data:"ДАННЫЕ",dataSub:"Достаточно ≥100 новых событий и 24 часа после регистрации.",
    integrity:"СОГЛАСОВАННОСТЬ",integritySub:"Виртуальные счета сверяются с денежными остатками, позициями и записанной рыночной ценой.",
    execution:"ИСПОЛНИМОСТЬ",executionSub:"Условные цены VETO не подтверждают, что сделку можно было реально исполнить.",
    independence:"НЕЗАВИСИМАЯ ПРОВЕРКА",independenceSub:"Нужны независимый источник, заранее заданные критерии и повторение на иных периодах.",
    pass:"Арифметика сверена",collecting:"Сбор продолжается",needed:"Требуется проверка",
    advantage:"РАЗНИЦА С BUY & HOLD",advantageSub:"В процентных пунктах, на одинаковом видимом временном окне. Buy & Hold — отдельный условный счёт уже с комиссиями, а не безрасходная цена BTC.",
    comparisons:"ПОПАРНОЕ СРАВНЕНИЕ МОДЕЛЕЙ",comparisonsSub:"Доходность каждого виртуального счёта за видимое окно. Нулевые результаты Cash — контроль отсутствия сделок.",
    position:"Сравнение с Buy & Hold",cash:"К Cash Control",return:"Доходность окна",fees:"Комиссии с начала эксперимента",exposure:"Доля наблюдений с позицией",drawdown:"Пиковая просадка в окне",
    reconcile:"Сверка счета",yes:"Согласовано",no:"Нужна проверка",history:"Показываем только последние наблюдения, а не полный исторический трек.",all:"Окно охватывает все записанные наблюдения.",
    bridgeTag:"FINANCIAL FRONTIER / КОНТРОЛЬ ГИПОТЕЗ",bridgeTitle:"ИССЛЕДОВАНИЯ ≠ ТОРГОВЫЕ СИГНАЛЫ",bridgeText:"Здесь используются пять учебных базовых моделей. Исследования Financial Frontier E0–E2 — отдельные гипотезы с другими вопросами и источниками. Результаты НЕ подключаются к Forward Paper автоматически: для этого нужен новый зарегистрированный протокол и независимая проверка.",bridgeLink:"Исследовать Financial Frontier",
    stageInfo:"ОГРАНИЧЕНИЯ ВЫВОДОВ",notEdge:"НИЖЕ НЕТ ДОКАЗАТЕЛЬСТВА ALPHA",
    explain:"Доходность может отражать направление BTC, время пребывания в позиции и расходы. Это наблюдаемые факторы, но по ним нельзя установить причинное преимущество алгоритма.",
    warningSmall:"Выборка короткая. Значение p-value, Sharpe или точности прогноза сейчас вводило бы в заблуждение.",
    reason_NOT_ENOUGH_EVENTS:"Менее 100 новых наблюдений",
    reason_NOT_ENOUGH_TIME:"Прошло менее 24 часов",
    reason_PARTIAL_WINDOW:"Только последние 120 наблюдений доступны для графика",
    reason_STALE_SOURCE:"Источник устарел или часы расходятся с текущим временем",
    reason_SOURCE_CLOCK_SKEW:"Есть отрицательные временные задержки источника",
    reason_SAMPLING_GAPS:"Есть пропуски наблюдений более 4 минут",
    reason_LOW_CAPTURE_COVERAGE:"Низкое заполнение минутных интервалов",
    reason_ACCOUNTING_MISMATCH:"Обнаружено расхождение виртуального баланса и equity",
    reason_RISK_LIMIT_ACTIVE:"Достигнут лимит виртуального риска",
    reason_NON_EXECUTABLE_MARKS:"Нет доказательства биржевого исполнения",
    reason_NO_INDEPENDENT_REPLICATION:"Нет независимой репликации или подтверждения торгового преимущества",
    axis:"ДИФФЕРЕНЦИАЛ, п.п.",m_sma:"SMA 8/21",m_breakout:"Breakout",m_reversion:"Mean reversion",m_hold:"Buy & Hold",m_cash:"Cash",
  },
  en:{
    lab:"MARGARYAN LABS / SCIENTIFIC REVIEW 016",big:"WHICH MODEL ACTUALLY WINS?",sub:"WE DON'T KNOW YET.",
    desc:"Ranking returns is easy. Scientific review is harder: five independent virtual accounts face the same observed prices, capital math is reconciled, and evidence limitations stay visible.",
    stage:"SCIENTIFIC STATUS",collect:"COLLECTING OBSERVATIONS",hold:"DATA QUALITY HOLD",descOnly:"DESCRIPTIVE DATA ONLY",halt:"RISK LIMIT TRIGGERED",
    notValidated:"NO TRADING EDGE VALIDATED",never:"None of these results confers real-trading authority.",
    observations:"Lifetime source observations",age:"Hours after registration",visible:"Comparison window",candidates:"Candidates + controls",window:"TRAILING 120 MARKS",
    gate:"EVIDENCE ADMISSION MATRIX",gateSub:"Each condition is a limitation on conclusions. Passing arithmetic is not evidence of a trading edge.",
    data:"OBSERVATIONS",dataSub:"At least 100 fresh events and 24 hours after registration.",
    integrity:"ACCOUNTING CONSISTENCY",integritySub:"Reconcile virtual equity with cash, position size and the recorded mark.",
    execution:"EXECUTABILITY",executionSub:"VETO's modeled marks do not prove actual venue fill prices.",
    independence:"INDEPENDENT REVIEW",independenceSub:"Independent source, pre-defined pass criteria and out-of-period replication are required.",
    pass:"Accounts reconcile",collecting:"Collecting",needed:"Independent review needed",
    advantage:"DIFFERENCE VS BUY & HOLD",advantageSub:"Percentage-point difference over exactly the same visible sampling window. Passive Buy & Hold is a separate costed virtual account, not gross BTC price appreciation.",
    comparisons:"MODEL PAIRWISE COMPARISON",comparisonsSub:"Window-only virtual returns. Cash is the no-trading control; no result is a probability of future success.",
    position:"Versus Buy & Hold",cash:"Versus Cash Control",return:"Visible-window return",fees:"Lifetime modeled fees",exposure:"Share of observations exposed",drawdown:"Peak drawdown in window",
    reconcile:"Account check",yes:"Consistent",no:"Review required",history:"This is only the trailing window, not the complete lifetime track record.",all:"Visible window covers the entire recorded experiment.",
    bridgeTag:"FINANCIAL FRONTIER / HYPOTHESIS GOVERNANCE",bridgeTitle:"RESEARCH IS NOT A TRADING SIGNAL",bridgeText:"These five educational baseline models are not the distinct E0–E2 Financial Frontier hypotheses. No findings are auto-promoted to Forward Paper, account authority or live execution. Every new hypothesis needs a separately pre-registered protocol and independent review.",bridgeLink:"Explore Financial Frontier",
    stageInfo:"LIMITATIONS",notEdge:"THERE IS NO PROVEN ALPHA BELOW",
    explain:"Results can reflect BTC direction, time spent exposed and modeled transaction costs. These are descriptive contributors, not evidence of causation or a statistical advantage.",
    warningSmall:"The observed sample is too short for defensible Sharpe ratios, p-values or predictive confidence scores.",
    reason_NOT_ENOUGH_EVENTS:"Fewer than 100 newly observed marks",
    reason_NOT_ENOUGH_TIME:"Experiment has run for less than 24 hours",
    reason_PARTIAL_WINDOW:"Only trailing 120 samples are shown",
    reason_STALE_SOURCE:"Market source stale or event clock outside tolerance",
    reason_SOURCE_CLOCK_SKEW:"Negative source clock deltas observed",
    reason_SAMPLING_GAPS:"Sampling gaps exceed four minutes",
    reason_LOW_CAPTURE_COVERAGE:"Low nominal minute coverage",
    reason_ACCOUNTING_MISMATCH:"Virtual position/mark disagrees with equity ledger",
    reason_RISK_LIMIT_ACTIVE:"Virtual account risk limit has halted the experiment",
    reason_NON_EXECUTABLE_MARKS:"No evidence of exchange-executable prices",
    reason_NO_INDEPENDENT_REPLICATION:"Independent replication and prospective validation missing",
    axis:"RELATIVE RETURN, PP",m_sma:"SMA 8/21",m_breakout:"Breakout",m_reversion:"Mean reversion",m_hold:"Buy & Hold",m_cash:"Cash",
  },
  hy:{
    lab:"MARGARYAN LABS / SCIENTIFIC REVIEW 016",big:"Ո՞Ր ՄՈԴԵԼՆ Է ԱՎԵԼԻ ԼԱՎ։",sub:"ԴԵՌ ՉԳԻՏԵՆՔ։",
    desc:"Հինգ վիրտուալ հաշիվ, նույն նոր դիտարկումները, կապիտալի թվաբանական ստուգում և բաց սահմանափակումներ։",
    stage:"ԳԻՏԱԿԱՆ ՎԻՃԱԿ",collect:"ՏՎՅԱԼՆԵՐԻ ՀԱՎԱՔԱԳՐՈՒՄ",hold:"ՏՎՅԱԼՆԵՐԻ ՈՐԱԿԻ ԽՆԴԻՐ",descOnly:"ՄԻԱՅՆ ՆԿԱՐԱԳՐԱԿԱՆ ՏՎՅԱԼՆԵՐ",halt:"ՌԻՍԿԻ ՍԱՀՄԱՆԱՓԱԿՈՒՄ",
    notValidated:"ԱՌԵՎՏՐԱՅԻՆ ԱՌԱՎԵԼՈՒԹՅՈՒՆԸ ՉԻ ՀԱՍՏԱՏՎԵԼ",never:"Այս տվյալները իրական առևտրի թույլտվություն չեն տալիս։",
    observations:"Դիտարկումներ",age:"Ժամեր գրանցումից հետո",visible:"Համեմատության պատուհան",candidates:"Մոդելներ և վերահսկիչներ",window:"ՎԵՐՋԻՆ 120 ԴԻՏԱՐԿՈՒՄՆԵՐ",
    gate:"ԱՊԱՑՈՒՅՑՆԵՐԻ ՍՏՈՒԳՈՒՄ",gateSub:"Հաշվարկների համաձայնեցվածությունը շահույթի ապացույց չէ։",
    data:"ԴԻՏԱՐԿՈՒՄՆԵՐ",dataSub:"Առնվազն 100 նոր դիտարկում և 24 ժամ։",
    integrity:"ՀԱՇՎԱՌՈՒՄ",integritySub:"Հաշվարկների ստուգում մնացորդներով, դիրքով և գրանցված գնով։",
    execution:"ԿԱՏԱՐԵԼԻՈՒԹՅՈՒՆ",executionSub:"Պայմանական գինը բորսայական կատարման հաստատում չէ։",
    independence:"ԱՆԿԱԽ ՎԵՐԱՀՍԿՈՒՄ",independenceSub:"Անհրաժեշտ են անկախ տվյալներ և այլ ժամանակաշրջանների ստուգում։",
    pass:"Թվերը համաձայնեցված են",collecting:"Հավաքագրում",needed:"Ստուգում է պահանջվում",
    advantage:"ՏԱՐԲԵՐՈՒԹՅՈՒՆ BUY & HOLD-ԻՑ",advantageSub:"Տոկոսային կետերի տարբերություն՝ նույն ժամանակահատվածում և պայմանական ծախսերով։",
    comparisons:"ՄՈԴԵԼՆԵՐԻ ՀԱՄԵՄԱՏՈՒՄ",comparisonsSub:"Տվյալները միայն տեսանելի պատուհանի համար են։ Cash-ը առանց գործարքների վերահսկիչ մոդելն է։",
    position:"Buy & Hold-ից",cash:"Cash-ից",return:"Եկամտաբերություն",fees:"Ընդհանուր պայմանական վճարներ",exposure:"Դիրքով դիտարկումներ",drawdown:"Առավելագույն անկում",
    reconcile:"Հաշվի ստուգում",yes:"Համաձայնեցված է",no:"Պետք է ստուգել",history:"Միայն վերջին դիտարկումները, ոչ ամբողջ պատմությունը։",all:"Պատուհանը ներառում է բոլոր դիտարկումները։",
    bridgeTag:"FINANCIAL FRONTIER / ՀԻՊՈԹԵԶՆԵՐ",bridgeTitle:"ՀԵՏԱԶՈՏՈՒԹՅՈՒՆԸ ԱՌԵՎՏՐԱՅԻՆ ԱԶԴԱՆՇԱՆ ՉԷ",bridgeText:"Այստեղ հինգ ուսումնական մոդելներն առանձին են Financial Frontier E0–E2 հետազոտություններից։ Հիպոթեզների փոխանցումը պահանջում է առանձին նախնական արձանագրություն և անկախ ստուգում։",bridgeLink:"Բացել Financial Frontier",
    stageInfo:"ՍԱՀՄԱՆԱՓԱԿՈՒՄՆԵՐ",notEdge:"ԱՊԱՑՈՒՑՎԱԾ ALPHA ՉԿԱ",
    explain:"Արդյունքները կարող են արտացոլել BTC-ի ուղղությունը, դիրքի տևողությունը և պայմանական ծախսերը։ Դրանք պատճառահետևանքային ապացույց չեն։",
    warningSmall:"Նմուշը դեռ չափազանց փոքր է հավաստի վիճակագրական եզրակացությունների համար։",
    reason_NOT_ENOUGH_EVENTS:"100-ից քիչ նոր դիտարկում",
    reason_NOT_ENOUGH_TIME:"24 ժամը դեռ չի լրացել",
    reason_PARTIAL_WINDOW:"Տեսանելի են միայն վերջին 120 դիտարկումները",
    reason_STALE_SOURCE:"Աղբյուրը հնացել է",
    reason_SOURCE_CLOCK_SKEW:"Ժամերի բացասական շեղումներ",
    reason_SAMPLING_GAPS:"4 րոպեից ավելի ընդմիջումներ",
    reason_LOW_CAPTURE_COVERAGE:"Րոպեական ծածկույթը ցածր է",
    reason_ACCOUNTING_MISMATCH:"Հաշվի արժեքը չի համապատասխանում դիրքին",
    reason_RISK_LIMIT_ACTIVE:"Ռիսկի սահմանափակումը գործել է",
    reason_NON_EXECUTABLE_MARKS:"Բորսայական կատարվող գինը հաստատված չէ",
    reason_NO_INDEPENDENT_REPLICATION:"Անկախ վերարտադրությունը չկա",
    axis:"ՏԱՐԲԵՐՈՒԹՅՈՒՆ, տ.կ.",m_sma:"SMA 8/21",m_breakout:"Breakout",m_reversion:"Mean reversion",m_hold:"Buy & Hold",m_cash:"Cash",
  },
} as const;
const ids:Record<ForwardPublicModelName,keyof typeof T.en>={
  sma:"m_sma",breakout:"m_breakout","mean-reversion":"m_reversion",
  "buy-hold":"m_hold",cash:"m_cash",
};
const colors:Record<ForwardPublicModelName,string>={sma:"#ff6b58",breakout:"#edece7","mean-reversion":"#7daac9","buy-hold":"#d6b683",cash:"#768b96"};
const percent=(v:number)=>(v>0?"+":"")+v.toFixed(3)+"%";
const pp=(v:number)=>(v>0?"+":"")+v.toFixed(3)+" pp";
const money=(v:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(v);
const boxTip={contentStyle:{background:"#0d1118",border:"1px solid rgba(255,255,255,.18)",borderRadius:10,color:"#fff",fontSize:11}};
function Indicator({ok,bad,title,sub,status}:{ok:boolean;bad?:boolean;title:string;sub:string;status:string}){
  return <div className="flex min-w-0 gap-3 rounded-2xl border border-white/[.08] bg-white/[.02] p-4">
    <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${ok?"bg-[#93bba6]/10 text-[#a2d0b3]":"bg-[#ff705a]/10 text-[#ff9385]"}`}>{ok?<Check className="size-4"/>:<AlertTriangle className="size-4"/>}</div>
    <div className="min-w-0"><p className="text-[11px] font-black tracking-[.04em]">{title}</p><p className="mt-2 text-[11px] leading-6 text-white/45">{sub}</p><p className={`mt-3 font-mono text-[10px] font-bold ${ok?"text-[#a3cdb4]":bad?"text-[#ff9584]":"text-white/50"}`}>{status}</p></div>
  </div>;
}
export function ForwardResearchIntelligence({snapshot,language}:{snapshot:ForwardPublicSnapshot;language:AcademyLanguage}){
  const t=T[language];
  const a=useMemo(()=>analyzeForwardExperiment(snapshot,Date.now()),[snapshot]);
  const plot=useMemo(()=>a.models.map(m=>({
    strategy:t[ids[m.strategy]],value:m.passiveDifferencePp,
    returnPct:m.windowReturnPct,fee:m.lifetimeFeesUsd,
    color:colors[m.strategy],name:m.strategy,
  })),[a,language,t]);
  const reasonText=(r:ReviewReason)=>t[`reason_${r}` as keyof typeof t];
  const label=a.scientificStatus==="COLLECTING"?t.collect:
    a.scientificStatus==="DATA_QUALITY_HOLD"?t.hold:
    a.scientificStatus==="RISK_HALTED"?t.halt:t.descOnly;
  const reconciled=a.models.every(m=>m.ledgerReconciles);
  const eventsEnough=a.allRecordedSamples>=100&&a.experimentAgeHours>=24;
  const qualityOk=reconciled&&!a.reasons.includes("STALE_SOURCE")&&!a.reasons.includes("LOW_CAPTURE_COVERAGE");
  return <section id="forward-science" className="mt-10 min-w-0 border-t border-white/10 pt-10 sm:pt-16">
    <div className="relative min-w-0 overflow-hidden rounded-[22px] border border-[#ff705a]/25 bg-[radial-gradient(ellipse_at_78%_12%,rgba(255,100,78,.1),transparent_55%),linear-gradient(120deg,#14171d,#080b11)] px-5 py-8 sm:px-9 sm:py-12">
      <div className="pointer-events-none absolute -right-6 top-4 select-none font-mono text-[140px] font-black tracking-[-.1em] text-white/[.027] sm:text-[190px]">016</div>
      <p className="relative flex items-center gap-2 font-mono text-[10px] font-black tracking-[.15em] text-[#ff907a]"><FlaskConical className="size-4"/>{t.lab}</p>
      <h2 className="relative mt-7 max-w-5xl text-[clamp(1.9rem,5.1vw,5.3rem)] font-black leading-[.94] tracking-[-.075em]">{t.big}<br/><span className="text-[#ff7562]">{t.sub}</span></h2>
      <p className="relative mt-6 max-w-3xl text-sm leading-8 text-white/50">{t.desc}</p>
      <div className="relative mt-7 flex flex-wrap gap-2">
        <span className="rounded-xl border border-[#ff725c]/35 bg-[#ff725c]/[.09] px-4 py-2 font-mono text-[10px] font-extrabold text-[#ff9b88]">{label}</span>
        <span className="rounded-xl border border-white/10 bg-white/[.045] px-4 py-2 font-mono text-[10px] font-bold text-white/55">{t.notValidated}</span>
      </div>
      <p className="relative mt-4 flex items-center gap-2 text-[11px] text-white/40"><ShieldAlert className="size-4 shrink-0 text-[#ff806e]"/>{t.never}</p>
    </div>
    <div className="mt-4 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        {k:t.observations,v:a.allRecordedSamples.toLocaleString("en-US")},
        {k:t.age,v:a.experimentAgeHours.toFixed(1)+"h"},
        {k:t.visible,v:String(a.observedWindowSamples)},
        {k:t.candidates,v:"3 + 2"},
      ].map(x=><div key={x.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[.025] p-4"><p className="text-[9px] font-bold uppercase leading-5 tracking-[.08em] text-white/45">{x.k}</p><p className="mt-3 font-mono text-2xl font-bold text-white sm:text-3xl">{x.v}</p></div>)}
    </div>
    <section className="mt-4 min-w-0 rounded-2xl border border-white/10 bg-[#0c1016] p-4 sm:p-7">
      <div className="text-[10px] font-black tracking-[.12em] text-[#ff937b]">{t.gate}</div><p className="mt-3 max-w-3xl text-xs leading-7 text-white/45">{t.gateSub}</p>
      <div className="mt-5 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Indicator ok={eventsEnough} title={t.data} sub={t.dataSub} status={eventsEnough?t.pass:t.collecting}/>
        <Indicator ok={qualityOk} title={t.integrity} sub={t.integritySub} status={reconciled?t.yes:t.no}/>
        <Indicator ok={false} title={t.execution} sub={t.executionSub} status={t.needed}/>
        <Indicator ok={false} title={t.independence} sub={t.independenceSub} status={t.needed}/>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">{a.reasons.map(r=><span key={r} className={`rounded-lg border px-3 py-2 text-[10px] leading-5 ${r==="ACCOUNTING_MISMATCH"||r==="STALE_SOURCE"?"border-[#ff705a]/40 bg-[#ff705a]/10 text-[#ff9a8d]":"border-white/10 bg-white/[.02] text-white/50"}`}>{reasonText(r)}</span>)}</div>
    </section>
    <div className="mt-4 flex min-w-0 flex-col gap-5 rounded-2xl border border-[#ff705a]/20 bg-[linear-gradient(112deg,rgba(255,111,87,.065),rgba(255,111,87,.005))] p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 max-w-4xl">
        <p className="flex items-center gap-2 font-mono text-[10px] font-extrabold tracking-[.13em] text-[#ff927e]"><Waypoints className="size-4"/>{t.bridgeTag}</p>
        <h3 className="mt-3 text-lg font-black tracking-[-.04em] text-white sm:text-xl">{t.bridgeTitle}</h3>
        <p className="mt-3 text-xs leading-7 text-white/50">{t.bridgeText}</p>
      </div>
      <Link to="/frontier" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#ff7965]/30 bg-[#ff7965]/[.085] px-5 text-[11px] font-bold text-[#ffab9b] hover:border-[#ff7965]/60 hover:bg-[#ff7965]/15">{t.bridgeLink}<ArrowRight className="size-4"/></Link>
    </div>
    <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-2">
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
        <div className="p-5 sm:p-7"><p className="flex items-center gap-2 text-[10px] font-black tracking-[.1em] text-[#ff927e]"><ChartNoAxesCombined className="size-4"/>{t.advantage}</p><p className="mt-3 text-xs leading-7 text-white/45">{t.advantageSub}</p></div>
        <div className="h-[270px] min-w-0 px-1 pb-3 sm:h-[345px] sm:px-4"><ResponsiveContainer width="100%" height="100%"><LineChart data={a.series} margin={{top:12,right:14,bottom:5,left:4}}>
          <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/>
          <XAxis dataKey="sample" axisLine={false} tickLine={false} tick={{fill:"#87909d",fontSize:10}}/>
          <YAxis width={59} axisLine={false} tickLine={false} tick={{fill:"#87909d",fontSize:10}} tickFormatter={v=>Number(v).toFixed(2)+" pp"}/>
          <Tooltip {...boxTip} labelFormatter={v=>`#${v}`} formatter={(v,name)=>[pp(Number(v)),String(name)]}/>
          <ReferenceLine y={0} stroke="#fff" strokeOpacity={.3}/>
          {(["sma","breakout","mean-reversion","buy-hold","cash"] as const).map(id=><Line key={id} name={t[ids[id]]} type="monotone" stroke={colors[id]} strokeWidth={id==="sma"?2.8:1.8} dataKey={id+"-excess"} dot={false} isAnimationActive={false}/>)}
        </LineChart></ResponsiveContainer></div>
        <div className="border-t border-white/[.08] px-5 py-4 text-[10px] leading-6 text-white/45">{a.sampleCoverage==="TRAILING_120_ONLY"?t.history:t.all}</div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
        <div className="p-5 sm:p-7"><p className="flex items-center gap-2 text-[10px] font-black tracking-[.1em] text-[#ff927e]"><Scale className="size-4"/>{t.comparisons}</p><p className="mt-3 text-xs leading-7 text-white/45">{t.comparisonsSub}</p></div>
        <div className="h-[270px] min-w-0 px-1 pb-3 sm:h-[345px] sm:px-4"><ResponsiveContainer width="100%" height="100%"><BarChart data={plot} layout="vertical" margin={{top:3,right:19,bottom:3,left:6}}>
          <CartesianGrid horizontal={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="4 7"/>
          <YAxis dataKey="strategy" type="category" width={106} axisLine={false} tickLine={false} tick={{fill:"#a5afbb",fontSize:10}}/>
          <XAxis type="number" axisLine={false} tickLine={false} tick={{fill:"#87909d",fontSize:10}} tickFormatter={v=>Number(v).toFixed(2)+" pp"}/>
          <ReferenceLine x={0} stroke="#fff" strokeOpacity={.4}/>
          <Tooltip {...boxTip} cursor={{fill:"rgba(255,255,255,.035)"}} formatter={v=>[pp(Number(v)),t.position]}/>
          <Bar dataKey="value" radius={[0,3,3,0]} barSize={20} isAnimationActive={false}>{plot.map((d,i)=><Cell key={i} fill={d.color}/>)}</Bar>
        </BarChart></ResponsiveContainer></div>
        <div className="grid grid-cols-2 border-t border-white/[.08] text-center sm:grid-cols-3">{[
          {k:t.cash,v:money(a.models.find(m=>m.strategy==="cash")?.lastEquityUsd??0)},
          {k:t.position,v:pp(a.models.find(m=>m.strategy==="sma")?.passiveDifferencePp??0)},
          {k:t.return,v:percent(a.models.find(m=>m.strategy==="buy-hold")?.windowReturnPct??0)},
        ].map(x=><div key={x.k} className="p-4"><p className="text-[10px] leading-5 text-white/45">{x.k}</p><p className="mt-2 font-mono text-[13px] font-bold">{x.v}</p></div>)}</div>
      </article>
    </div>
    <div className="mt-4 min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1117]">
      <div className="border-b border-white/10 px-5 py-5 sm:px-7"><p className="text-[10px] font-black tracking-[.12em] text-[#ff927f]">ACCOUNT-BY-ACCOUNT · VIRTUAL RECONCILIATION</p><p className="mt-2 text-[11px] leading-6 text-white/45">{t.explain}</p></div>
      <div className="grid min-w-0 gap-px bg-white/[.055] md:grid-cols-2 xl:grid-cols-5">{a.models.map(m=><div key={m.strategy} className="min-w-0 bg-[#0c1117] p-5">
        <div className="flex items-center gap-2 text-[12px] font-black"><span className="size-2.5 shrink-0 rounded-full" style={{background:colors[m.strategy]}}/>{t[ids[m.strategy]]}</div>
        <p className="mt-5 font-mono text-2xl font-bold">{money(m.lastEquityUsd)}</p>
        <p className="mt-2 font-mono text-xs text-white/45">{t.return}: <span className={m.windowReturnPct<0?"text-[#ff9487]":"text-[#c7ddce]"}>{percent(m.windowReturnPct)}</span></p>
        <div className="mt-5 space-y-2 border-t border-white/[.08] pt-4 font-mono text-[10px] leading-6 text-white/50">
          <div className="flex justify-between gap-2"><span>{t.position}</span><b className="text-white/80">{pp(m.passiveDifferencePp)}</b></div>
          <div className="flex justify-between gap-2"><span>{t.fees}</span><b className="text-white/80">{money(m.lifetimeFeesUsd)}</b></div>
          <div className="flex justify-between gap-2"><span>{t.exposure}</span><b className="text-white/80">{m.exposedSampleSharePct.toFixed(0)}%</b></div>
          <div className="flex justify-between gap-2"><span>{t.drawdown}</span><b className="text-white/80">{m.peakToValleyDrawdownPctInWindow.toFixed(2)}%</b></div>
          <div className="flex justify-between gap-2"><span>{t.reconcile}</span><b className={m.ledgerReconciles?"text-[#99caad]":"text-[#ff907e]"}>{m.ledgerReconciles?t.yes:t.no}</b></div>
        </div>
      </div>)}</div>
    </div>
    <div className="mt-4 flex items-start gap-4 rounded-2xl border border-[#ff705a]/25 bg-[#ff705a]/[.035] p-5 sm:p-7"><ShieldAlert className="mt-1 size-6 shrink-0 text-[#ff947e]"/><div><h3 className="text-xs font-black tracking-[.12em] text-[#ff9580]">{t.notEdge}</h3><p className="mt-3 text-xs leading-7 text-white/55">{t.explain}</p>{a.allRecordedSamples<100&&<p className="mt-3 text-[11px] font-semibold text-[#ffab9c]">{t.warningSmall}</p>}</div></div>
  </section>;
}
