import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Download, FlaskConical, ShieldAlert } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ACADEMY_LANGUAGES, useAcademyLanguage, type AcademyLanguage } from "@/lib/academy-language";
import {
  auditToyTurnover,createProfessionalMemo,simulateToyBookSweep,stressToyPerpetual,
  type ProfessionalCaseId
} from "@/lib/academy-professional-model";

export const Route=createFileRoute("/academy/professional")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({meta:[
    {title:"VETO Academy — Professional Casebook | Real Trading"},
    {name:"description",content:"Three rigorous read-only educational cases on execution, perpetuals, and trading research. Synthetic arithmetic, explicit model boundaries."},
  ]}),
  component:ProfessionalCasebook,
});

const CASES:readonly {id:ProfessionalCaseId;number:string;book:readonly string[];lab:string}[]=[
  {id:"execution",number:"01",book:["16","17"],lab:"execution-lab"},
  {id:"perpetual",number:"02",book:["18","22","23"],lab:"execution-lab"},
  {id:"research",number:"03",book:["20","21","28","29","30"],lab:"research-lab"},
] as const;

const CONTENT={
  ru:{
    back:"В Академию",eyebrow:"VETO ACADEMY / PROFESSIONAL · ИССЛЕДОВАТЕЛЬСКАЯ БЕТА",
    title:"НЕ ВЕРЬ ЦИФРЕ. ПРОВЕРЬ МЕХАНИЗМ.",
    intro:"Три связанных исследовательских кейса: исполнение в стакане, риск бессрочного фьючерса и честный расчёт издержек стратегии. Все числа учебные. Это не живой рынок, не полная профессиональная программа и не торговая рекомендация.",
    source:"ИСТОЧНИК · СИНТЕТИЧЕСКИЕ ДАННЫЕ",limit:"РЕЗУЛЬТАТ · НЕ ДОКАЗАТЕЛЬСТВО ПРИБЫЛЬНОСТИ",
    read:"Главы книги",lab:"Открыть связанную лабораторию",params:"Условные исходные данные",
    observe:"Результаты модели",memo:"Протокол исследователя",note:"Запиши, какие данные потребовались бы для проверки на реальном рынке. Ничего не отправляется на сервер.",
    notePlaceholder:"Источники, время доступности, комиссии, ограничения, альтернативные объяснения...",
    export:"Экспортировать локальный протокол (.md)",warning:"ВНИМАНИЕ: не реальные биржевые котировки и не прогноз. Модель намеренно опускает важные механизмы. Сохранённый протокол нельзя выдавать за подтверждённые рыночные данные.",
    invalid:"Проверь числовые значения — модель отклонила недопустимые параметры.",
    chapters:"Перейти к главе",step:"Кейс",status:"Симуляция · без API-ключей и реальных приказов",
    names:{execution:"Цена исполнения",perpetual:"Фьючерс без иллюзий",research:"Бэктест под проверкой"},
    subtitles:{
      execution:"Снимок стакана не обещает фактическую цену сделки. Посчитай доступный объём, VWAP и стоимость только реально заполненной части.",
      perpetual:"Плечо усиливает риск. Модель показывает гипотетический денежный результат, но НЕ знает настоящих требований биржи и НЕ рассчитывает ликвидацию.",
      research:"Валовая доходность не показывает торговое преимущество. Сравни стоимость оборота с модельным бенчмарком, не объявляя статистическую значимость.",
    },
    takeaways:{
      execution:"Стакан здесь заморожен. Отмены заявок, скрытая ликвидность, очередь, задержки и невозможность фактического исполнения не моделируются.",
      perpetual:"Расчёт допускает удержание позиции до условного закрытия. Биржа могла бы ликвидировать позицию раньше. Cross/isolated margin, mark price, комиссии ликвидации и динамический funding отсутствуют.",
      research:"Простая арифметика процентов при постоянной базе оборота, а не equity-curve или честный бэктест. Здесь не проверены OOS, переобучение, сопоставимость рисков или реальные спреды.",
    },
    units:{
      quantity:"Заявка на покупку, ед.",fee:"Комиссия taker, б.п.",margin:"Залог, $",leverage:"Условное плечо, ×",move:"Неблагоприятное движение, %",
      perpFee:"Комиссия каждой стороны, б.п.",funding:"Funding: long платит (+), получает (−), б.п.",
      gross:"Валовая доходность стратегии, %",benchmark:"Доходность условного benchmark, %",
      trips:"Круговых сделок",tradeFee:"Комиссия на каждую сторону, б.п.",
    },
    metrics:{
      requested:"Запрошено",filled:"Исполнено в снимке",unfilled:"Не исполнено",vwap:"VWAP снимка",slippage:"Проскальзывание от best ask, б.п.",fee:"Модельная комиссия, $",
      notional:"Экспозиция, $",pnl:"Изменение цены, $",fees:"Две комиссии, $",funding:"Funding cash flow, $",residual:"Остаток при допущении отсутствия ликвидации, $",
      friction:"Упрощённые издержки, п.п.",net:"Модельный результат после комиссий, %",delta:"Разница против benchmark, п.п.",
    },
    researchPrompt:{
      execution:"Что меняется, если реальная цена исчезает до исполнения? Какие данные об очереди и времени потребуются?",
      perpetual:"Почему здесь нельзя выводить liquidation price или совет по размеру позиции из числа на экране?",
      research:"Сколько стратегий вы перебрали до этого результата? Когда впервые увидели независимую выборку?",
    },
  },
  en:{
    back:"Back to Academy",eyebrow:"VETO ACADEMY / PROFESSIONAL · RESEARCH BETA",
    title:"QUESTION THE NUMBER. TEST THE MECHANISM.",
    intro:"Three connected research cases: frozen order-book execution, simplified perpetual risk, and turnover-aware strategy comparisons. Every figure is synthetic. Not a live market, completed professional course, or trading recommendation.",
    source:"SOURCE · SYNTHETIC DATA",limit:"VERDICT · NOT PROOF OF PROFITABILITY",
    read:"Book chapters",lab:"Open related lab",params:"Illustrative assumptions",
    observe:"Model output",memo:"Researcher notes",note:"Record what evidence would be needed for a real-market test. Nothing is transmitted to a server.",
    notePlaceholder:"Sources, data availability, costs, omitted risks, alternative explanations...",
    export:"Export local research memo (.md)",warning:"CAUTION: no executable exchange quote or forecast. Critical real-world mechanics are deliberately omitted. The exported memo must not be represented as authenticated market evidence.",
    invalid:"Please review the inputs: invalid numerical assumptions are rejected.",
    chapters:"Read chapter",step:"Case",status:"Read-only educational calculation · no keys or orders",
    names:{execution:"Execution is not the quote",perpetual:"Perpetuals without illusions",research:"Backtest under scrutiny"},
    subtitles:{
      execution:"A snapshot cannot promise your fill price. Calculate available depth, VWAP and the fee on only the filled portion.",
      perpetual:"Leverage magnifies exposure. The cash illustration does NOT know venue margin rules and must NOT infer a liquidation threshold.",
      research:"Gross returns are not evidence of edge. Compare a toy fixed-notional trading-cost estimate against a hypothetical benchmark, without claiming significance.",
    },
    takeaways:{
      execution:"Frozen order book: cancellations, hidden liquidity, queue priority, latency, and executable prices are absent.",
      perpetual:"This illustration assumes the position remains open until a hypothetical exit. A real venue might liquidate earlier. Cross margin, mark prices, liquidation fees and dynamic funding are absent.",
      research:"Simple percentage-point arithmetic at fixed turnover notional, not an equity curve or genuine backtest. OOS independence, multiple-testing correction, risk matching and spread are unverified.",
    },
    units:{
      quantity:"Market buy size, units",fee:"Taker fee, bps",margin:"Margin, $",leverage:"Illustrative leverage, ×",move:"Adverse move, %",
      perpFee:"Each-side fee, bps",funding:"Funding: long pays (+), receives (−), bps",
      gross:"Gross strategy return, %",benchmark:"Hypothetical benchmark return, %",
      trips:"Round trips",tradeFee:"Each-side fee, bps",
    },
    metrics:{
      requested:"Requested",filled:"Filled in snapshot",unfilled:"Unfilled",vwap:"Snapshot VWAP",slippage:"Slippage from best ask, bps",fee:"Model taker fee, $",
      notional:"Exposure, $",pnl:"Price P&L, $",fees:"Two fees, $",funding:"Funding cash flow, $",residual:"Residual assuming no liquidation, $",
      friction:"Simplified costs, percentage points",net:"Illustrative after-fee return, %",delta:"Difference vs benchmark, points",
    },
    researchPrompt:{
      execution:"What happens if displayed liquidity vanishes? What queue/timing evidence would you need?",
      perpetual:"Why can't this number identify a real liquidation price or safe position size?",
      research:"How many variants were screened? When did you first inspect the supposedly untouched holdout?",
    },
  },
  hy:{
    back:"Վերադառնալ ակադեմիա",eyebrow:"VETO ACADEMY / PROFESSIONAL · ՀԵՏԱԶՈՏԱԿԱՆ ՓՈՐՁՆԱԿԱՆ",
    title:"ԿԱՍԿԱԾԻ՛Ր ԹՎԻՆ։ ՍՏՈՒԳԻ՛Ր ՄԵԽԱՆԻԶՄԸ։",
    intro:"Երեք ուսումնական ուսումնասիրություն՝ պատվերների գրքում կատարում, ֆյուչերսի ռիսկ և ռազմավարության ծախսեր։ Բոլոր թվերը պայմանական են։ Սա իրական շուկա կամ ավարտված մասնագիտական ծրագիր չէ։",
    source:"ԱՂԲՅՈՒՐ · ՊԱՅՄԱՆԱԿԱՆ ՏՎՅԱԼՆԵՐ",limit:"ԵԶՐԱԿԱՑՈՒԹՅՈՒՆ · ՇԱՀՈՒԹԱԲԵՐՈՒԹՅՈՒՆԸ ՉԻ ԱՊԱՑՈՒՑՎԵԼ",
    read:"Գրքի գլուխները",lab:"Բացել համապատասխան լաբորատորիան",params:"Պայմանական մուտքեր",
    observe:"Մոդելի արդյունքները",memo:"Հետազոտողի նշումներ",note:"Գրիր, թե ինչ ապացույցներ կպահանջվեին իրական շուկայում ստուգելու համար։ Սերվերին տվյալ չի ուղարկվում։",
    notePlaceholder:"Աղբյուրներ, ժամանակ, ծախսեր, սահմանափակումներ, այլ բացատրություններ...",
    export:"Պահպանել տեղական ուսումնասիրությունը (.md)",warning:"ԶԳՈՒՇԱՑՈՒՄ․ այստեղ իրական բորսայական գին կամ կանխատեսում չկա։ Կարևոր մեխանիզմները բացակայում են։ Արտահանումը չի հաստատում շուկայական աղբյուրը։",
    invalid:"Ստուգիր թվերը․ անթույլատրելի մուտքերը մերժվում են։",
    chapters:"Կարդալ գլուխը",step:"Դեպք",status:"Ուսումնական հաշվարկ · առանց բանալիների և պատվերների",
    names:{execution:"Կատարման գինը",perpetual:"Ֆյուչերսի իրական ռիսկը",research:"Բեքթեստի ստուգում"},
    subtitles:{
      execution:"Պատվերների գրքի լուսանկարը չի երաշխավորում կատարումը։ Հաշվիր հասանելի քանակը, միջին գինը և միայն կատարված մասի վճարը։",
      perpetual:"Լծակը մեծացնում է ռիսկը։ Այս հաշվարկը չգիտի բորսայի մարժայի կանոնները և չի գտնում լիկվիդացիայի գինը։",
      research:"Համախառն շահույթը առավելության ապացույց չէ։ Համեմատիր պայմանական ծախսերը և benchmark-ը՝ առանց վիճակագրական եզրակացության։",
    },
    takeaways:{
      execution:"Գիրքը սառեցված է։ Չեն մոդելավորվում չեղարկումները, թաքնված իրացվելիությունը, հերթը, ուշացումը կամ իրական կատարումը։",
      perpetual:"Ենթադրվում է, որ դիրքը պահվում է մինչև պայմանական փակումը։ Իրական բորսան կարող էր ավելի շուտ լիկվիդացնել։ Մարժայի և funding-ի ամբողջ մեխանիզմը ներառված չէ։",
      research:"Պարզ տոկոսային հաշվարկ է հաստատուն ծավալի դեպքում, ոչ իրական բեքթեստ։ Անկախ տվյալները, ռիսկերի համադրումը և սպրեդը չեն ստուգվել։",
    },
    units:{
      quantity:"Գնման քանակ, միավոր",fee:"Taker վճար, բազիսային կետ",margin:"Գրավ, $",leverage:"Պայմանական լծակ, ×",move:"Անբարենպաստ շարժ, %",
      perpFee:"Յուրաքանչյուր կողմի վճար, բ.կ.",funding:"Funding. long-ը վճարում է (+) կամ ստանում (−), բ.կ.",
      gross:"Ռազմավարության համախառն եկամուտ, %",benchmark:"Պայմանական benchmark, %",
      trips:"Առքուվաճառքի շրջաններ",tradeFee:"Յուրաքանչյուր կողմի վճար, բ.կ.",
    },
    metrics:{
      requested:"Պահանջված",filled:"Կատարված",unfilled:"Չկատարված",vwap:"Միջին կշռված գին",slippage:"Շեղում best ask-ից, բ.կ.",fee:"Պայմանական միջնորդավճար, $",
      notional:"Դիրքի չափ, $",pnl:"Գնի արդյունք, $",fees:"Երկու վճար, $",funding:"Funding դրամական հոսք, $",residual:"Մնացորդ՝ առանց լիկվիդացիայի ենթադրությամբ, $",
      friction:"Պարզեցված ծախսեր, տոկոսային կետ",net:"Վճարներից հետո պայմանական արդյունք, %",delta:"Տարբերությունը benchmark-ից, կետ",
    },
    researchPrompt:{
      execution:"Ի՞նչ կլինի, եթե հայտերը անհետանան մինչև կատարումը։ Ի՞նչ ժամանակային տվյալներ են պետք։",
      perpetual:"Ինչո՞ւ հնարավոր չէ այստեղից գտնել իրական լիկվիդացիայի գինը կամ անվտանգ դիրքի չափը։",
      research:"Քանի՞ տարբերակ է փորձարկվել։ Ե՞րբ ես առաջին անգամ ուսումնասիրել անկախ տվյալները։",
    },
  }
} as const;

