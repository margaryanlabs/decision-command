import { AcademyRiskPractice } from "@/components/academy/academy-practice-cards";
import { AcademyRiskMeaning } from "@/components/academy/academy-result-meaning";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import { useMemo, useState } from "react";
import { AlertTriangle, Calculator, RotateCcw } from "lucide-react";
import { calculateRiskLab, type RiskLabInput } from "@/domain/education/risk-math";
import type { AcademyLanguage } from "@/lib/academy-language";

const INITIAL:RiskLabInput={
  capital:100, incomeTarget:1000, leverage:20, adverseMovePct:1,
  feeBpsPerSide:10, winRatePct:60, averageWin:10, averageLoss:20,
};

const COPY={
  ru:{
    eyebrow:"VETO / REALITY CHECK 001",title:"Калькулятор, который не продаёт мечту",
    intro:"Измени цифры и проверь, что происходит с небольшим депозитом. Все результаты — учебная арифметика, а не прогноз.",
    capital:"Депозит · USD",incomeTarget:"Желаемый доход за месяц · USD",leverage:"Плечо · x",
    adverseMovePct:"Движение против позиции · %",feeBpsPerSide:"Комиссия с каждой стороны · bps",
    winRatePct:"Прибыльных сделок · %",averageWin:"Средняя прибыль · USD",averageLoss:"Средний убыток · USD",
    requiredReturn:"Нужная месячная доходность",notional:"Условная экспозиция",
    grossLoss:"Убыток от движения",fees:"Комиссии вход + выход",netLoss:"Суммарные потери",
    remaining:"Капитал после сценария",expectancy:"Математическое ожидание сделки",
    reset:"Сбросить",caveat:"Упрощённая модель линейной позиции: без funding, slippage, maintenance margin, ликвидаций и динамики цены. Реальный результат может оказаться хуже. Средние выигрыш и убыток заданы ДО комиссий для этого объёма позиции.",
    noForecast:"Это не уровень ликвидации и не обещание доходности.",
  },
  en:{
    eyebrow:"VETO / REALITY CHECK 001",title:"A calculator that refuses to sell a dream",
    intro:"Change the numbers to see what a small account actually faces. This is educational arithmetic, not a market forecast.",
    capital:"Capital · USD",incomeTarget:"Desired monthly income · USD",leverage:"Leverage · x",
    adverseMovePct:"Adverse price move · %",feeBpsPerSide:"Fee each side · bps",
    winRatePct:"Winning trades · %",averageWin:"Average win · USD",averageLoss:"Average loss · USD",
    requiredReturn:"Required monthly return",notional:"Notional exposure",
    grossLoss:"Price-move loss",fees:"Entry + exit fees",netLoss:"Total loss",
    remaining:"Capital after scenario",expectancy:"Expected value per trade",
    reset:"Reset",caveat:"Simplified linear position: excludes funding, slippage, maintenance margin, liquidation rules and path effects. Actual losses may be greater. Average wins/losses are entered BEFORE fees for this notional size.",
    noForecast:"Not a liquidation price or performance promise.",
  },
  hy:{
    eyebrow:"VETO / REALITY CHECK 001",title:"Հաշվիչ՝ առանց հարստանալու խոստման",
    intro:"Փոխի՛ր թվերը և տես, թե ինչ կարող է նշանակել փոքր կապիտալով առևտուրը։ Սա ուսումնական հաշվարկ է, ոչ կանխատեսում։",
    capital:"Կապիտալ · USD",incomeTarget:"Ցանկալի ամսական եկամուտ · USD",leverage:"Լծակ · x",
    adverseMovePct:"Անբարենպաստ շարժում · %",feeBpsPerSide:"Միջնորդավճար մեկ կողմի համար · bps",
    winRatePct:"Շահող գործարքներ · %",averageWin:"Միջին շահույթ · USD",averageLoss:"Միջին կորուստ · USD",
    requiredReturn:"Պահանջվող ամսական եկամտաբերություն",notional:"Դիրքի պայմանական ծավալ",
    grossLoss:"Կորուստ գնային շարժումից",fees:"Մուտքի և ելքի վճարներ",netLoss:"Ընդհանուր կորուստ",
    remaining:"Կապիտալը սցենարից հետո",expectancy:"Մաթեմատիկական սպասում մեկ գործարքի համար",
    reset:"Վերականգնել",caveat:"Պարզեցված գծային հաշվարկ է՝ առանց funding-ի, սահքի, պահպանման մարժայի և լիկվիդացման իրական կանոնների։ Փաստացի կորուստը կարող է ավելի մեծ լինել։ Միջին շահույթն ու կորուստը նշված են մինչ միջնորդավճարները։",
    noForecast:"Սա լիկվիդացման գին կամ շահույթի խոստում չէ։",
  },
};

