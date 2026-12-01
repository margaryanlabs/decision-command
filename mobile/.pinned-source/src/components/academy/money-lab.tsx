import { AcademyMoneyPractice } from "@/components/academy/academy-five-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import { useMemo, useState } from "react";
import { ArrowRightLeft, Landmark, Minus, Plus } from "lucide-react";
import { calculateBalanceScenario, type MoneyScenario, type AccountDeltas } from "@/domain/education/money-math";
import type { AcademyLanguage } from "@/lib/academy-language";

const SCENARIOS:MoneyScenario[]=["loan_creation","interbank_payment","principal_repayment"];
const COPY={
  ru:{
    kicker:"MONEY LAB / 002",heading:"Увидь деньги по обе стороны баланса",
    intro:"Три независимых учебных сценария. Мы показываем изменения требований и обязательств банков, а не прибыль инвестора.",
    amount:"Сумма операции",bankA:"БАНК А",bankB:"БАНК Б",assets:"АКТИВЫ",liabilities:"ОБЯЗАТЕЛЬСТВА",
    loans:"Кредиты",reserves:"Резервы",deposits:"Депозиты",equity:"Капитал",
    loan_creation:"Новый кредит",interbank_payment:"Платёж в другой банк",principal_repayment:"Погашение основного долга",
    notes:["Банк А одновременно создаёт кредитный актив и обязательство по депозиту.","Клиент оплачивает покупку со счёта в банке А на счёт в банке Б. Предполагаем, что резервы для расчёта доступны.","Клиент погашает основной долг существующим депозитом в том же банке. Проценты опущены."],
    caveat:"Это только изменения статей, а не полные балансы. Реальные платежи требуют ликвидности, соблюдения требований и учёта дополнительных счетов; «банк создаёт депозит» не означает «банк бесплатно создаёт богатство».",
    check:"В каждой таблице: изменение активов = изменение обязательств + изменение капитала.",
  },
  en:{
    kicker:"MONEY LAB / 002",heading:"See both sides of a balance sheet",
    intro:"Three independent educational snapshots. We show changes in bank claims and liabilities, not investment returns.",
    amount:"Transaction size",bankA:"BANK A",bankB:"BANK B",assets:"ASSETS",liabilities:"LIABILITIES",
    loans:"Loans",reserves:"Reserves",deposits:"Deposits",equity:"Equity",
    loan_creation:"Create a loan",interbank_payment:"Interbank payment",principal_repayment:"Repay principal",
    notes:["Bank A books a loan asset and an offsetting customer-deposit liability.","A depositor sends money from Bank A to a recipient at Bank B. Assume sufficient reserves are already available.","The borrower repays loan principal from a deposit at the same bank. Interest is excluded."],
    caveat:"Deltas only, not complete balance sheets. Real payments require liquidity, regulatory compliance and further accounting. Deposit creation does not mean free wealth.",
    check:"For each bank: change in assets = change in liabilities + change in equity.",
  },
  hy:{
    kicker:"MONEY LAB / 002",heading:"Տե՛ս հաշվեկշռի երկու կողմերը",
    intro:"Երեք անկախ ուսումնական սցենար։ Ցուցադրվում են բանկերի ակտիվների և պարտավորությունների փոփոխությունները, ոչ ներդրումային եկամուտը։",
    amount:"Գործարքի գումար",bankA:"ԲԱՆԿ Ա",bankB:"ԲԱՆԿ Բ",assets:"ԱԿՏԻՎՆԵՐ",liabilities:"ՊԱՐՏԱՎՈՐՈՒԹՅՈՒՆՆԵՐ",
    loans:"Վարկեր",reserves:"Պահուստներ",deposits:"Ավանդներ",equity:"Սեփական կապիտալ",
    loan_creation:"Նոր վարկ",interbank_payment:"Միջբանկային վճարում",principal_repayment:"Հիմնական պարտքի մարում",
    notes:["Բանկ Ա-ն գրանցում է վարկային ակտիվ և նույն չափի ավանդային պարտավորություն։","Գումարը փոխանցվում է Բանկ Ա-ից Բանկ Բ։ Ենթադրվում է, որ հաշվարկի համար պահուստները բավարար են։","Վարկառուն նույն բանկի ավանդից մարում է հիմնական պարտքը։ Տոկոսները հաշվարկված չեն։"],
    caveat:"Սրանք միայն փոփոխություններն են, ոչ ամբողջական հաշվեկշիռը։ Իրական վճարումները պահանջում են իրացվելիություն և լրացուցիչ հաշվառում։ Ավանդ ստեղծելը անվճար հարստություն չի ստեղծում։",
    check:"Յուրաքանչյուր բանկի համար՝ ակտիվների փոփոխություն = պարտավորությունների փոփոխություն + կապիտալի փոփոխություն։",
  },
};
const fmt=(x:number)=>x===0?"—":(x>0?"+":"−")+new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(Math.abs(x));