type InputKey="quantity"|"fee"|"margin"|"leverage"|"move"|"perpFee"|"funding"|"gross"|"benchmark"|"trips"|"tradeFee";
const INITIAL:Record<InputKey,number>={quantity:6,fee:10,margin:100,leverage:20,move:3,perpFee:10,funding:1,gross:12,benchmark:8,trips:20,tradeFee:10};
const SETTINGS:Record<ProfessionalCaseId,readonly {key:InputKey;min:number;max:number;step:number}[]>={
  execution:[{key:"quantity",min:0.01,max:1000,step:0.5},{key:"fee",min:0,max:100,step:1}],
  perpetual:[{key:"margin",min:1,max:1000000,step:10},{key:"leverage",min:1,max:50,step:1},{key:"move",min:0,max:100,step:0.5},{key:"perpFee",min:0,max:100,step:1},{key:"funding",min:-100,max:100,step:0.5}],
  research:[{key:"gross",min:-100,max:1000,step:1},{key:"benchmark",min:-100,max:1000,step:1},{key:"trips",min:0,max:1000,step:1},{key:"tradeFee",min:0,max:100,step:1}],
};
function fmt(n:number|null,locale:AcademyLanguage,digits=2){
  if(n===null||!Number.isFinite(n))return "—";
  const loc=locale==="ru"?"ru-RU":locale==="hy"?"hy-AM":"en-US";
  return n.toLocaleString(loc,{maximumFractionDigits:digits,minimumFractionDigits:0});
}

