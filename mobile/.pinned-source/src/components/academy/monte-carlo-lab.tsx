import { AcademyMontePractice } from "@/components/academy/academy-five-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import {useMemo,useState} from "react";
import {Activity,AlertTriangle,BarChart3,BookOpenText,RotateCcw} from "lucide-react";
import type {AcademyLanguage} from "@/lib/academy-language";
import {simulateRiskPaths,type RiskAssumptions} from "@/domain/education/monte-carlo-math";

const INITIAL:RiskAssumptions={winProbabilityPct:55,stakePct:5,payoutMultiple:1,feeBpsOfEquity:10,tradeCount:100,seed:42};
const FIELDS:{key:keyof RiskAssumptions;min:number;max:number;step:number}[]=[
  {key:"winProbabilityPct",min:20,max:80,step:1},
  {key:"stakePct",min:1,max:30,step:1},
  {key:"payoutMultiple",min:.2,max:4,step:.1},
  {key:"feeBpsOfEquity",min:0,max:50,step:1},
  {key:"tradeCount",min:10,max:200,step:10},
  {key:"seed",min:1,max:100000,step:1},
];
const T={
  ru:{
    kicker:"RISK LAB / 007",title:"400 путей капитала. Ни одного обещания прибыли.",
    description:"Monte Carlo на полностью синтетических независимых исходах. Измени долю ставки, вероятность выигрыша, выплаты и расходы — и исследуй распределение просадок. Никаких реальных котировок.",
    winProbabilityPct:"Условная вероятность выигрыша · %",stakePct:"Доля капитала под риском · %",payoutMultiple:"Чистый выигрыш на 1 поставленную единицу · x",feeBpsOfEquity:"Издержки от капитала за раунд · bps",tradeCount:"Число раундов",seed:"Seed воспроизведения",
    reset:"Сбросить",paths:"СМОДЕЛИРОВАНО 400 ПУТЕЙ",terminalMedian:"Медиана в конце",terminalP10:"10-й процентиль конечного капитала",expected:"Средний конечный капитал · теоретический",
    hit:"Касание ≤50% от первоначального капитала",var95:"95% VaR · терминальный убыток",es95:"95% Expected Shortfall",drawdown:"Средняя максимальная просадка",kelly:"Kelly · теоретическая доля",
    p10:"Нижний диапазон / p10",p50:"Медиана / p50",p90:"Верхний диапазон / p90",chart:"РАСПРЕДЕЛЕНИЕ УЧЕБНЫХ ПУТЕЙ · УРОВЕНЬ КАПИТАЛА",
    warningTitle:"ЭТО НЕ ВЕРОЯТНОСТЬ РЕАЛЬНОГО БАНКРОТСТВА",
    warning:"Убыток в модели означает потерю только поставленной доли капитала, не реальную маржу или ликвидацию. Исходы независимы, не учитывают корреляции, разрывы цен, долги, блокировки средств и биржевые условия. Комиссия здесь — доля капитала, а НЕ notional позиции. Kelly вычисляется из придуманной вероятности и НЕ рекомендует размер позиции.",
    note:"VaR/ES рассчитаны по терминальному L = 100×(1−Final/Initial). Отрицательные значения означают модельную прибыль на данном квантиле, не отсутствие риска. Частота пересечения 50%-го порога — по любому моменту пути. Seed делает расчёт повторяемым, но не прогнозным.",
    learn:"Читать главу 24 · Monte Carlo без иллюзий",
  },
  en:{
    kicker:"RISK LAB / 007",title:"400 equity paths. Zero profit promises.",
    description:"Monte Carlo with entirely synthetic independent outcomes. Adjust stake, assumed win probability, payout and costs to explore distributions of drawdowns. No live market prices.",
    winProbabilityPct:"Assumed win probability · %",stakePct:"Fraction of equity wagered · %",payoutMultiple:"Net win per stake unit · x",feeBpsOfEquity:"Per-round cost as equity fraction · bps",tradeCount:"Number of rounds",seed:"Reproducible seed",
    reset:"Reset",paths:"400 MODEL PATHS",terminalMedian:"Median terminal equity",terminalP10:"10th percentile terminal equity",expected:"Expected terminal equity · theoretical",
    hit:"Ever touches ≤50% of initial equity",var95:"95% VaR · terminal loss",es95:"95% Expected Shortfall",drawdown:"Mean maximum drawdown",kelly:"Kelly · theoretical fraction",
    p10:"Lower band / p10",p50:"Median / p50",p90:"Upper band / p90",chart:"ILLUSTRATIVE PATH DISTRIBUTION · EQUITY",
    warningTitle:"NOT A REAL-WORLD BANKRUPTCY PROBABILITY",
    warning:"A loss forfeits only the hypothetical fraction wagered. This does NOT model real margin/liquidation, correlated losses, gaps, debts, frozen accounts or venue rules. Fees are a fraction of equity, NOT trade notional. Kelly uses invented probabilities and is NOT a position size recommendation.",
    note:"VaR/ES use terminal L = 100×(1−Final/Initial). Negative values can mean gain at that quantile, not risk-free outcomes. Threshold frequency checks any point in the path. A seed adds reproducibility, not predictive validity.",
    learn:"Read chapter 24 · Monte Carlo without illusions",
  },
  hy:{
    kicker:"RISK LAB / 007",title:"400 կապիտալի ուղի։ Առանց շահույթի խոստումների։",
    description:"Monte Carlo՝ ամբողջությամբ սինթետիկ և անկախ ելքերով։ Փոխի՛ր խաղադրույքի բաժինը, ենթադրյալ հավանականությունը և ծախսերը։ Իրական շուկայական տվյալներ չեն օգտագործվում։",
    winProbabilityPct:"Պայմանական հաղթանակի հավանականություն · %",stakePct:"Կապիտալի վտանգվող բաժին · %",payoutMultiple:"Զուտ շահույթ / վտանգված միավոր · x",feeBpsOfEquity:"Վճար յուրաքանչյուր ռաունդում · bps",tradeCount:"Ռաունդների քանակ",seed:"Կրկնելի seed",
    reset:"Վերականգնել",paths:"400 ՊԱՅՄԱՆԱԿԱՆ ՈՒՂԻ",terminalMedian:"Վերջնական կապիտալի մեդիան",terminalP10:"Վերջնական կապիտալի 10-րդ պերսենտիլ",expected:"Տեսական միջին վերջնական կապիտալ",
    hit:"Սկզբնականի ≤50%-ին գոնե մեկ անգամ հասել է",var95:"95% VaR · վերջնական կորուստ",es95:"95% Expected Shortfall",drawdown:"Միջին առավելագույն անկում",kelly:"Kelly · տեսական բաժին",
    p10:"Ստորին սահման / p10",p50:"Մեդիան / p50",p90:"Վերին սահման / p90",chart:"ՊԱՅՄԱՆԱԿԱՆ ԿԱՊԻՏԱԼԻ ԲԱՇԽՈՒՄ",
    warningTitle:"ՍԱ ԻՐԱԿԱՆ ՍՆԱՆԿՈՒԹՅԱՆ ՀԱՎԱՆԱԿԱՆՈՒԹՅՈՒՆ ՉԷ",
    warning:"Պարտության դեպքում կորչում է միայն մոդելի վտանգվող բաժինը։ Չեն հաշվարկվում իրական մարժան, պարտքերը, գների թռիչքները, փոխկապակցված կորուստները և բորսայի պայմանները։ Վճարը կապիտալի, ոչ notional դիրքի բաժինն է։ Kelly-ն իրական դիրքի չափի խորհուրդ չէ։",
    note:"VaR/ES-ը հաշվարկվում են վերջնական L = 100×(1−Final/Initial) կորուստով։ Բացասական արժեքը կարող է նշանակել մոդելային շահույթ, ոչ ռիսկի բացակայություն։ Seed-ը ապահովում է կրկնելիություն, ոչ կանխատեսման ճշտություն։",
    learn:"Կարդալ 24-րդ գլուխը · Monte Carlo",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

const format=(value:number,digits=2)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(value);
function Metric({title,value,accent=false}:{title:string;value:string;accent?:boolean}){
  return <div className="min-w-0 border-b border-white/10 pb-4">
    <div className="min-h-9 break-words text-[11px] leading-5 text-white/50">{title}</div>
    <div className={`mt-2 break-all font-mono text-xl font-bold sm:text-[25px] ${accent?"text-[#d58fa5]":"text-white"}`}>{value}</div>
  </div>;
}
function RiskBands({bands}:{bands:{step:number;p10:number;p50:number;p90:number}[]}){
  const w=660,h=245,pad=18;
  const values=bands.flatMap(x=>[x.p10,x.p90]);
  const lowest=Math.min(0,...values),highest=Math.max(105,...values),span=Math.max(1,highest-lowest);
  const x=(step:number)=>pad+step/(bands[bands.length-1]?.step||1)*(w-2*pad);
  const y=(eq:number)=>h-pad-(eq-lowest)/span*(h-2*pad);
  const line=(key:"p10"|"p50"|"p90")=>bands.map(b=>`${x(b.step).toFixed(2)},${y(b[key]).toFixed(2)}`).join(" ");
  const envelope=bands.map(b=>`${x(b.step).toFixed(2)},${y(b.p90).toFixed(2)}`).concat([...bands].reverse().map(b=>`${x(b.step).toFixed(2)},${y(b.p10).toFixed(2)}`)).join(" ");
  return <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Synthetic 10th, median and 90th equity percentile trajectories"
    className="mt-5 block aspect-[2.65/1] w-full min-w-0 rounded-xl border border-white/10 bg-[#08090b]">
    {[.25,.5,.75].map(p=><line key={p} x1={pad} x2={w-pad} y1={pad+p*(h-2*pad)} y2={pad+p*(h-2*pad)} stroke="white" strokeOpacity=".13" strokeDasharray="3 5"/>)}
    <polygon points={envelope} fill="#a95270" fillOpacity=".11"/>
    <polyline points={line("p10")} fill="none" stroke="#a95270" strokeOpacity=".55" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/>
    <polyline points={line("p90")} fill="none" stroke="#a95270" strokeOpacity=".55" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/>
    <polyline points={line("p50")} fill="none" stroke="#a95270" strokeWidth="2.7" vectorEffect="non-scaling-stroke"/>
    <line x1={pad} x2={w-pad} y1={y(50)} y2={y(50)} stroke="white" strokeOpacity=".45" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>
  </svg>;
}
export function AcademyMonteCarloLab({language}:{language:AcademyLanguage}){
  const t=T[language];const [config,setConfig]=useState<RiskAssumptions>(INITIAL);
  const r=useMemo(()=>simulateRiskPaths(config,400),[config]);
  return <section id="monte-carlo-lab" className="mt-16 min-w-0 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.16em] text-[#a95270]"><Activity className="size-4"/>{t.kicker}</div>
    <h2 className="mt-4 max-w-5xl break-words text-3xl font-black tracking-[-.05em] sm:text-5xl">{t.title}</h2>
    <AcademyLabIntro lab="monte" language={language} details={t.description}/>
    <div className="mt-8 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[10px] font-bold tracking-[.16em] text-[#d58fa5]">{t.paths}</span>
          <button type="button" onClick={()=>setConfig(INITIAL)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-semibold text-white/60 hover:bg-white/5"><RotateCcw className="size-4"/>{t.reset}</button>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          {FIELDS.map(f=><label key={f.key} className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-[#0b0c0f] p-3">
            <span className="min-h-10 text-[11px] leading-5 text-white/60">{t[f.key]}</span>
            <input aria-label={t[f.key]} type="number" inputMode="decimal" value={config[f.key]} min={f.min} max={f.max} step={f.step}
              onChange={e=>{const next=Number(e.target.value);if(Number.isFinite(next))setConfig(prev=>({...prev,[f.key]:Math.min(f.max,Math.max(f.min,next))}));}}
              className="w-full min-w-0 bg-transparent font-mono text-lg font-bold text-white outline-none focus:text-[#a95270]"/>
          </label>)}
        </div>
        <div className="mt-5 flex gap-3 rounded-xl border border-[#a95270]/20 bg-[#a95270]/[.045] p-4">
          <AlertTriangle className="mt-1 size-4 shrink-0 text-[#a95270]"/>
          <div><div className="text-xs font-bold leading-6 text-[#d58fa5]">{t.warningTitle}</div><AcademyLabMore language={language} text={t.warning}/></div>
        </div>
      </div>
      <div className="min-w-0 rounded-2xl border border-[#a95270]/20 bg-[radial-gradient(circle_at_100%_0%,rgba(169,82,112,.10),transparent_55%),#0b0c0f] p-3 min-[380px]:p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] font-bold tracking-[.12em] text-[#a95270]">
          <span>{t.chart}</span><span>n = {r.n} · seed {r.config.seed}</span>
        </div>
        <RiskBands bands={r.bands}/>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-white/55">
          <span>p10 / p90 <i className="ml-2 inline-block h-[2px] w-5 bg-[#a95270]/50 align-middle"/></span>
          <span>p50 <i className="ml-2 inline-block h-[3px] w-5 bg-[#a95270] align-middle"/></span>
          <span>initial 50% <i className="ml-2 inline-block w-5 border-t border-dashed border-white/40 align-middle"/></span>
        </div>
        <div className="mt-8 grid min-w-0 grid-cols-1 gap-4 min-[390px]:grid-cols-2">
          <Metric title={t.terminalMedian} value={format(r.terminalMedianEquity)}/>
          <Metric title={t.terminalP10} value={format(r.terminalP10Equity)} accent/>
          <Metric title={t.expected} value={format(r.expectedTerminalEquity)}/>
          <Metric title={t.hit} value={format(r.pathHitRatePct,1)+"% ("+r.hitCount+"/"+r.n+")"} accent/>
          <Metric title={t.var95} value={format(r.terminalVaR95LossPct)+"%"}/>
          <Metric title={t.es95} value={format(r.terminalES95LossPct)+"%"} accent/>
          <Metric title={t.drawdown} value={format(r.averageMaxDrawdownPct)+"%"}/>
          <Metric title={t.kelly} value={format(r.theoreticalKellyFraction*100,1)+"%"}/>
        </div>
        <AcademyLabMore language={language} text={t.note}/>
      </div>
    </div>
    <AcademyMontePractice key={`${r.config.seed}:${r.config.stakePct}:${r.config.tradeCount}:${r.terminalP10Equity}`}
      language={language} p10={r.terminalP10Equity} n={r.n}
      onExample={()=>setConfig(previous=>({...previous,stakePct:25}))}
      onReset={()=>setConfig(previous=>({...previous,stakePct:5}))}/>
    <a href="/academy/book#chapter-24" className="mt-5 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[#d58fa5] hover:text-white">
      <BookOpenText className="size-4"/>{t.learn}
    </a>
  </section>;
}
