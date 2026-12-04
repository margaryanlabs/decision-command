import { AcademyBondPractice } from "@/components/academy/academy-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import { useMemo, useState } from "react";
import { Activity, BookOpenText, RotateCcw } from "lucide-react";
import {valueFixedBond, type BondInput} from "@/domain/education/bond-math";
import type {AcademyLanguage} from "@/lib/academy-language";

const INIT:BondInput={face:1000,years:5,couponPct:5,yieldPct:5,shockBasisPoints:100};
const FIELDS:{key:keyof BondInput;min:number;max:number;step:number}[]=[
  {key:"face",min:100,max:1000000,step:100},
  {key:"years",min:1,max:30,step:1},
  {key:"couponPct",min:0,max:25,step:.25},
  {key:"yieldPct",min:0,max:30,step:.25},
  {key:"shockBasisPoints",min:-500,max:500,step:25},
];
const COPY={
  ru:{
    kicker:"BOND LAB / 003",title:"Цена облигации — не её номинал",
    description:"Модель с полугодовыми купонами. Измени рыночную доходность и проверь, почему длинные денежные потоки реагируют сильнее. Никаких реальных котировок или обещаний заработка.",
    face:"Номинал · единиц",years:"Лет до погашения",couponPct:"Годовой купон · %",yieldPct:"Доходность к погашению · %",shockBasisPoints:"Шок доходности · б.п.",
    current:"Текущая модельная цена",after:"Цена после изменения доходности",priceChange:"Изменение цены",
    macaulay:"Дюрация Маколея",modified:"Модифицированная дюрация",convexity:"Выпуклость",approx:"Приближение дюрация + выпуклость",
    reset:"Исходные значения",model:"Упрощённый пример. Расчёт по фиксированным выплатам и единой доходности с полугодовым начислением. Нет дефолта, накопленного купона, налогов, комиссий, даты расчёта, рыночного стакана, опционов и кривой ставок. Это не цена реальной облигации.",
    insight:"Когда требуемая доходность растёт, цена фиксированных платежей обычно снижается. Дюрация приближает маленькие изменения; полный пересчёт точнее в рамках этой модели.",
  },
  en:{
    kicker:"BOND LAB / 003",title:"A bond's market price is not its face value",
    description:"A semiannual-coupon model. Change the required market yield to see why longer cash flows react more sharply. No live quotes or profit promises.",
    face:"Face value · units",years:"Years to maturity",couponPct:"Annual coupon · %",yieldPct:"Yield to maturity · %",shockBasisPoints:"Yield shock · basis points",
    current:"Model price at initial yield",after:"Price after yield change",priceChange:"Price change",
    macaulay:"Macaulay duration",modified:"Modified duration",convexity:"Convexity",approx:"Duration + convexity approximation",
    reset:"Reset",model:"Simplified cash-flow model with a flat yield and semiannual compounding. No default, accrued interest, taxes, fees, settlement conventions, order-book depth, options or yield curves. Not the price of a real bond.",
    insight:"When required yield rises, the price of fixed cash flows generally falls. Duration approximates small changes; full repricing is more accurate within this model.",
  },
  hy:{
    kicker:"BOND LAB / 003",title:"Պարտատոմսի գինը նրա անվանական արժեքը չէ",
    description:"Կիսամյակային կուպոններով ուսումնական մոդել։ Փոխի՛ր շուկայական եկամտաբերությունը և ուսումնասիրի՛ր գնի փոփոխությունը։ Առանց իրական շուկայական գնանշումների։",
    face:"Անվանական արժեք",years:"Տարիներ մինչև մարում",couponPct:"Տարեկան կուպոն · %",yieldPct:"Եկամտաբերություն · %",shockBasisPoints:"Եկամտաբերության փոփոխություն · բ.կ.",
    current:"Սկզբնական մոդելային գին",after:"Գինը փոփոխությունից հետո",priceChange:"Գնի փոփոխություն",
    macaulay:"Մակոլեյի դյուրացիա",modified:"Փոփոխված դյուրացիա",convexity:"Կորություն (convexity)",approx:"Դյուրացիա + կորություն մոտարկում",
    reset:"Վերականգնել",model:"Ֆիքսված վճարումների և միասնական տոկոսադրույքի պարզեցված մոդել՝ կիսամյակային հաշվարկով։ Չեն ներառվում չվճարման ռիսկը, կուտակված տոկոսը, հարկերը, վճարները, գործարքի օրը և այլ պայմաններ։ Իրական պարտատոմսի գին չէ։",
    insight:"Պահանջվող եկամտաբերության աճը սովորաբար նվազեցնում է ֆիքսված վճարումների ներկա արժեքը։ Դյուրացիան մոտարկում է փոքր փոփոխությունները։",
  },
};
function num(x:number,digits=2){return new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(x)}
function Result({label,value,highlight=false}:{label:string;value:string;highlight?:boolean}){
  return <div className="border-b border-white/10 pb-4"><div className="text-[11px] leading-5 text-white/50">{label}</div><div className={`mt-2 break-words font-mono text-lg font-semibold sm:text-2xl ${highlight?"text-[#a95270]":"text-white"}`}>{value}</div></div>;
}
export function AcademyBondLab({language}:{language:AcademyLanguage}){
  const t=COPY[language]; const [input,setInput]=useState<BondInput>(INIT);
  const r=useMemo(()=>valueFixedBond(input),[input]);
  return <section id="bond-lab" className="mt-16 scroll-mt-36 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.18em] text-[#a95270]"><Activity className="size-4"/>{t.kicker}</div>
    <h2 className="mt-4 max-w-[900px] text-3xl font-bold tracking-[-.045em] sm:text-5xl">{t.title}</h2>
    <AcademyLabIntro lab="bond" language={language} details={t.description}/>
    <div className="mt-9 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><span className="font-mono text-[10px] tracking-[.2em] text-white/40">CASH-FLOW INPUTS</span>
          <button type="button" onClick={()=>setInput(INIT)} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-white/65 hover:bg-white/5"><RotateCcw className="size-3.5"/>{t.reset}</button>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[400px]:grid-cols-2">{FIELDS.map(f=><label key={f.key} className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/[.07] bg-[#0b0d10] p-3">
          <span className="min-h-10 text-[11px] leading-5 text-white/55">{t[f.key]}</span>
          <input type="number" inputMode="decimal" value={input[f.key]} min={f.min} max={f.max} step={f.step}
            onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))setInput(old=>({...old,[f.key]:Math.max(f.min,Math.min(f.max,n))}));}}
            className="min-w-0 w-full bg-transparent font-mono text-base font-bold text-white outline-none focus:text-[#a95270] sm:text-xl"/>
        </label>)}</div>
        <p className="mt-6 border-l-2 border-[#a95270] pl-4 text-xs leading-6 text-white/55">{t.insight}</p>
      </div>
      <div className="min-w-0 rounded-2xl border border-[#a95270]/20 bg-[radial-gradient(circle_at_95%_0%,rgba(169,82,112,.10),transparent_50%),#0b0d10] p-3 min-[380px]:p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] font-bold tracking-[.1em] text-[#a95270]">BOND REPRICING <span>{num(r.yieldPct)}% → {num(r.shockedYieldPct)}%</span></div>
        <div className="mt-7 grid min-w-0 gap-5 min-[410px]:grid-cols-2">
          <Result label={t.current} value={num(r.price)}/>
          <Result label={t.after} value={num(r.shockedPrice)}/>
          <Result label={t.priceChange} value={`${r.priceChangePct>0?"+":""}${num(r.priceChangePct)}%`} highlight/>
          <Result label={t.approx} value={`${r.approxPct>0?"+":""}${num(r.approxPct)}%`}/>
          <Result label={t.macaulay} value={`${num(r.macaulayYears,3)} y`}/>
          <Result label={t.modified} value={`${num(r.modifiedYears,3)} y`}/>
          <Result label={t.convexity} value={num(r.convexity,3)}/>
          <Result label="COUPON / 6 MONTHS" value={num(r.couponPerHalfYear)}/>
        </div>
        <div className="mt-7 flex items-start gap-3 border-t border-white/10 pt-5 text-xs leading-6 text-white/50"><BookOpenText className="mt-1 size-4 shrink-0 text-[#a95270]"/><AcademyLabMore language={language} text={t.model}/></div>
      </div>
    </div>
    <AcademyBondPractice key={`${r.price}:${r.shockedPrice}:${r.yieldPct}:${r.shockedYieldPct}`}
      language={language} price={r.price} shockedPrice={r.shockedPrice}
      yieldPct={r.yieldPct} shockedYieldPct={r.shockedYieldPct}
      onReverse={()=>setInput(previous=>({...previous,shockBasisPoints:previous.shockBasisPoints>=0?-100:100}))}
      onReset={()=>setInput(previous=>({...previous,shockBasisPoints:100}))}/>
  </section>;
}
