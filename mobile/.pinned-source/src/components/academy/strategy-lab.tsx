import { AcademyStrategyPractice } from "@/components/academy/academy-five-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import { useMemo, useState } from "react";
import { Activity, BookOpenCheck, ShieldAlert, SlidersHorizontal } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";
import {runSyntheticStrategyExperiment,type StrategyRun,type SyntheticRegime} from "@/domain/education/strategy-math";

const TXT={
  ru:{
    eyebrow:"STRATEGY LAB / 006",title:"Лучший бэктест — ещё не лучший прогноз",
    intro:"Настоящий учебный эксперимент: мы выбираем окно SMA только на первой части ВЫМЫШЛЕННЫХ цен и затем проверяем его на более позднем участке. Стоимость торговли считается отдельно.",
    fee:"Односторонняя комиссия · bps",split:"Обучающая выборка · %",regime:"Следующий режим",
    reversal:"Разворот / нестабильность",trend:"Продолжение тренда",
    training:"IN-SAMPLE / ПОДБОР",holdout:"OUT-OF-SAMPLE / ПРОВЕРКА",
    window:"Окно SMA",trainingReturn:"Доходность обучения",winner:"Выбрано на обучении",best:"ЛУЧШИЙ ПО TRAIN",
    selected:"Выбранная SMA",oos:"Отложенная доходность",baseline:"Buy & Hold за тот же период",
    diff:"Разница с baseline",trades:"Изменений позиции",drawdown:"Макс. просадка",
    proof:"НЕ ДОКАЗАНО",proofText:"Даже положительный OOS не доказывает прибыльность в реальном будущем. Повторный подбор по этому экрану разрушает независимость holdout.",
    visual:"Учебная кривая капитала / OUT-OF-SAMPLE",model:"SMA · выбранный параметр",hold:"Buy & Hold",
    disclaimer:"Все котировки синтетические, рассчитанные локально. Сигнал использует только закрытия до начала модельного интервала и применяется с задержкой в один бар. Предполагаем исполнение по условному закрытию следующего бара; не учитываем spread, slippage, реальные заявки, финансирование и рыночное воздействие. Это НЕ исторический бэктест и НЕ инвестиционный сигнал.",
  },
  en:{
    eyebrow:"STRATEGY LAB / 006",title:"The best backtest is not a forecast",
    intro:"A real arithmetic demonstration: select an SMA window using the EARLIER segment of INVENTED prices, then evaluate it unchanged on a later holdout. Fees are included.",
    fee:"One-way fee · bps",split:"Training segment · %",regime:"Later regime",
    reversal:"Reversal / turbulence",trend:"Trend continuation",
    training:"IN-SAMPLE / SELECTION",holdout:"OUT-OF-SAMPLE / CHECK",
    window:"SMA window",trainingReturn:"Training return",winner:"Selected using training only",best:"BEST IN TRAIN",
    selected:"Selected SMA",oos:"Holdout net return",baseline:"Matched-period Buy & Hold",
    diff:"Difference vs benchmark",trades:"Position transitions",drawdown:"Maximum drawdown",
    proof:"NOT PROVEN",proofText:"Even a positive holdout does not establish a tradable future edge. Repeatedly tuning decisions after seeing this screen consumes the holdout's independence.",
    visual:"Illustrative equity curves / OUT OF SAMPLE",model:"SMA selected rule",hold:"Buy & Hold",
    disclaimer:"All prices are synthetic and computed locally. The signal uses closes preceding each modelled holding interval and has a one-bar delay. Exact next-close execution is a hypothetical assumption; spread, slippage, live orders, funding and impact are omitted. NOT a historical backtest or trade recommendation.",
  },
  hy:{
    eyebrow:"STRATEGY LAB / 006",title:"Լավագույն բեքթեստը դեռ կանխատեսում չէ",
    intro:"Ուսումնական հաշվարկ՝ ամբողջությամբ ՍԻՆԹԵՏԻԿ գներով։ SMA-ն ընտրվում է առաջին հատվածում, հետո անփոփոխ ստուգվում է հաջորդ հատվածում՝ պայմանական վճարներով։",
    fee:"Միակողմանի վճար · bps",split:"Ուսումնական հատված · %",regime:"Հաջորդ շուկայական վիճակ",
    reversal:"Շրջադարձ / անկայունություն",trend:"Միտման շարունակություն",
    training:"IN-SAMPLE / ԸՆՏՐՈՒԹՅՈՒՆ",holdout:"OUT-OF-SAMPLE / ՍՏՈՒԳՈՒՄ",
    window:"SMA պատուհան",trainingReturn:"Ուսումնական արդյունք",winner:"Ընտրվել է ուսումնական հատվածում",best:"ԼԱՎԱԳՈՒՅՆԸ TRAIN-ՈՒՄ",
    selected:"Ընտրված SMA",oos:"Անկախ հատվածի արդյունք",baseline:"Նույն շրջանի Buy & Hold",
    diff:"Տարբերությունը baseline-ից",trades:"Դիրքի փոփոխություններ",drawdown:"Առավելագույն անկում",
    proof:"ԱՊԱՑՈՒՑՎԱԾ ՉԷ",proofText:"Նույնիսկ դրական անկախ արդյունքը չի երաշխավորում ապագա շահույթ։ Արդյունքը տեսնելուց հետո կարգավորումներ փոխելը վերացնում է անկախության իմաստը։",
    visual:"Պայմանական կապիտալի գրաֆիկ / OOS",model:"Ընտրված SMA",hold:"Buy & Hold",
    disclaimer:"Բոլոր գները հորինված են։ Ազդանշանը հիմնվում է միայն նախորդ փակման տվյալների վրա և կիրառվում է մեկ բարի ուշացումով։ Գործարքի ենթադրյալ գինը պայմանական է. իրական սահքը, շուկայի խորությունը, ֆինանսավորումը և պատվերները ներառված չեն։ Սա իրական բեքթեստ կամ ներդրումային խորհուրդ չէ։",
  }
} satisfies Record<AcademyLanguage,Record<string,string>>;
function signed(p:number){return (p>0?"+":"")+new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(p)+"%";}
function Stat({label,value,accent=false}:{label:string;value:string;accent?:boolean}){
  return <div className="min-w-0 rounded-xl border border-white/10 bg-[#0b0d10] p-4">
    <div className="min-h-8 break-words text-xs leading-5 text-white/50">{label}</div>
    <div className={`mt-2 break-all font-mono text-[clamp(1.1rem,3vw,1.6rem)] font-semibold ${accent?"text-[#d58fa5]":"text-white"}`}>{value}</div>
  </div>;
}
function Curve({a,b}:{a:StrategyRun,b:StrategyRun}){
  const w=640,h=210,pad=16;
  const both=[...a.equityCurve,...b.equityCurve];
  const min=Math.min(.95,...both),max=Math.max(1.05,...both);
  const range=Math.max(0.00001,max-min);
  const toPoints=(v:number[])=>v.map((x,i)=>{
    const px=pad+(i/(v.length-1||1))*(w-pad*2);
    const py=h-pad-((x-min)/range)*(h-pad*2);
    return px.toFixed(2)+","+py.toFixed(2);
  }).join(" ");
  return <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Illustrative synthetic strategy and buy-hold equity curves"
    className="mt-5 block aspect-[3/1] w-full min-w-0 rounded-xl bg-[#08090b]" preserveAspectRatio="none">
    {[.25,.5,.75].map(x=><line key={x} x1={pad} x2={w-pad} y1={pad+x*(h-pad*2)} y2={pad+x*(h-pad*2)} stroke="white" strokeOpacity=".12" strokeDasharray="3 6"/>)}
    <polyline fill="none" stroke="#ffffff" strokeOpacity=".48" strokeWidth="2.3" points={toPoints(b.equityCurve)} vectorEffect="non-scaling-stroke"/>
    <polyline fill="none" stroke="#a95270" strokeWidth="2.7" points={toPoints(a.equityCurve)} vectorEffect="non-scaling-stroke"/>
  </svg>;
}
export function AcademyStrategyLab({language}:{language:AcademyLanguage}){
  const t=TXT[language];const [fee,setFee]=useState(10),[split,setSplit]=useState(60),[regime,setRegime]=useState<SyntheticRegime>("reversal");
  const r=useMemo(()=>runSyntheticStrategyExperiment({feeBps:fee,trainSharePct:split,regime}),[fee,split,regime]);
  return <section id="strategy-lab" className="mt-16 min-w-0 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.16em] text-[#a95270]"><Activity className="size-4"/>{t.eyebrow}</div>
    <h2 className="mt-4 max-w-4xl break-words text-3xl font-black tracking-[-.05em] sm:text-5xl">{t.title}</h2>
    <AcademyLabIntro lab="strategy" language={language} details={t.intro}/>
    <div className="mt-8 grid min-w-0 gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
      <div className="min-w-0 space-y-4">
        <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.14em] text-white/50"><SlidersHorizontal className="size-4"/>{t.training}</div>
        <label className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/10 bg-[#0b0d10] p-4">
          <span className="flex items-center justify-between gap-3 text-xs text-white/65"><span>{t.fee}</span><strong className="font-mono text-white">{fee}</strong></span>
          <input aria-label={t.fee} type="range" min={0} max={70} step={5} value={fee} onChange={e=>setFee(Number(e.target.value))} className="h-8 w-full accent-[#a95270]"/>
        </label>
        <label className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/10 bg-[#0b0d10] p-4">
          <span className="flex items-center justify-between gap-3 text-xs text-white/65"><span>{t.split}</span><strong className="font-mono text-white">{split}%</strong></span>
          <input aria-label={t.split} type="range" min={45} max={75} step={5} value={split} onChange={e=>setSplit(Number(e.target.value))} className="h-8 w-full accent-[#a95270]"/>
        </label>
        <div className="rounded-xl border border-white/10 bg-[#0b0d10] p-4">
          <div className="text-xs text-white/65">{t.regime}</div>
          <div role="group" aria-label="Synthetic OOS regime" className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
            {(["reversal","trend"] as const).map(item=><button type="button" key={item} aria-pressed={regime===item} onClick={()=>setRegime(item)}
              className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold ${regime===item?"border-[#a95270]/60 bg-[#a95270]/10 text-white":"border-white/10 text-white/50 hover:bg-white/5"}`}>{t[item]}</button>)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 p-4">
          <div className="mb-4 text-[10px] font-bold uppercase tracking-[.14em] text-white/45">{t.training}</div>
          {r.candidates.map(c=><div key={c.window} className={`flex min-h-12 flex-wrap items-center justify-between gap-3 border-t border-white/10 py-2 font-mono text-sm ${r.selectedWindow===c.window?"text-[#d58fa5]":"text-white/65"}`}>
            <span>SMA {c.window}{r.selectedWindow===c.window&&<span className="ml-2 align-middle text-[9px] font-bold">{t.best}</span>}</span>
            <span>{signed(c.training.gainPct)}</span>
          </div>)}
          <div className="mt-4 text-xs leading-6 text-white/50">{t.winner}</div>
        </div>
      </div>
      <div className="min-w-0 rounded-2xl border border-[#a95270]/20 bg-[radial-gradient(circle_at_100%_0%,rgba(169,82,112,.10),transparent_50%),#0b0d10] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[10px] font-bold tracking-[.16em] text-[#d58fa5]">{t.holdout}</div>
          <div className="rounded-full border border-[#a95270]/40 bg-[#a95270]/10 px-3 py-2 text-[10px] font-bold text-[#d58fa5]">{t.proof}</div>
        </div>
        <div className="mt-6 grid min-w-0 grid-cols-2 gap-3 min-[560px]:grid-cols-3">
          <Stat label={t.selected} value={"SMA "+r.selectedWindow}/>
          <Stat label={t.oos} value={signed(r.holdout.gainPct)} accent/>
          <Stat label={t.baseline} value={signed(r.holdoutBaseline.gainPct)}/>
          <Stat label={t.diff} value={signed(r.holdout.gainPct-r.holdoutBaseline.gainPct)} accent/>
          <Stat label={t.trades} value={String(r.holdout.positionChanges)}/>
          <Stat label={t.drawdown} value={signed(r.holdout.maxDrawdownPct)}/>
        </div>
        <div className="mt-6 text-[10px] font-semibold tracking-[.12em] text-white/45">{t.visual}</div>
        <Curve a={r.holdout} b={r.holdoutBaseline}/>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-white/55">
          <span className="inline-flex items-center gap-2"><i className="h-0.5 w-5 bg-[#a95270]"/>{t.model}</span>
          <span className="inline-flex items-center gap-2"><i className="h-0.5 w-5 bg-white/55"/>{t.hold}</span>
        </div>
        <AcademyLabMore language={language} text={t.proofText}/>
      </div>
    </div>
    <AcademyStrategyPractice key={`${regime}:${fee}:${split}:${r.holdout.gainPct}:${r.holdoutBaseline.gainPct}`}
      language={language} modelReturn={r.holdout.gainPct} holdReturn={r.holdoutBaseline.gainPct}
      onExample={()=>setRegime(previous=>previous==="reversal"?"trend":"reversal")}
      onReset={()=>setRegime("reversal")}/>
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.02] p-4 text-xs leading-6 text-white/55">
      <ShieldAlert className="mt-1 size-4 shrink-0 text-[#a95270]"/><AcademyLabMore language={language} text={t.disclaimer}/>
    </div>
    <a href="/academy/book#chapter-20" className="mt-4 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[#d58fa5] hover:text-white">
      <BookOpenCheck className="size-4"/> {language==="ru"?"Читать главу о бэктестах":language==="hy"?"Կարդալ բեքթեստի գլուխը":"Read the chapter on backtest overfitting"}
    </a>
  </section>;
}