export function ProfessionalCasebook(){
  const {language,changeLanguage}=useAcademyLanguage();
  const t=CONTENT[language];
  const [caseId,setCaseId]=useState<ProfessionalCaseId>("execution");
  const [inputs,setInputs]=useState<Record<InputKey,number>>(INITIAL);
  const [notes,setNotes]=useState("");
  const selected=CASES.find(item=>item.id===caseId)!;
  const evidence=useMemo(()=>{
    try {
      if(caseId==="execution"){
        const a=simulateToyBookSweep(inputs.quantity,inputs.fee);
        return {
          metrics:[
            ["requested",a.requested],["filled",a.filled],["unfilled",a.unfilled],
            ["vwap",a.averagePrice],["slippage",a.slippageBps],["fee",a.takerFee]
          ] as readonly (readonly [string,number|null])[],
          parameters:[inputs.quantity,inputs.fee],
        };
      }
      if(caseId==="perpetual"){
        const p=stressToyPerpetual(inputs.margin,inputs.leverage,inputs.move,inputs.perpFee,inputs.funding);
        return {
          metrics:[["notional",p.notional],["pnl",p.marketPnl],["fees",p.roundTripFees],["funding",p.fundingCashFlow],["residual",p.hypotheticalResidual]] as readonly (readonly [string,number|null])[],
          parameters:[inputs.margin,inputs.leverage,inputs.move,inputs.perpFee,inputs.funding],
        };
      }
      const r=auditToyTurnover(inputs.gross,inputs.benchmark,inputs.trips,inputs.tradeFee);
      return {
        metrics:[["friction",r.simplifiedCostPercentPoints],["net",r.approximateNetReturnPercent],["delta",r.comparisonDeltaPoints]] as readonly (readonly [string,number|null])[],
        parameters:[inputs.gross,inputs.benchmark,inputs.trips,inputs.tradeFee],
      };
    } catch {
      return null;
    }
  },[caseId,inputs]);

  useEffect(()=>{
    const restore=()=>{
      const id=window.location.hash.replace(/^#case-/,"");
      if(CASES.some(item=>item.id===id))setCaseId(id as ProfessionalCaseId);
    };
    restore();
    window.addEventListener("hashchange",restore);
    return()=>window.removeEventListener("hashchange",restore);
  },[]);

  function choose(id:ProfessionalCaseId){
    setCaseId(id);
    setNotes("");
    window.history.replaceState(null,"","#case-"+id);
    window.requestAnimationFrame(()=>document.getElementById("professional-case")?.scrollIntoView({behavior:"auto",block:"start"}));
  }
  function exportMemo(){
    if(!evidence)return;
    const body=createProfessionalMemo(caseId,language,evidence.parameters,notes);
    const blob=new Blob([body],{type:"text/markdown;charset=utf-8"});
    const objectUrl=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=objectUrl;
    a.download="veto-professional-"+caseId+"-"+language+".md";
    document.body.appendChild(a);a.click();a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
  }

  return <main lang={language} className="veto-academy-theme-page min-h-screen min-w-0 overflow-x-clip bg-[#050607] text-[#f6f5f2]">
    <PublicNav/>
    <div className="mx-auto w-full max-w-[1450px] min-w-0 px-3 pb-24 pt-6 min-[380px]:px-5 sm:px-8 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 text-sm text-white/60 hover:text-white"><ArrowLeft className="size-4"/>{t.back}</Link>
        <div className="flex gap-1 rounded-xl border border-white/10 bg-white/[.04] p-1" role="group" aria-label="Casebook language">
          {ACADEMY_LANGUAGES.map(x=><button key={x.code} type="button" onClick={()=>changeLanguage(x.code)} aria-pressed={language===x.code} className={`min-h-11 rounded-lg px-3 text-xs font-bold ${language===x.code?"bg-[#ff604a] text-black":"text-white/70 hover:bg-white/10"}`}>{x.code.toUpperCase()}</button>)}
        </div>
      </div>
      <header className="mt-12 max-w-[1050px] border-b border-white/10 pb-10">
        <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#ff725d]">{t.eyebrow}</p>
        <h1 className="mt-5 break-words text-[clamp(2rem,6vw,5.7rem)] font-black leading-[.98] tracking-[-.06em]">{t.title}</h1>
        <p className="mt-6 max-w-[790px] text-sm leading-8 text-white/65 sm:text-base">{t.intro}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="rounded-full border border-[#ff604a]/30 bg-[#ff604a]/[.07] px-3 py-2 text-[10px] font-bold uppercase tracking-[.08em] text-[#ff8b79]">{t.source}</span>
          <span className="rounded-full border border-white/15 px-3 py-2 text-[10px] font-bold uppercase tracking-[.08em] text-white/60">{t.limit}</span>
        </div>
      </header>
      <div className="mt-10 grid min-w-0 gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label={t.step} className="grid gap-2 self-start sm:grid-cols-3 lg:sticky lg:top-28 lg:grid-cols-1">
          {CASES.map(item=><button key={item.id} type="button" aria-current={caseId===item.id?"step":undefined} onClick={()=>choose(item.id)}
            className={`flex min-h-[66px] min-w-0 items-center gap-4 rounded-xl border px-4 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff604a] ${caseId===item.id?"border-[#ff604a]/55 bg-[#ff604a]/10 text-white":"border-white/10 bg-white/[.02] text-white/65 hover:bg-white/[.055]"}`}>
            <span className="shrink-0 font-mono text-xs font-bold text-[#ff725d]">{item.number}</span>
            <span className="min-w-0 text-sm font-semibold leading-5">{t.names[item.id]}</span>
          </button>)}
        </nav>
        <article id="professional-case" className="min-w-0 scroll-mt-28">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#ff725d]">{t.step} / {selected.number} — {t.status}</p>
          <h2 className="mt-4 break-words text-[clamp(1.7rem,4.3vw,3.5rem)] font-bold leading-[1.06] tracking-[-.045em]">{t.names[caseId]}</h2>
          <p className="mt-5 max-w-[800px] text-sm leading-8 text-white/65 sm:text-base">{t.subtitles[caseId]}</p>
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <BookOpen className="mr-1 size-4 text-[#ff725d]"/><span className="mr-2 text-xs text-white/55">{t.read}</span>
            {selected.book.map(id=><a key={id} href={`/academy/book#chapter-${id}`} aria-label={t.chapters+" "+id} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-bold hover:border-[#ff604a]/45">{id}<ArrowRight className="size-3.5 text-[#ff725d]"/></a>)}
            <a className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#ff604a]/35 bg-[#ff604a]/[.07] px-3 text-xs font-bold hover:bg-[#ff604a]/15" href={`/academy#${selected.lab}`}><FlaskConical className="size-4 text-[#ff725d]"/>{t.lab}</a>
          </div>
          <section className="mt-8 rounded-2xl border border-white/10 bg-white/[.03] p-5 sm:p-8">
            <h3 className="text-[11px] font-bold uppercase tracking-[.18em] text-white/65">{t.params}</h3>
            <div className="mt-5 grid min-w-0 gap-5 sm:grid-cols-2">
              {SETTINGS[caseId].map(setting=><label key={setting.key} className="block min-w-0 text-xs font-semibold text-white/65">
                <span className="block break-words leading-5">{t.units[setting.key]}</span>
                <input type="number" inputMode="decimal" min={setting.min} max={setting.max} step={setting.step}
                  value={Number.isNaN(inputs[setting.key])?"":inputs[setting.key]} onChange={event=>setInputs(before=>({...before,[setting.key]:event.target.value===""?NaN:Number(event.target.value)}))}
                  aria-invalid={!Number.isFinite(inputs[setting.key])||inputs[setting.key]<setting.min||inputs[setting.key]>setting.max||setting.key==="trips"&&!Number.isInteger(inputs.trips)}
                  className="mt-2 min-h-[48px] w-full min-w-0 rounded-xl border border-white/15 bg-[#080a0c] px-4 text-base font-semibold text-white outline-none focus:border-[#ff604a]"/>
              </label>)}
            </div>
            <p className="mt-5 text-xs leading-6 text-white/40">{t.source} · {t.status}</p>
          </section>
          <section className="mt-4 rounded-2xl border border-[#ff604a]/25 bg-[radial-gradient(circle_at_100%_0%,rgba(255,96,74,.075),transparent_45%),#0c0d0f] p-5 sm:p-8" aria-live="polite">
            <h3 className="text-[11px] font-bold uppercase tracking-[.18em] text-[#ff8c79]">{t.observe}</h3>
            {evidence?<div className="mt-5 grid gap-3 sm:grid-cols-2">
              {evidence.metrics.map(([key,value])=><div key={key} className="min-w-0 rounded-xl border border-white/[.07] bg-white/[.025] p-4">
                <p className="min-h-[32px] break-words text-xs leading-5 text-white/50">{t.metrics[key as keyof typeof t.metrics]}</p>
                <p className="mt-3 break-all font-mono text-[clamp(1.1rem,2.3vw,1.65rem)] font-bold tabular-nums">{fmt(value,language,4)}</p>
              </div>)}
            </div>:<p className="mt-5 text-sm leading-7 text-[#ff8c79]">{t.invalid}</p>}
            <p className="mt-6 border-t border-white/10 pt-5 text-sm leading-7 text-white/65"><ShieldAlert className="mr-2 inline size-4 text-[#ff725d]"/>{t.takeaways[caseId]}</p>
          </section>
          <section className="mt-4 rounded-2xl border border-white/10 bg-white/[.02] p-5 sm:p-8">
            <h3 className="text-[11px] font-bold uppercase tracking-[.18em] text-[#ff8c79]">{t.memo}</h3>
            <p className="mt-3 text-sm leading-7 text-white/70">{t.researchPrompt[caseId]}</p>
            <label className="mt-5 block text-xs leading-6 text-white/50">{t.note}
              <textarea rows={5} maxLength={1600} value={notes} onChange={event=>setNotes(event.target.value)} placeholder={t.notePlaceholder}
                className="mt-3 block min-h-[128px] w-full resize-y rounded-xl border border-white/15 bg-[#090a0c] p-4 text-sm leading-7 text-white outline-none placeholder:text-white/25 focus:border-[#ff604a]"/>
            </label>
            <button type="button" disabled={!evidence} onClick={exportMemo}
              className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ff604a] px-5 text-sm font-bold text-[#1c0905] transition hover:bg-[#ff806e] disabled:cursor-not-allowed disabled:opacity-30">
              <Download className="size-4"/>{t.export}
            </button>
            <p className="mt-6 text-xs leading-7 text-white/45">{t.warning}</p>
          </section>
          <Link to="/academy/quantitative" className="mt-7 flex min-h-[64px] min-w-0 items-center justify-between gap-4 rounded-xl border border-[#ff604a]/35 bg-[#ff604a]/[.07] p-4 text-sm font-semibold text-white transition hover:bg-[#ff604a]/15">
            <span className="min-w-0 break-words">{language==="ru"?"Продолжить: Quantitative Research — проверка гипотез":language==="hy"?"Շարունակել՝ Quantitative Research և վարկածների ստուգում":"Next: Quantitative Research — test the hypothesis"}</span>
            <ArrowRight className="size-5 shrink-0 text-[#ff806d]"/>
          </Link>
        </article>
      </div>
    </div>
  </main>;
}
