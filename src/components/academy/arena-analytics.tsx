import {useMemo} from "react";
import {Activity,BarChart3,ChartNoAxesCombined,CircleDot,FlaskConical,ShieldCheck,ShieldAlert,Timer,TrendingDown,TrendingUp} from "lucide-react";
import {
  Area,AreaChart,Bar,BarChart,CartesianGrid,Cell,Line,LineChart,
  ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis,
} from "recharts";
import type {AcademyLanguage} from "@/lib/academy-language";
import type {ArenaState,ArenaStrategy} from "@/domain/education/paper-arena";
import {calculateArenaTelemetry} from "@/domain/education/arena-analytics";

type Props={state:ArenaState;active:ArenaStrategy;language:AcademyLanguage};
const T={
  ru:{
    tag:"VETO / QUANTITATIVE OBSERVATORY",title:"АНАТОМИЯ РЕЗУЛЬТАТА.",sub:"Не только итоговая прибыль. Исследуем, как модель ведёт себя во время потерь, как часто теряет деньги и насколько отличается от простого владения активом.",
    historical:"ИСТОРИЯ · НЕ LIVE",costs:"ПОСЛЕ МОДЕЛЬНЫХ РАСХОДОВ",
    depth:"ГЛУБИНА ПРОСАДКИ",depthSub:"Отставание виртуального капитала от собственного исторического максимума; ниже нуля — потеря от пика.",
    relative:"ДОХОДНОСТЬ ПРОТИВ BUY & HOLD",relativeSub:"Разница накопленной доходности в процентных пунктах. Положительный отрезок не доказывает существование alpha.",
    distribution:"РАСПРЕДЕЛЕНИЕ ПОШАГОВЫХ ДОХОДНОСТЕЙ",distributionSub:"Количество пройденных свечей с соответствующей виртуальной доходностью за шаг; сгруппировано по корзинам.",
    tape:"ИСПОЛНЕНИЯ МОДЕЛИ",tapeSub:"Последние условные заполнения заявок по следующему закрытию свечи.",
    dd:"Максимальная просадка",underwater:"Свечей ниже пика",best:"Лучший шаг",worst:"Худший шаг",positive:"Положительных шагов",edge:"К пассивному владению",
    position:"ЭКСПЕРИМЕНТАЛЬНЫЕ ДАННЫЕ",positiveLine:"Лучше пассивного владения",negativeLine:"Хуже пассивного владения",
    active:"Выбранная модель",baseline:"Пассивное удержание",
    none:"Пока нет исполнений. Запусти последовательный реплей.",
    footer:"Все значения рассчитаны исключительно из раскрытой части виртуального исторического счёта. Отбор победителя по этим же графикам — исследовательская разведка, не независимая проверка, не доказательство доходности и не рекомендация к реальной торговле.",
    buy:"ПОКУПКА",sell:"ПРОДАЖА",fee:"Комиссия",price:"Условная цена",
    unit:"виртуальные доллары",bars:"свечей",events:"исполнений",
  },
  en:{
    tag:"VETO / QUANTITATIVE OBSERVATORY",title:"ANATOMY OF THE OUTCOME.",sub:"Beyond a final profit figure. Inspect underwater capital, single-bar outcomes, and the gap from holding the underlying asset.",
    historical:"HISTORY · NOT LIVE",costs:"AFTER SIMULATED COSTS",
    depth:"DRAWDOWN PROFILE",depthSub:"Distance from the virtual equity's own running peak. Negative means below the previous peak.",
    relative:"EXCESS VS BUY & HOLD",relativeSub:"Difference in cumulative returns, percentage points. Positive observations are not proof of alpha.",
    distribution:"DISTRIBUTION OF BAR-TO-BAR RETURNS",distributionSub:"Number of historically revealed bars in each virtual step-return bin.",
    tape:"MODEL EXECUTION TAPE",tapeSub:"Latest hypothetical next-close fills for the currently focused model.",
    dd:"Max drawdown",underwater:"Bars underwater",best:"Best step",worst:"Worst step",positive:"Positive steps",edge:"Vs buy and hold",
    position:"EXPERIMENTAL OBSERVATIONS",positiveLine:"Above passive benchmark",negativeLine:"Below passive benchmark",
    active:"Selected model",baseline:"Buy and hold",
    none:"No fills yet. Advance the chronological replay.",
    footer:"All values use only revealed historical virtual equity. Selecting the winner based on these same charts is exploratory, not an independent test, proof of future profitability or trading advice.",
    buy:"BUY",sell:"SELL",fee:"Fee",price:"Hypothetical fill",
    unit:"virtual USD",bars:"bars",events:"fills",
  },
  hy:{
    tag:"VETO / QUANTITATIVE OBSERVATORY",title:"ԱՐԴՅՈՒՆՔԻ ՎԵՐԼՈՒԾՈՒԹՅՈՒՆ։",sub:"Ոչ միայն վերջնական շահույթը։ Ուսումնասիրում ենք նվազումները, մեկ մոմի արդյունքները և տարբերությունը պասիվ պահումից։",
    historical:"ՊԱՏՄՈՒԹՅՈՒՆ · ՈՉ LIVE",costs:"ՊԱՅՄԱՆԱԿԱՆ ԾԱԽՍԵՐԻՑ ՀԵՏՈ",
    depth:"ԱՆԿՄԱՆ ԳՐԱՖԻԿ",depthSub:"Վիրտուալ կապիտալի շեղումը սեփական նախկին առավելագույնից։",
    relative:"ՏԱՐԲԵՐՈՒԹՅՈՒՆ BUY & HOLD-ԻՑ",relativeSub:"Կուտակային եկամտաբերությունների տարբերությունը տոկոսային կետերով։",
    distribution:"ՄԵԿ ՔԱՅԼԻ ԱՐԴՅՈՒՆՔՆԵՐԻ ԲԱՇԽՈՒՄ",distributionSub:"Յուրաքանչյուր վիրտուալ եկամտաբերության միջակայքում դիտարկված մոմերի քանակը։",
    tape:"ՄՈԴԵԼԻ ՊԱՅՄԱՆԱԿԱՆ ԳՈՐԾԱՐՔՆԵՐ",tapeSub:"Հաջորդ մոմի պայմանական փակման գնով կատարված վերջին գործարքները։",
    dd:"Առավելագույն անկում",underwater:"Մոմեր գագաթից ցածր",best:"Լավագույն քայլ",worst:"Վատագույն քայլ",positive:"Դրական քայլեր",edge:"Ընդդեմ Buy & Hold",
    position:"ՓՈՐՁԱՐԱՐԱԿԱՆ ԴԻՏԱՐԿՈՒՄՆԵՐ",positiveLine:"Պասիվից բարձր",negativeLine:"Պասիվից ցածր",
    active:"Ընտրված մոդել",baseline:"Պասիվ պահում",
    none:"Դեռ գործարքներ չկան։ Սկսիր պատմական փորձը։",
    footer:"Բոլոր արժեքները հաշվարկվում են միայն դիտված պատմական վիրտուալ արդյունքներով։ Սա անկախ փորձարկում կամ ապացուցված եկամտաբերություն չէ։",
    buy:"ԳՆՈՒՄ",sell:"ՎԱՃԱՌՔ",fee:"Վճար",price:"Պայմանական գին",
    unit:"վիրտուալ USD",bars:"մոմեր",events:"գործարքներ",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

const colors={hot:"#ff6958",passive:"#9ba7bb",positive:"#b9ddcf",negative:"#ff8a75"};
function dollars(value:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(value);}
function signed(n:number){return (n>0?"+":"")+n.toFixed(2)+"%";}
function RailStat({label,value,accent=false}:{label:string;value:string;accent?:boolean}){
  return <div className="min-w-0 border-l border-white/10 pl-4 first:border-l-0 first:pl-0">
    <div className="text-[9px] font-bold uppercase tracking-[.11em] text-white/40">{label}</div>
    <div className={`mt-2 break-all font-mono text-lg font-semibold tracking-[-.04em] sm:text-xl ${accent?"text-[#ff8a75]":"text-white/85"}`}>{value}</div>
  </div>;
}
const tooltipStyle={
  contentStyle:{background:"#0b1016",border:"1px solid rgba(255,255,255,.16)",borderRadius:12,color:"#e4e8ee",fontSize:12,padding:"9px 12px"},
  labelStyle:{color:"#94a0ac",paddingBottom:7},
  cursor:{stroke:"rgba(255,255,255,.23)",strokeDasharray:"4 4"},
};
export function ArenaAnalytics({state,active,language}:Props){
  const t=T[language];
  const a=useMemo(()=>calculateArenaTelemetry(state,active),[state,active]);
  const fill=state.sessions[active].fills;
  const recent=[...fill].reverse().slice(0,7);
  return <section id="arena-observatory" className="mt-8 min-w-0 border-t border-white/10 pt-9 sm:pt-12">
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
      <div className="max-w-4xl">
        <div className="flex items-center gap-2 text-[10px] font-black tracking-[.2em] text-[#ff7d69]"><FlaskConical className="size-4"/>{t.tag}</div>
        <h2 className="mt-4 break-words text-[clamp(1.8rem,5vw,3.8rem)] font-black leading-[.97] tracking-[-.066em]">{t.title}</h2>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-white/55">{t.sub}</p>
      </div>
      <div className="flex flex-wrap gap-2"><span className="rounded-full border border-white/10 bg-white/[.035] px-3 py-2 text-[10px] font-extrabold tracking-[.06em] text-white/60">{t.historical}</span><span className="rounded-full border border-[#ff6958]/30 bg-[#ff6958]/10 px-3 py-2 text-[10px] font-extrabold tracking-[.06em] text-[#ff9b8e]">{t.costs}</span></div>
    </div>
    <div className="mt-6 grid min-w-0 grid-cols-2 gap-y-6 rounded-2xl border border-white/10 bg-[linear-gradient(120deg,#11151b,#0b0f14)] p-5 sm:grid-cols-3 lg:grid-cols-6">
      <RailStat label={t.dd} value={a.maxDrawdownPct.toFixed(2)+"%"} accent={a.maxDrawdownPct>10}/>
      <RailStat label={t.underwater} value={a.underwaterBars+" / "+a.n}/>
      <RailStat label={t.best} value={signed(a.bestStepPct)}/>
      <RailStat label={t.worst} value={signed(a.worstStepPct)} accent={a.worstStepPct<0}/>
      <RailStat label={t.positive} value={a.positiveStepSharePct.toFixed(1)+"%"}/>
      <RailStat label={t.edge} value={signed(a.excessEndPctPoints)} accent={a.excessEndPctPoints<0}/>
    </div>
    <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-2">
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1016]">
        <div className="border-b border-white/[.07] px-5 py-5 sm:px-6"><div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.13em] text-white/65"><TrendingDown className="size-4 text-[#ff8574]"/>{t.depth}</div><p className="mt-2 max-w-xl text-xs leading-6 text-white/40">{t.depthSub}</p></div>
        <div className="relative h-[240px] w-full px-1 pb-2 pt-5 sm:h-[295px] sm:px-3">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={a.points} margin={{top:7,right:9,bottom:5,left:1}}>
              <defs><linearGradient id="veto-area-dd" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={colors.hot} stopOpacity=".035"/><stop offset="100%" stopColor={colors.hot} stopOpacity=".27"/></linearGradient></defs>
              <CartesianGrid stroke="#ffffff" strokeOpacity={.065} strokeDasharray="3 7" vertical={false}/>
              <XAxis dataKey="step" type="number" domain={["dataMin","dataMax"]} tickLine={false} axisLine={false} tick={{fill:"#73808e",fontSize:10}} minTickGap={24}/>
              <YAxis tickFormatter={n=>n+"%"} width={47} tickLine={false} axisLine={false} tick={{fill:"#73808e",fontSize:10}}/>
              <Tooltip {...tooltipStyle} labelFormatter={v=>`#${v}`} formatter={(v,n)=>[Number(v).toFixed(2)+"%",n==="drawdownPct"?t.active:t.baseline]}/>
              <ReferenceLine y={0} stroke="rgba(255,255,255,.25)"/>
              <Area type="monotone" dataKey="drawdownPct" name={t.active} stroke={colors.hot} strokeWidth={2.4} fill="url(#veto-area-dd)" dot={false} isAnimationActive={false}/>
              <Area type="monotone" dataKey="benchmarkDrawdownPct" name={t.baseline} stroke={colors.passive} strokeWidth={1.4} strokeOpacity={.7} strokeDasharray="5 5" fill="transparent" dot={false} isAnimationActive={false}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-4 border-t border-white/[.065] px-5 py-3 text-[10px] font-mono text-white/45"><span><i className="mr-2 inline-block h-[3px] w-5 align-middle" style={{backgroundColor:colors.hot}}/>{t.active}</span><span><i className="mr-2 inline-block h-[3px] w-5 align-middle" style={{backgroundColor:colors.passive}}/>{t.baseline}</span></div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1016]">
        <div className="border-b border-white/[.07] px-5 py-5 sm:px-6"><div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.13em] text-white/65"><ChartNoAxesCombined className="size-4 text-[#ff8574]"/>{t.relative}</div><p className="mt-2 max-w-xl text-xs leading-6 text-white/40">{t.relativeSub}</p></div>
        <div className="relative h-[240px] w-full px-1 pb-2 pt-5 sm:h-[295px] sm:px-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={a.points} margin={{top:7,right:9,bottom:5,left:1}}>
              <CartesianGrid stroke="#ffffff" strokeOpacity={.065} strokeDasharray="3 7" vertical={false}/>
              <XAxis dataKey="step" type="number" domain={["dataMin","dataMax"]} tickLine={false} axisLine={false} tick={{fill:"#73808e",fontSize:10}} minTickGap={24}/>
              <YAxis tickFormatter={n=>n+"pp"} width={50} tickLine={false} axisLine={false} tick={{fill:"#73808e",fontSize:10}}/>
              <Tooltip {...tooltipStyle} labelFormatter={v=>`#${v}`} formatter={v=>[Number(v).toFixed(3)+" pp",t.relative]}/>
              <ReferenceLine y={0} stroke="#c8d3df" strokeOpacity={.38} strokeDasharray="6 6"/>
              <Line type="monotone" dataKey="excessPctPoints" stroke={colors.hot} strokeWidth={2.8} dot={false} activeDot={{r:4,fill:colors.hot}} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-4 border-t border-white/[.065] px-5 py-3 text-[10px] font-mono text-white/45"><span className="text-[#c5dbcf]">↑ {t.positiveLine}</span><span className="text-[#ff917f]">↓ {t.negativeLine}</span></div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1016]">
        <div className="border-b border-white/[.07] px-5 py-5 sm:px-6"><div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.13em] text-white/65"><BarChart3 className="size-4 text-[#ff8574]"/>{t.distribution}</div><p className="mt-2 max-w-xl text-xs leading-6 text-white/40">{t.distributionSub}</p></div>
        <div className="relative h-[255px] w-full px-1 pb-2 pt-5 sm:h-[310px] sm:px-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={a.histogram} margin={{top:7,right:9,bottom:10,left:1}} barCategoryGap="20%">
              <CartesianGrid stroke="#ffffff" strokeOpacity={.065} strokeDasharray="3 7" vertical={false}/>
              <XAxis dataKey="range" tick={{fill:"#9ba3ae",fontSize:9}} tickLine={false} axisLine={false} interval={0} angle={-19} textAnchor="end" height={52}/>
              <YAxis allowDecimals={false} width={38} tickLine={false} axisLine={false} tick={{fill:"#73808e",fontSize:10}}/>
              <Tooltip {...tooltipStyle} formatter={v=>[Number(v)+" "+t.bars,t.position]}/>
              <Bar dataKey="count" minPointSize={0} radius={[4,4,0,0]} isAnimationActive={false}>
                {a.histogram.map((bin,i)=><Cell key={bin.range} fill={i<3?"#c27372":i===3?"#65717e":"#a2bbad"} fillOpacity={i === 3 ? 0.64 : 0.89}/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="border-t border-white/[.065] px-5 py-3 font-mono text-[10px] text-white/45">{t.historical} · n={a.n} {t.bars}</div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0c1016]">
        <div className="border-b border-white/[.07] px-5 py-5 sm:px-6"><div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.13em] text-white/65"><CircleDot className="size-4 text-[#ff8574]"/>{t.tape}</div><p className="mt-2 max-w-xl text-xs leading-6 text-white/40">{t.tapeSub}</p></div>
        <div className="max-h-[295px] min-h-[255px] overflow-y-auto px-4 py-2 sm:min-h-[310px] sm:px-6">
          {recent.length===0?<div className="flex h-[240px] flex-col items-center justify-center gap-3 text-center text-sm text-white/35"><Timer className="size-9 text-white/15"/>{t.none}</div>:
          <div className="divide-y divide-white/[.06]">{recent.map((f,index)=><div key={f.id} className="flex items-center gap-3 py-3">
            <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl border text-xs font-black ${f.side==="BUY"?"border-[#9abca8]/30 bg-[#a2bbad]/10 text-[#b4dbbc]":"border-[#ff8574]/25 bg-[#ff8574]/10 text-[#ff9889]"}`}>{f.side==="BUY"?<TrendingUp className="size-4"/>:<TrendingDown className="size-4"/>}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2 text-[11px] font-bold"><span>{f.side==="BUY"?t.buy:t.sell}</span><span className="font-mono text-white/35">#{fill.length-index}</span></div><div className="mt-1 font-mono text-[10px] text-white/45">{new Date(f.time).toISOString().slice(0,16).replace("T"," ")} UTC · {f.provenance}</div></div>
            <div className="shrink-0 text-right"><div className="font-mono text-sm font-bold text-white/80">{dollars(f.price)}</div><div className="mt-1 font-mono text-[10px] text-white/45">{t.fee}: {dollars(f.feeUsd)}</div></div>
          </div>)}</div>}
        </div>
        <div className="border-t border-white/[.065] px-5 py-3 font-mono text-[10px] text-white/45">{fill.length} {t.events} · {t.unit}</div>
      </article>
    </div>
    <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#ff6958]/20 bg-[#ff6958]/[.045] p-5 text-xs leading-7 text-white/55"><ShieldAlert className="mt-1 size-5 shrink-0 text-[#ff8979]"/>{t.footer}</div>
  </section>;
}
