import { AcademyBehaviorPractice } from "@/components/academy/academy-five-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import {useMemo,useState} from "react";
import {ArrowLeftRight,BrainCircuit,BookOpen,RotateCcw,ShieldAlert} from "lucide-react";
import type {AcademyLanguage} from "@/lib/academy-language";
import {framingExperiment,sunkCostExperiment,turnoverFrictionExperiment,type Frame} from "@/domain/education/behavior-math";

const COPY={
  ru:{
    tag:"BEHAVIOR LAB / 008",title:"Два описания. Одно решение. Разные эмоции.",
    intro:"Три интерактивных эксперимента о финансовых решениях. Никаких рынков, профилирования личности и «психологических диагнозов» — только проверяемые денежные последствия.",
    framing:"Фрейминг",sunk:"Невозвратные затраты",turnover:"Цена лишних сделок",
    gain:"Описание: возможность",loss:"Описание: потеря",sure:"Гарантированный вариант",lottery:"Вариант с неопределённостью",
    gainSure:"Получить 300 единиц наверняка",gainLottery:"50% получить 600; 50% получить 0",
    lossSure:"Из 1000 потерять 700 наверняка",lossLottery:"50% потерять 400; 50% потерять 1000",
    youChoose:"Какой вариант ты рассмотрел бы?",show:"ПОКАЗАТЬ ЭКОНОМИКУ ВАРИАНТОВ",clear:"Сбросить выбор",
    noteFrame:"Оба описания приводят к одинаковой структуре итогового капитала: фиксированные 300 против лотереи с итогами 600 или 0 (по 50%). Математическое ожидание обоих вариантов — 300. Но риск вариантов различается. Твой ответ не измеряет «степень иррациональности».",
    stable:"Итог при гарантии",lotteryExp:"Ожидаемый итог лотереи",lotteryRange:"Итоги лотереи",
    past:"Уже потрачено и не вернуть",revenue:"Ожидаемые будущие поступления",cost:"Будущие затраты",
    net:"Условная будущая разница",pastAccounting:"Условный итог с учётом прошлых расходов",
    noteSunk:"Сумма прошлых невозвратных расходов изменяет ретроспективный бухгалтерский итог, но не арифметику *идентичных будущих потоков*. Реальная рекомендация потребовала бы надёжности прогнозов, альтернатив и юридических ограничений.",
    few:"Меньше круговых сделок",many:"Больше круговых сделок",bps:"Условные расходы за круговую сделку · bps",base:"Постоянная база оборота · условных единиц",
    fewCost:"Сумма расходов · реже",manyCost:"Сумма расходов · чаще",extra:"Дополнительные расходы",
    noteTurn:"Суммируем условные издержки от одинаковой постоянной базы оборота. Это НЕ доходность портфеля, не исторический тест и не доказательство, что меньше сделок всегда лучше.",
    disclosure:"Исследовательские иллюстрации по идеям Канемана, Тверски, Талера, Одеана и Барбера. Отдельный выбор не доказывает когнитивное искажение. Ответы не сохраняются на сервере. Никаких сделок и советов по позиции.",
    read:"Читать главы о психологии решений",
  },
  en:{
    tag:"BEHAVIOR LAB / 008",title:"Two descriptions. One decision. Different feelings.",
    intro:"Three interactive experiments in financial choices. No market orders, personality profiling or psychological diagnoses — just comparable monetary consequences.",
    framing:"Framing",sunk:"Sunk costs",turnover:"Overtrading friction",
    gain:"Frame: opportunity",loss:"Frame: loss",sure:"Certain option",lottery:"Uncertain option",
    gainSure:"Receive 300 units for sure",gainLottery:"50% receive 600; 50% receive 0",
    lossSure:"From 1000, lose 700 for sure",lossLottery:"50% lose 400; 50% lose 1000",
    youChoose:"Which would you consider?",show:"COMPARE UNDERLYING OUTCOMES",clear:"Clear choice",
    noteFrame:"Both frames have the exact same final-wealth choice: certain 300, or 600/0 with 50% chance each. Both have expected wealth 300, but their risks are different. One response does not measure personal irrationality.",
    stable:"Sure final wealth",lotteryExp:"Expected lottery wealth",lotteryRange:"Lottery final values",
    past:"Already spent, unrecoverable",revenue:"Hypothetical future receipts",cost:"Future continuation cost",
    net:"Illustrative forward net",pastAccounting:"Illustrative lifetime accounting net",
    noteSunk:"Past unrecoverable expense affects retrospective accounting but not identical forward cash-flow arithmetic. Real decisions also depend on forecast reliability, alternatives, legal commitments and constraints.",
    few:"Fewer round trips",many:"More round trips",bps:"Model round-trip expense · bps",base:"Fixed turnover base · teaching units",
    fewCost:"Simple friction · fewer",manyCost:"Simple friction · more",extra:"Extra simple friction",
    noteTurn:"Additive hypothetical costs applied to the same constant turnover base. NOT realised portfolio return or proof that every lower-frequency strategy is superior.",
    disclosure:"Thought experiments informed by Kahneman, Tversky, Thaler, Odean and Barber. A single answer does not diagnose bias. Your selection is not stored on a server. No exchange activity or position advice.",
    read:"Read the behavioral-finance chapters",
  },
  hy:{
    tag:"BEHAVIOR LAB / 008",title:"Երկու ներկայացում։ Նույն ընտրություն։ Տարբեր զգացում։",
    intro:"Ֆինանսական ընտրության երեք ինտերակտիվ փորձ։ Առանց իրական շուկայի, հոգեբանական ախտորոշման կամ անձնական բնութագրերի գնահատման։",
    framing:"Ներկայացման ձև",sunk:"Անվերադարձ ծախսեր",turnover:"Հաճախակի գործարքների գին",
    gain:"Ներկայացում՝ հնարավորություն",loss:"Ներկայացում՝ կորուստ",sure:"Հաստատ տարբերակ",lottery:"Անորոշ տարբերակ",
    gainSure:"Հաստատ ստանալ 300 միավոր",gainLottery:"50% ստանալ 600, 50%՝ 0",
    lossSure:"1000-ից հաստատ կորցնել 700",lossLottery:"50% կորցնել 400, 50%՝ 1000",
    youChoose:"Ո՞ր տարբերակը կդիտարկեիր",show:"ՀԱՄԵՄԱՏԵԼ ԻՐԱԿԱՆ ԱՐԴՅՈՒՆՔՆԵՐԸ",clear:"Մաքրել ընտրությունը",
    noteFrame:"Երկու ձևակերպման վերջնական արդյունքները նույնն են՝ հաստատ 300 կամ 50% հավանականությամբ 600/0։ Սպասվող վերջնական կապիտալը երկու դեպքում էլ 300 է, բայց ռիսկերը տարբեր են։ Մեկ պատասխանը չի ապացուցում անձնական կողմնակալություն։",
    stable:"Հաստատ վերջնական գումար",lotteryExp:"Լոտոյի սպասվող գումար",lotteryRange:"Լոտոյի արդյունքներ",
    past:"Նախկինում ծախսված, անվերադարձ",revenue:"Պայմանական ապագա մուտքեր",cost:"Շարունակության ապագա ծախս",
    net:"Պայմանական ապագա տարբերություն",pastAccounting:"Պայմանական ընդհանուր հաշվապահական արդյունք",
    noteSunk:"Նախկին անվերադարձ ծախսերը փոխում են անցյալի հաշվապահական արդյունքը, բայց ոչ նույն ապագա հոսքերի հաշվարկը։ Իրական որոշման համար պետք են նաև այլընտրանքների և ռիսկի գնահատականներ։",
    few:"Քիչ ամբողջական գործարքներ",many:"Շատ ամբողջական գործարքներ",bps:"Պայմանական վճար մեկ ցիկլի համար · bps",base:"Հաստատ շրջանառության բազա",
    fewCost:"Ծախս՝ քիչ ցիկլերով",manyCost:"Ծախս՝ շատ ցիկլերով",extra:"Լրացուցիչ ծախս",
    noteTurn:"Հաշվում ենք հաստատ շրջանառության պայմանական գումարային ծախսերը։ Սա պորտֆելի եկամտաբերության կանխատեսում չէ։ Ավելի քիչ գործարքները միշտ լավ չեն բոլոր իրավիճակներում։",
    disclosure:"Ուսումնական մտավոր փորձեր՝ Կանեմանի, Տվերսկու, Թալերի, Օդեանի և Բարբերի հետազոտությունների հիման վրա։ Մեկ պատասխանը հոգեբանական ախտորոշում չէ։ Ընտրությունը սերվերում չի պահվում։",
    read:"Կարդալ ֆինանսական վարքագծի գլուխները",
  }
} satisfies Record<AcademyLanguage,Record<string,string>>;
function NumberField({label,value,setValue,min=0,max=1000,step=1}:{label:string;value:number;setValue:(n:number)=>void;min?:number;max?:number;step?:number}){
 return <label className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-[#090a0c] p-3">
   <span className="min-h-10 text-xs leading-5 text-white/55">{label}</span>
   <input aria-label={label} type="number" inputMode="decimal" min={min} max={max} step={step} value={value}
     onChange={e=>{const v=Number(e.target.value);if(Number.isFinite(v))setValue(Math.max(min,Math.min(max,v)));}}
     className="min-w-0 w-full bg-transparent font-mono text-lg font-semibold text-white outline-none focus:text-[#a95270]"/>
 </label>;
}
function Metric({label,value}:{label:string;value:string}){
 return <div className="min-w-0 rounded-xl border border-white/10 bg-[#090a0c] p-4">
   <div className="min-h-9 text-[11px] leading-5 text-white/50">{label}</div>
   <div className="mt-2 break-all font-mono text-xl font-bold text-white min-[420px]:text-2xl">{value}</div>
 </div>;
}
const fmt=(x:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(x);
export function AcademyBehaviorLab({language}:{language:AcademyLanguage}){
 const t=COPY[language];const [mode,setMode]=useState<"framing"|"sunk"|"turnover">("framing");
 const [frame,setFrame]=useState<Frame>("gain");const [choice,setChoice]=useState<"sure"|"lottery"|null>(null);
 const [showEconomics,setShowEconomics]=useState(false);
 const [past,setPast]=useState(500),[futureRevenue,setRevenue]=useState(160),[futureCost,setCost]=useState(120);
 const [cyclesFew,setFew]=useState(5),[cyclesMany,setMany]=useState(30),[feeBps,setFeeBps]=useState(20),[base,setBase]=useState(1000);
 const dataFrame=useMemo(()=>framingExperiment(frame),[frame]);
 const dataSunk=useMemo(()=>sunkCostExperiment(past,futureRevenue,futureCost),[past,futureRevenue,futureCost]);
 const dataTurn=useMemo(()=>turnoverFrictionExperiment(cyclesFew,cyclesMany,feeBps,base),[cyclesFew,cyclesMany,feeBps,base]);
 const number=(v:number)=>fmt(v);
 const switchFrame=(value:Frame)=>{setFrame(value);setChoice(null);setShowEconomics(false);};
 return <section id="behavior-lab" className="mt-16 min-w-0 scroll-mt-32 border-t border-white/10 pt-14">
   <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.16em] text-[#a95270]"><BrainCircuit className="size-4"/>{t.tag}</div>
   <h2 className="mt-4 max-w-5xl break-words text-3xl font-black tracking-[-.05em] sm:text-5xl">{t.title}</h2>
   <AcademyLabIntro lab="behavior" language={language} details={t.intro}/>
   <div role="group" aria-label="Behavioral education scenarios" className="mt-8 grid grid-cols-1 gap-2 min-[390px]:grid-cols-3">
    {(["framing","sunk","turnover"] as const).map(id=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>setMode(id)}
       className={`min-h-12 min-w-0 rounded-xl border px-3 py-3 text-center text-xs font-bold leading-5 transition ${mode===id?"border-[#a95270]/60 bg-[#a95270]/[.12] text-white":"border-white/10 text-white/60 hover:bg-white/5"}`}>{t[id]}</button>)}
   </div>
   <div className="mt-4 min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7">
    {mode==="framing"&&<>
      <div role="group" aria-label="Framing scenario" className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
        {(["gain","loss"] as const).map(f=><button type="button" key={f} aria-pressed={frame===f} onClick={()=>switchFrame(f)}
          className={`min-h-12 rounded-xl border px-3 py-3 text-xs font-semibold ${frame===f?"border-[#a95270]/55 bg-[#a95270]/10 text-white":"border-white/10 text-white/55"}`}>{t[f]}</button>)}
      </div>
      <p className="mt-6 text-sm font-semibold">{t.youChoose}</p>
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
        {(["sure","lottery"] as const).map(item=><button key={item} type="button" aria-pressed={choice===item} onClick={()=>setChoice(item)}
          className={`flex min-h-[115px] min-w-0 flex-col items-start justify-center gap-2 rounded-xl border px-4 py-4 text-left transition ${choice===item?"border-[#a95270]/60 bg-[#a95270]/[.11]":"border-white/10 bg-[#090a0d] hover:border-white/25"}`}>
          <span className="text-[10px] font-bold tracking-[.1em] text-[#d58fa5]">{t[item]}</span>
          <span className="break-words text-sm font-semibold leading-6">{frame==="gain"?t[item==="sure"?"gainSure":"gainLottery"]:t[item==="sure"?"lossSure":"lossLottery"]}</span>
        </button>)}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={()=>setShowEconomics(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#a95270] px-4 py-3 text-xs font-bold text-[#190706] hover:bg-[#e7adbd]"><ArrowLeftRight className="size-4"/>{t.show}</button>
        <button type="button" onClick={()=>{setChoice(null);setShowEconomics(false);}} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs text-white/60"><RotateCcw className="size-4"/>{t.clear}</button>
      </div>
      {showEconomics&&<div className="mt-6">
        <div className="grid min-w-0 gap-3 min-[400px]:grid-cols-3">
          <Metric label={t.stable} value={number(dataFrame.sureFinalWealth)}/>
          <Metric label={t.lotteryExp} value={number(dataFrame.lotteryExpectedWealth)}/>
          <Metric label={t.lotteryRange} value={`${number(dataFrame.lotteryFinalLow)} / ${number(dataFrame.lotteryFinalHigh)}`}/>
        </div><p className="mt-4 text-xs leading-6 text-white/55">{t.noteFrame}</p>
      </div>}
    </>}
    {mode==="sunk"&&<>
      <div className="grid min-w-0 gap-3 min-[420px]:grid-cols-3">
        <NumberField label={t.past} value={past} setValue={setPast} max={10000}/>
        <NumberField label={t.revenue} value={futureRevenue} setValue={setRevenue} max={10000}/>
        <NumberField label={t.cost} value={futureCost} setValue={setCost} max={10000}/>
      </div>
      <div className="mt-4 grid min-w-0 gap-3 min-[400px]:grid-cols-2">
        <Metric label={t.net} value={number(dataSunk.incrementalFutureNet)}/>
        <Metric label={t.pastAccounting} value={number(dataSunk.lifetimeAccountingNet)}/>
      </div><p className="mt-5 text-xs leading-6 text-white/55">{t.noteSunk}</p>
    </>}
    {mode==="turnover"&&<>
      <div className="grid min-w-0 gap-3 min-[420px]:grid-cols-2">
        <NumberField label={t.few} value={cyclesFew} setValue={setFew} max={1000}/>
        <NumberField label={t.many} value={cyclesMany} setValue={setMany} max={1000}/>
        <NumberField label={t.bps} value={feeBps} setValue={setFeeBps} max={1000}/>
        <NumberField label={t.base} value={base} setValue={setBase} max={1000000}/>
      </div>
      <div className="mt-4 grid min-w-0 gap-3 min-[400px]:grid-cols-3">
        <Metric label={t.fewCost} value={number(dataTurn.fewFee)}/>
        <Metric label={t.manyCost} value={number(dataTurn.manyFee)}/>
        <Metric label={t.extra} value={number(dataTurn.difference)}/>
      </div><p className="mt-5 text-xs leading-6 text-white/55">{t.noteTurn}</p>
    </>}
   </div>
   {mode==="framing"&&<AcademyBehaviorPractice key={`${frame}:${dataFrame.sureFinalWealth}:${dataFrame.lotteryExpectedWealth}`}
     language={language} sure={dataFrame.sureFinalWealth} lotteryExpected={dataFrame.lotteryExpectedWealth}
     onExample={()=>switchFrame(frame==="gain"?"loss":"gain")} onReset={()=>switchFrame("gain")}/>}
   <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.02] p-4 text-xs leading-6 text-white/55"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#a95270]"/><AcademyLabMore language={language} text={t.disclosure}/></div>
   <a href="/academy/book#chapter-25" className="mt-4 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[#d58fa5] hover:text-white"><BookOpen className="size-4"/>{t.read}</a>
 </section>;
}