export function AcademyMoneyLab({language}:{language:AcademyLanguage}) {
  const t=COPY[language];
  const [scenario,setScenario]=useState<MoneyScenario>("loan_creation");
  const [amount,setAmount]=useState(1000);
  const data=useMemo(()=>calculateBalanceScenario(scenario,amount),[scenario,amount]);
  const index=SCENARIOS.indexOf(scenario);
  return <section id="money-lab" className="mt-16 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.18em] text-[#a95270]"><Landmark className="size-4"/>{t.kicker}</div>
    <h2 className="mt-4 max-w-[900px] text-3xl font-bold tracking-[-.04em] sm:text-5xl">{t.heading}</h2>
    <AcademyLabIntro lab="money" language={language} details={t.intro}/>
    <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label="Banking scenario">
      {SCENARIOS.map(item=><button type="button" key={item} onClick={()=>setScenario(item)} aria-pressed={scenario===item}
        className={`min-h-[44px] max-w-full break-words rounded-xl border px-4 py-3 text-xs font-semibold transition ${scenario===item?"border-[#a95270]/70 bg-[#a95270]/[.12] text-[#a95270]":"border-white/10 bg-white/[.025] text-white/60 hover:border-white/25"}`}>{t[item]}</button>)}
    </div>
    <div className="mt-7 min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-white/80"><ArrowRightLeft className="size-4 text-[#a95270]"/>{t[scenario]}</div>
        <label className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-white/60 min-[480px]:w-auto">{t.amount}
          <input type="number" min={1} max={1000000} step={100} value={amount}
            onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))setAmount(Math.max(1,Math.min(1000000,Math.round(n))));}}
            className="min-h-[44px] w-28 max-w-full min-w-0 rounded-lg border border-white/15 bg-[#0c0e10] p-3 font-mono text-base font-semibold text-white outline-none focus:border-[#a95270]"/>
        </label>
      </div>
      <p className="mt-5 border-l-2 border-[#a95270] pl-4 text-sm leading-7 text-white/65">{t.notes[index]}</p>
      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        <Balance name={t.bankA} value={data.bankA} t={t}/>
        <Balance name={t.bankB} value={data.bankB} t={t}/>
      </div>
      <div className="mt-6 flex items-start gap-3 border-t border-white/10 pt-6 text-xs leading-6 text-white/50">
        <Landmark className="mt-0.5 size-4 shrink-0 text-[#a95270]"/>
        <div><div className="font-semibold text-white/75">{t.check}</div><AcademyLabMore language={language} text={t.caveat}/></div>
      </div>
    </div>
    <AcademyMoneyPractice key={`${scenario}:${data.amount}:${data.bankA.reserves}:${data.bankB.reserves}`}
      language={language} aReserves={data.bankA.reserves} bReserves={data.bankB.reserves} amount={data.amount}
      onExample={()=>setScenario("interbank_payment")} onReset={()=>setScenario("loan_creation")}/>
  </section>;
}

function Balance({name,value,t}:{name:string;value:AccountDeltas;t:typeof COPY["en"]}){
  const items=[{key:"loans",value:value.loans},{key:"reserves",value:value.reserves},{key:"deposits",value:value.deposits},{key:"equity",value:value.equity}] as const;
  return <div className="min-w-0 rounded-xl border border-white/10 bg-[#08090b] p-4 sm:p-5">
    <div className="text-[11px] font-black tracking-[.16em] text-[#a95270]">{name}</div>
    <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 min-[390px]:grid-cols-2">
      <div><div className="border-b border-white/10 pb-2 text-[10px] tracking-[.12em] text-white/40">{t.assets}</div>
        {items.filter(i=>i.key==="loans"||i.key==="reserves").map(i=><Line key={i.key} title={t[i.key]} value={i.value}/>)}
      </div>
      <div><div className="border-b border-white/10 pb-2 text-[10px] tracking-[.12em] text-white/40">{t.liabilities}</div>
        {items.filter(i=>i.key==="deposits"||i.key==="equity").map(i=><Line key={i.key} title={t[i.key]} value={i.value}/>)}
      </div>
    </div>
  </div>;
}
function Line({title,value}:{title:string;value:number}){
  return <div className="mt-4 flex min-w-0 flex-wrap items-center justify-between gap-1"><span className="text-[11px] text-white/50">{title}</span><span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-white">{value>0?<Plus className="size-3 text-[#a95270]"/>:value<0?<Minus className="size-3 text-white/50"/>:null}{fmt(value).replace(/^[+−]/,"")}</span></div>;
}
