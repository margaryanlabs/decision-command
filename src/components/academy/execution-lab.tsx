import { AcademyExecutionPractice } from "@/components/academy/academy-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import { useMemo, useState } from "react";
import { ArrowDownUp, Activity, AlertTriangle, Layers3 } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";
import {simulateSnapshotExecution,simulateLinearPerpIllustration,type Side} from "@/domain/education/execution-math";

const ASK=[{price:100.10,size:2},{price:100.20,size:3},{price:100.50,size:5}];
const BID=[{price:100.00,size:2},{price:99.90,size:3},{price:99.60,size:5}];
const T={
  ru:{eyebrow:"EXECUTION LAB / 005",title:"Стакан, проскальзывание и плечо без иллюзий",
    intro:"Два учебных режима на вымышленных данных. Здесь нет реальной биржи, сделок, ликвидационной цены или торгового сигнала.",
    book:"Срез стакана",perp:"Перпетуальный контракт",buy:"Купить",sell:"Продать",
    quantity:"Размер заявки · единиц",feeBps:"Taker fee · базисных пунктов",
    levels:"СИНТЕТИЧЕСКАЯ КНИГА ЗАЯВОК",asks:"ASK / ПРОДАЖИ",bids:"BID / ПОКУПКИ",
    bestBid:"Лучшая покупка",bestAsk:"Лучшая продажа",spread:"Spread (bps)",
    avg:"Средняя цена исполнения",slippage:"Ухудшение к лучшей котировке",filled:"Исполнено",remaining:"Не исполнено",
    fees:"Комиссии",cash:"Денежный результат",fills:"Исполнение по уровням",
    margin:"Обеспечение · USD",leverage:"Плечо · x",adverse:"Цена против long · %",
    feeEach:"Комиссия за каждую сторону · bps",funding:"Funding / интервал · %",intervals:"Учебных интервалов",
    notional:"Экспозиция",loss:"Убыток от цены",tradeFees:"Комиссии вход + выход",fundingCash:"Funding long: выплата (+) / получение (−)",
    totalLoss:"Суммарный условный убыток",remainingMargin:"Остаток условного обеспечения",
    cautionBook:"Заявки заморожены. На живой бирже уровни исчезают или обновляются; частичное исполнение и комиссия зависят от условий площадки. Нулевой остаток здесь не гарантирует исполнения настоящей заявки.",
    cautionPerp:"Пример линейного long без ликвидации до конца расчёта. Не моделирует mark price, maintenance margin, кросс-маржу, страховой фонд, динамику funding и частичное закрытие. Отрицательный «остаток» НЕ означает, что платформа позволит позиции достичь этого состояния.",
    scenario:"ПОЛНОСТЬЮ УЧЕБНЫЙ СЦЕНАРИЙ · НЕ REAL-TIME",
  },
  en:{eyebrow:"EXECUTION LAB / 005",title:"Order books, slippage and leverage — without illusions",
    intro:"Two educational modes with invented data. No exchange connection, orders, liquidation price or trade signals.",
    book:"Order-book snapshot",perp:"Perpetual contract",buy:"Buy",sell:"Sell",
    quantity:"Order quantity · units",feeBps:"Taker fee · basis points",
    levels:"SYNTHETIC ORDER BOOK",asks:"ASK / SELL",bids:"BID / BUY",
    bestBid:"Best bid",bestAsk:"Best ask",spread:"Spread (bps)",
    avg:"Average execution price",slippage:"Deterioration vs best quote",filled:"Filled",remaining:"Unfilled",
    fees:"Fees",cash:"Cash value incl. fees",fills:"Per-level fills",
    margin:"Posted margin · USD",leverage:"Leverage · x",adverse:"Move against long · %",
    feeEach:"Fee each side · bps",funding:"Funding per interval · %",intervals:"Illustrative intervals",
    notional:"Notional",loss:"Price loss",tradeFees:"Entry + exit fees",fundingCash:"Long funding: pays (+) / receives (−)",
    totalLoss:"Total modelled loss",remainingMargin:"Hypothetical remaining margin",
    cautionBook:"Frozen displayed levels. Live quotes can disappear; real partial fills and fees follow exchange rules. A complete snapshot fill is not a guarantee of live execution.",
    cautionPerp:"Linear long scenario assuming no liquidation before the end. Omits mark price, maintenance margin, cross margin, insurance, dynamic funding and partial closing. A negative 'remaining' balance does NOT mean a real venue would allow that state.",
    scenario:"PURELY EDUCATIONAL SCENARIO · NOT LIVE",
  },
  hy:{eyebrow:"EXECUTION LAB / 005",title:"Պատվերների գիրք, սահք և լծակ՝ առանց պատրանքների",
    intro:"Երկու ուսումնական ռեժիմ՝ պայմանական տվյալներով։ Առանց իրական բորսայի, գործարքների և լուծարման գնի։",
    book:"Պատվերների գիրք",perp:"Անժամկետ պայմանագիր",buy:"Գնել",sell:"Վաճառել",
    quantity:"Պատվերի քանակ",feeBps:"Taker վճար · բ.կ.",
    levels:"ՊԱՅՄԱՆԱԿԱՆ ՊԱՏՎԵՐՆԵՐԻ ԳԻՐՔ",asks:"ASK / ՎԱՃԱՌՔ",bids:"BID / ԳՆՈՒՄ",
    bestBid:"Լավագույն bid",bestAsk:"Լավագույն ask",spread:"Spread (bps)",
    avg:"Միջին կատարման գին",slippage:"Տարբերությունը լավագույն գնից",filled:"Կատարված",remaining:"Չկատարված",
    fees:"Վճարներ",cash:"Արժեքը՝ վճարներով",fills:"Կատարումներ ըստ մակարդակի",
    margin:"Ապահովում · USD",leverage:"Լծակ · x",adverse:"Շարժում long-ի դեմ · %",
    feeEach:"Վճար յուրաքանչյուր կողմում · bps",funding:"Funding / ինտերվալ · %",intervals:"Պայմանական ինտերվալներ",
    notional:"Դիրքի ծավալ",loss:"Գնային կորուստ",tradeFees:"Մուտքի և ելքի վճարներ",fundingCash:"Long funding. վճարում (+) / ստացում (−)",
    totalLoss:"Ընդհանուր պայմանական կորուստ",remainingMargin:"Պայմանական մնացորդ",
    cautionBook:"Գիրքը սառեցված է։ Իրական պատվերները կարող են անհետանալ կամ փոխվել, իսկ վճարներն ու կատարման կանոնները կախված են բորսայից։",
    cautionPerp:"Պարզ գծային long օրինակ՝ առանց հաշվարկի ընթացքում լուծարման։ Չի ներառում mark price, maintenance margin, cross margin և իրական funding-ը։ Բացասական մնացորդը չի նշանակում, որ բորսան թույլ կտա նման վիճակ։",
    scenario:"ՄԻԱՅՆ ՈՒՍՈՒՄՆԱԿԱՆ ՍՑԵՆԱՐ · ՈՉ ԻՐԱԿԱՆ ԳՆԱՆՇՈՒՄ",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;
const fmt=(n:number,d=2)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:d}).format(n);
function Input({label,value,onChange,max=100000,step=1,min=0}:{label:string;value:number;onChange:(n:number)=>void;max?:number;step?:number;min?:number}) {
  return <label className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-[#0b0c0f] p-3">
    <span className="min-h-9 text-[11px] leading-5 text-white/55">{label}</span>
    <input type="number" inputMode="decimal" aria-label={label} min={min} max={max} step={step} value={value}
      onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))onChange(Math.max(min,Math.min(max,n)));}}
      className="w-full min-w-0 bg-transparent font-mono text-lg font-bold text-white outline-none focus:text-[#a95270]"/>
  </label>;
}
function Value({label,value,accent=false}:{label:string;value:string;accent?:boolean}){
  return <div className="min-w-0 border-b border-white/10 pb-4"><div className="text-[11px] leading-5 text-white/50">{label}</div>
    <div className={`mt-1 break-all font-mono text-lg font-semibold min-[400px]:text-xl ${accent?"text-[#d58fa5]":"text-white"}`}>{value}</div>
  </div>;
}
export function AcademyExecutionLab({language}:{language:AcademyLanguage}){
  const t=T[language];
  const [mode,setMode]=useState<"book"|"perp">("book");
  const [side,setSide]=useState<Side>("buy");
  const [quantity,setQuantity]=useState(6);
  const [feeBps,setFeeBps]=useState(10);
  const [margin,setMargin]=useState(100);
  const [leverage,setLeverage]=useState(20);
  const [adverse,setAdverse]=useState(3);
  const [feeEach,setFeeEach]=useState(10);
  const [funding,setFunding]=useState(.01);
  const [intervals,setIntervals]=useState(1);
  const fill=useMemo(()=>simulateSnapshotExecution({side,quantity,takerFeeBps:feeBps,bids:BID,asks:ASK}),[side,quantity,feeBps]);
  const perp=useMemo(()=>simulateLinearPerpIllustration({marginUsd:margin,leverage,adverseMovePct:adverse,feeBpsEachSide:feeEach,fundingPctPerInterval:funding,intervals}),[margin,leverage,adverse,feeEach,funding,intervals]);

  return <section id="execution-lab" className="mt-16 min-w-0 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.17em] text-[#a95270]"><Layers3 className="size-4"/>{t.eyebrow}</div>
    <h2 className="mt-4 max-w-4xl break-words text-3xl font-black tracking-[-.05em] sm:text-5xl">{t.title}</h2>
    <AcademyLabIntro lab="execution" language={language} details={t.intro}/>
    <div role="group" aria-label="Execution education modes" className="mt-8 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
      {(["book","perp"] as const).map(id=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>setMode(id)}
        className={`min-h-12 rounded-xl border px-4 py-3 text-xs font-semibold transition ${mode===id?"border-[#a95270]/60 bg-[#a95270]/[.13] text-white":"border-white/10 text-white/60 hover:bg-white/5"}`}>{t[id]}</button>)}
    </div>
    {mode==="book"?<div className="mt-5 grid min-w-0 gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div role="group" aria-label="Snapshot execution side" className="mb-5 grid grid-cols-2 gap-2">
          {(["buy","sell"] as const).map(item=><button key={item} aria-pressed={side===item} onClick={()=>setSide(item)} className={`min-h-11 rounded-xl border text-xs font-bold ${side===item?"border-[#a95270]/60 bg-[#a95270]/10 text-white":"border-white/10 text-white/55"}`}>{t[item]}</button>)}
        </div>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <Input label={t.quantity} value={quantity} onChange={setQuantity} max={100} step={.5}/>
          <Input label={t.feeBps} value={feeBps} onChange={setFeeBps} max={500} step={1}/>
        </div>
        <div className="mt-6 text-[10px] font-bold tracking-[.16em] text-[#a95270]">{t.levels}</div>
        <div className="mt-3 grid min-w-0 grid-cols-2 gap-2">
          <div className="min-w-0 rounded-xl border border-white/10 p-2 min-[380px]:p-3">
            <div className="mb-3 text-[10px] font-bold tracking-[.08em] text-white/50">{t.bids}</div>
            {BID.map(x=><div key={x.price} className="flex justify-between gap-1 py-2 font-mono text-[11px] text-emerald-400/80 min-[420px]:text-xs"><span>{fmt(x.price)}</span><span>{fmt(x.size,0)}</span></div>)}
          </div>
          <div className="min-w-0 rounded-xl border border-white/10 p-2 min-[380px]:p-3">
            <div className="mb-3 text-[10px] font-bold tracking-[.08em] text-white/50">{t.asks}</div>
            {ASK.map(x=><div key={x.price} className="flex justify-between gap-1 py-2 font-mono text-[11px] text-[#d58fa5] min-[420px]:text-xs"><span>{fmt(x.price)}</span><span>{fmt(x.size,0)}</span></div>)}
          </div>
        </div>
      </div>
      <div className="min-w-0 rounded-xl border border-[#a95270]/20 bg-[#0b0c0e] p-4 sm:p-6">
        <div className="mb-5 flex items-center gap-2 text-[10px] font-bold tracking-[.1em] text-[#a95270]"><ArrowDownUp className="size-4"/>{t.scenario}</div>
        <div className="grid grid-cols-2 gap-4">
          <Value label={t.bestBid} value={fmt(fill.bestBid??0)}/>
          <Value label={t.bestAsk} value={fmt(fill.bestAsk??0)}/>
          <Value label={t.spread} value={fmt(fill.spreadBps??0,3)}/>
          <Value label={t.avg} value={fill.averagePrice===null?"—":fmt(fill.averagePrice,4)}/>
          <Value label={t.filled} value={fmt(fill.filled,2)}/>
          <Value label={t.remaining} value={fmt(fill.remaining,2)} accent={fill.partial}/>
          <Value label={t.slippage} value={fill.slippageBps===null?"—":fmt(fill.slippageBps,2)+" bps"}/>
          <Value label={t.fees} value={"$"+fmt(fill.fee,4)}/>
          <Value label={t.cash} value={"$"+fmt(fill.totalCash,4)}/>
        </div>
        {fill.fills.length>0&&<div className="mt-5 border-t border-white/10 pt-4 text-[11px] text-white/50">{t.fills}:
          <div className="mt-2 flex flex-wrap gap-2">{fill.fills.map((x,i)=><span key={i} className="rounded-lg border border-white/10 px-2 py-1 font-mono text-white/70">{fmt(x.size,2)} × {fmt(x.price,2)}</span>)}</div>
        </div>}
      </div>
    </div>:<div className="mt-5 grid min-w-0 gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 grid-cols-1 content-start gap-3 min-[420px]:grid-cols-2">
        <Input label={t.margin} value={margin} onChange={setMargin} min={1} max={100000}/>
        <Input label={t.leverage} value={leverage} onChange={setLeverage} min={1} max={100}/>
        <Input label={t.adverse} value={adverse} onChange={setAdverse} max={100} step={.5}/>
        <Input label={t.feeEach} value={feeEach} onChange={setFeeEach} max={500}/>
        <Input label={t.funding} value={funding} onChange={setFunding} min={-5} max={5} step={.01}/>
        <Input label={t.intervals} value={intervals} onChange={setIntervals} max={90}/>
      </div>
      <div className="grid min-w-0 grid-cols-2 content-start gap-4 rounded-xl border border-[#a95270]/20 bg-[#0b0c0e] p-3 sm:p-6">
        <Value label={t.notional} value={"$"+fmt(perp.notional)}/>
        <Value label={t.loss} value={"$"+fmt(perp.grossPriceLoss)}/>
        <Value label={t.tradeFees} value={"$"+fmt(perp.entryExitFees)}/>
        <Value label={t.fundingCash} value={"$"+fmt(perp.longFundingPaid,4)}/>
        <Value label={t.totalLoss} value={"$"+fmt(perp.totalLongLoss,4)} accent/>
        <Value label={t.remainingMargin} value={"$"+fmt(perp.hypotheticalRemainingMargin,4)} accent={perp.hypotheticalRemainingMargin<0}/>
      </div>
    </div>}
    {mode==="book"&&<AcademyExecutionPractice key={`${fill.side}:${fill.quantity}:${fill.filled}:${fill.remaining}:${fill.takerFeeBps}`}
      language={language} requested={fill.quantity} filled={fill.filled} remaining={fill.remaining}
      onStress={()=>setQuantity(12)} onReset={()=>setQuantity(6)}/>}
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.02] p-4 text-xs leading-6 text-white/55">
      <AlertTriangle className="mt-1 size-4 shrink-0 text-[#a95270]"/>
      <AcademyLabMore language={language} text={mode==="book"?t.cautionBook:t.cautionPerp}/>
    </div>
  </section>;
}