type NumericKey=keyof RiskLabInput;
const FIELDS: {key:NumericKey;min:number;max:number;step:number}[]=[
  {key:"capital",min:1,max:1_000_000,step:10},
  {key:"incomeTarget",min:0,max:1_000_000,step:50},
  {key:"leverage",min:1,max:100,step:1},
  {key:"adverseMovePct",min:0,max:100,step:.5},
  {key:"feeBpsPerSide",min:0,max:500,step:1},
  {key:"winRatePct",min:0,max:100,step:5},
  {key:"averageWin",min:0,max:1_000_000,step:1},
  {key:"averageLoss",min:0,max:1_000_000,step:1},
];

export function AcademyRiskLab({language}:{language:AcademyLanguage}){
  const t=COPY[language];
  const [values,setValues]=useState<RiskLabInput>(INITIAL);
  const result=useMemo(()=>calculateRiskLab(values),[values]);
  const n=(v:number,digits=2)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(v);
  const money=(v:number)=>`${v<0?"−":""}$${n(Math.abs(v))}`;

  return <section id="reality-lab" className="mt-20 scroll-mt-36 border-t border-white/10 pt-14">
    <div className="flex flex-wrap items-center justify-between gap-5">
      <div><div className="flex items-center gap-2 text-[10px] font-bold tracking-[.19em] text-[#a95270]"><Calculator className="size-4"/>{t.eyebrow}</div>
      <h2 className="mt-4 max-w-[820px] text-3xl font-bold tracking-[-.045em] sm:text-5xl">{t.title}</h2></div>
      <button type="button" onClick={()=>setValues(INITIAL)} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-3 text-xs font-semibold text-white/75 hover:bg-white/[.05]"><RotateCcw className="size-4"/>{t.reset}</button>
    </div>
    <AcademyLabIntro lab="risk" language={language} details={t.intro}/>
    <div className="mt-9 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,.95fr)]">
      <div className="grid min-w-0 grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-white/[.02] p-3 min-[410px]:grid-cols-2 sm:p-6">
        {FIELDS.map(({key,min,max,step})=><label key={key} className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/[.07] bg-[#0d0f11] p-3">
          <span className="min-h-[35px] text-[11px] leading-5 text-white/60">{t[key]}</span>
          <input aria-label={t[key]} type="number" inputMode="decimal" min={min} max={max} step={step} value={values[key]}
            onChange={event=>{const next=Number(event.target.value);if(Number.isFinite(next))setValues(previous=>({...previous,[key]:Math.max(min,Math.min(max,next))}));}}
            className="w-full min-w-0 bg-transparent font-mono text-base font-semibold text-white outline-none focus:text-[#a95270] sm:text-lg"/>
        </label>)}
      </div>
      <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[#a95270]/20 bg-[radial-gradient(circle_at_80%_0%,rgba(169,82,112,.09),transparent_55%),#0b0d0f] p-5 sm:p-7">
        <div className="text-[10px] font-bold tracking-[.16em] text-[#a95270]">SCENARIO / MODEL OUTPUT</div>
        <div className="border-b border-white/10 pb-6"><div className="text-xs text-white/55">{t.requiredReturn}</div><div className="mt-2 break-all font-mono text-[clamp(1.8rem,7vw,4rem)] font-black leading-tight tracking-[-.05em] text-[#a95270]">{n(result.requiredMonthlyReturnPct)}%</div></div>
        <div className="grid min-w-0 gap-5 min-[430px]:grid-cols-2">
          <Stat title={t.notional} value={money(result.notional)}/>
          <Stat title={t.grossLoss} value={money(result.grossLoss)}/>
          <Stat title={t.fees} value={money(result.roundTripFees)}/>
          <Stat title={t.netLoss} value={money(result.totalLoss)}/>
          <Stat title={t.remaining} value={money(result.illustrativeEquityAfter)}/>
          <Stat title={t.expectancy} value={money(result.expectancy)}/>
        </div>
        <AcademyRiskMeaning language={language} startingCapital={values.capital}
          remainingCapital={result.illustrativeEquityAfter} requiredMonthlyReturnPct={result.requiredMonthlyReturnPct}/>
        <div className="mt-auto flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.02] p-4"><AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#a95270]"/><div className="text-[11px] leading-6 text-white/55"><div className="font-semibold text-white/80">{t.noForecast}</div><AcademyLabMore language={language} text={t.caveat}/></div></div>
      </div>
    </div>
    <AcademyRiskPractice key={`${result.capital}:${result.totalLoss}`} language={language}
      capital={result.capital} totalLoss={result.totalLoss}
      onStress={()=>setValues(previous=>({
        ...previous,leverage:Math.max(20,previous.leverage),
        adverseMovePct:Math.max(6,previous.adverseMovePct),
      }))}
      onReset={()=>setValues(INITIAL)}/>
  </section>;
}

function Stat({title,value}:{title:string;value:string}){return <div className="border-b border-white/[.07] pb-3"><div className="text-[11px] leading-5 text-white/45">{title}</div><div className="mt-1 break-words font-mono text-lg font-semibold text-white sm:text-2xl">{value}</div></div>}
