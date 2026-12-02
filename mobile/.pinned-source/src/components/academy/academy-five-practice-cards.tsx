import { useState, type ReactNode } from "react";
import { ArrowRight, Check, HelpCircle, RotateCcw, ShieldCheck, X } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";
import { bankBReserveIncrease, whichIsHigher, lowerTailBelowInitial, bitcoinInputsCoverPayment } from "@/lib/academy-five-practice-checks";
import "./academy-practice-cards.css";

type Option={value:string;label:string};
type ExerciseProps={
  language:AcademyLanguage;
  question:string;
  options:Option[];
  answer:string|null;
  reason:ReactNode;
  warning:string;
  example?:{label:string;onClick:()=>void};
  reset?:{label:string;onClick:()=>void};
};
const COMMON={
  ru:{label:"ПРОВЕРЬ СЕБЯ",sub:"Короткое задание по расчётам выше",correct:"Верно",wrong:"Посмотри на числа ещё раз",because:"ПОЧЕМУ"},
  en:{label:"CHECK YOUR REASONING",sub:"One short question about the numbers above",correct:"Correct",wrong:"Look at the numbers again",because:"WHY"},
  hy:{label:"ՍՏՈՒԳԻՐ ՔԵԶ",sub:"Մեկ կարճ հարց՝ վերևի հաշվարկների մասին",correct:"Ճիշտ է",wrong:"Նորից համեմատիր թվերը",because:"ԻՆՉՈՒ"}
} satisfies Record<AcademyLanguage,Record<string,string>>;

function ShortCheck({language,question,options,answer,reason,warning,example,reset}:ExerciseProps){
  const t=COMMON[language];
  const [choice,setChoice]=useState<string|null>(null);
  if(answer===null)return null;
  return <section className="academy-practice" aria-label={t.label}>
    <div className="academy-practice__head">
      <span className="academy-practice__eyebrow"><HelpCircle size={16}/>{t.label}</span>
      <span className="academy-practice__sub">{t.sub}</span>
    </div>
    <h3>{question}</h3>
    <div role="group" aria-label={question} className="academy-practice__choices">
      {options.map(option=><button key={option.value} type="button" aria-pressed={choice===option.value}
        data-selected={choice===option.value?"true":"false"} className="academy-practice__option"
        onClick={()=>setChoice(option.value)}>
        <span aria-hidden="true" className="academy-practice__radio">{choice===option.value?<Check size={13}/>:null}</span>
        <span>{option.label}</span>
      </button>)}
    </div>
    {choice!==null&&<div aria-live="polite" className="academy-practice__feedback" data-correct={choice===answer?"true":"false"}>
      <div className="academy-practice__feedback-heading">
        {choice===answer?<Check size={16}/>:<X size={16}/>}<strong>{choice===answer?t.correct:t.wrong}</strong>
      </div>
      <span className="academy-practice__explain">{t.because}</span>
      <p>{reason}</p>
      <div className="academy-practice__caution"><ShieldCheck size={14}/>{warning}</div>
    </div>}
    {(example||reset)&&<div className="academy-practice__actions">
      {example&&<button type="button" className="academy-practice__action" onClick={example.onClick}>{example.label}<ArrowRight size={15}/></button>}
      {reset&&<button type="button" className="academy-practice__reset" onClick={reset.onClick}><RotateCcw size={14}/>{reset.label}</button>}
    </div>}
  </section>;
}
const fmt=(value:number,digits=2)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(value);
const pct=(value:number)=>`${value>0?"+":""}${fmt(value)}%`;

const WORDS={
  ru:{
    yes:"Да",no:"Нет",first:"Первое",second:"Второе",equal:"Одинаково",
    moneyQ:"Увеличились ли резервы банка Б в этой операции?",moneyR:"Изменение резервов банка А: {a}; банка Б: {b}. Величина операции — {amount}.",
    moneyWarning:"Показаны изменения баланса в одной упрощённой операции, а не полная банковская система.",
    moneyExample:"Показать перевод между банками",moneyReset:"Вернуть выдачу кредита",
    strategyQ:"Что оказалось выше на отложенном участке после расходов?",strategyFirst:"Выбранная стратегия",strategySecond:"Простое удержание",
    strategyR:"Стратегия: {first}; удержание: {second}. Это только синтетические цены и независимый участок внутри примера.",
    strategyWarning:"После просмотра результата повторная настройка уже нарушает независимость этой проверки.",
    strategyExample:"Сменить условный рыночный режим",strategyReset:"Вернуть исходный режим",
    monteQ:"10-й процентиль итогового капитала ниже начальных 100 единиц?",monteR:"Нижний 10-й процентиль из {paths} синтетических путей: {p10} единиц; начальный уровень: 100.",
    monteWarning:"Это не оценка реальной вероятности разорения и не прогноз: исходы искусственные и независимые.",
    monteExample:"Увеличить риск до 25%",monteReset:"Вернуть риск 5%",
    cryptoQ:"Хватит ли входов Bitcoin на сумму получателю и комиссию?",cryptoR:"Входы: {inputs} sat. Получатель: {recipient} sat. Комиссия: {fee} sat.",
    cryptoWarning:"Это UTXO-арифметика, не проверка реальной транзакции, кошелька или правил сети.",
    cryptoExample:"Увеличить сумму получателю",cryptoReset:"Вернуть исходную сумму",
    behaviorQ:"Что выше: гарантированный итог или математическое ожидание лотереи?",behaviorFirst:"Гарантированный итог",behaviorSecond:"Ожидание лотереи",
    behaviorR:"Гарантированный капитал: {first}; ожидание лотереи: {second}. Ожидаемое значение не означает гарантии исхода.",
    behaviorWarning:"Это условный пример формулировок, не психологическая диагностика и не совет о риске.",
    behaviorExample:"Изменить формулировку",behaviorReset:"Вернуть формулировку выигрыша",
  },
  en:{
    yes:"Yes",no:"No",first:"First",second:"Second",equal:"Equal",
    moneyQ:"Did Bank B gain reserves in this transaction?",moneyR:"Change in Bank A reserves: {a}; Bank B reserves: {b}. Transaction amount: {amount}.",
    moneyWarning:"This shows one simplified balance-sheet change, not the whole banking system.",
    moneyExample:"Show an interbank payment",moneyReset:"Restore loan creation",
    strategyQ:"Which after-fee holdout return was higher?",strategyFirst:"Selected strategy",strategySecond:"Simply holding",
    strategyR:"Strategy: {first}; holding: {second}. These are invented prices and an illustrative later segment.",
    strategyWarning:"Retuning after viewing the holdout would compromise its independence.",
    strategyExample:"Switch assumed market regime",strategyReset:"Restore starting regime",
    monteQ:"Is the 10th-percentile final equity below the initial 100 units?",monteR:"Lower 10th percentile across {paths} synthetic paths: {p10}; starting value: 100.",
    monteWarning:"Not a real probability of ruin or a forecast: the outcomes are independent and invented.",
    monteExample:"Increase stake risk to 25%",monteReset:"Restore 5% risk",
    cryptoQ:"Do the Bitcoin inputs cover the recipient and fee?",cryptoR:"Inputs: {inputs} sat. Recipient: {recipient} sat. Fee: {fee} sat.",
    cryptoWarning:"Simplified UTXO arithmetic, not a real transaction, wallet or network-policy check.",
    cryptoExample:"Increase recipient amount",cryptoReset:"Restore recipient amount",
    behaviorQ:"Which is higher: sure final wealth or the lottery's expected wealth?",behaviorFirst:"Sure outcome",behaviorSecond:"Lottery expectation",
    behaviorR:"Sure final wealth: {first}; lottery expected wealth: {second}. Expected value does not guarantee an outcome.",
    behaviorWarning:"This is an invented framing example, not a psychological diagnosis or risk recommendation.",
    behaviorExample:"Change the wording",behaviorReset:"Restore gain framing",
  },
  hy:{
    yes:"Այո",no:"Ոչ",first:"Առաջինը",second:"Երկրորդը",equal:"Հավասար են",
    moneyQ:"Այս գործողության արդյունքում Բ բանկի պահուստներն աճե՞լ են։",moneyR:"Ա բանկի պահուստների փոփոխությունը՝ {a}, Բ բանկինը՝ {b}։ Գործարքի գումարը՝ {amount}։",
    moneyWarning:"Սա մեկ պարզեցված հաշվեկշռային փոփոխություն է, ոչ ամբողջ բանկային համակարգը։",
    moneyExample:"Ցուցադրել միջբանկային փոխանցումը",moneyReset:"Վերադարձնել վարկի տրամադրումը",
    strategyQ:"Ո՞ր արդյունքն էր ավելի բարձր հետագա ստուգման շրջանում՝ վճարներից հետո։",strategyFirst:"Ընտրված ռազմավարություն",strategySecond:"Պարզ պահում",
    strategyR:"Ռազմավարություն՝ {first}, պահում՝ {second}։ Գները սինթետիկ են։",
    strategyWarning:"Արդյունքը տեսնելուց հետո նոր կարգավորումը խախտում է ստուգման անկախությունը։",
    strategyExample:"Փոխել պայմանական շուկայի ռեժիմը",strategyReset:"Վերադարձնել սկզբնական ռեժիմը",
    monteQ:"Վերջնական կապիտալի 10-րդ տոկոսային կետը ցած՞ր է սկզբնական 100-ից։",monteR:"{paths} սինթետիկ ուղիների 10-րդ տոկոսային կետը՝ {p10}, սկզբում՝ 100։",
    monteWarning:"Սա իրական սնանկացման հավանականություն կամ կանխատեսում չէ։ Արդյունքները պայմանական են։",
    monteExample:"Բարձրացնել ռիսկը մինչև 25%",monteReset:"Վերադարձնել 5%-ը",
    cryptoQ:"Bitcoin մուտքերը բավարա՞ր են ստացողին և վճարին։",cryptoR:"Մուտքեր՝ {inputs} sat, ստացող՝ {recipient} sat, վճար՝ {fee} sat։",
    cryptoWarning:"Սա պարզեցված UTXO հաշվարկ է, ոչ իրական գործարքի կամ ցանցի ստուգում։",
    cryptoExample:"Մեծացնել ստացողի գումարը",cryptoReset:"Վերադարձնել գումարը",
    behaviorQ:"Ո՞րն է ավելի բարձր՝ երաշխավորված արդյունքը, թե վիճակախաղի սպասվող գումարը։",behaviorFirst:"Երաշխավորված գումար",behaviorSecond:"Վիճակախաղի սպասում",
    behaviorR:"Երաշխավորված արդյունք՝ {first}, վիճակախաղի սպասում՝ {second}։ Սպասումը երաշխիք չէ։",
    behaviorWarning:"Սա պայմանական օրինակ է, ոչ հոգեբանական գնահատում կամ ներդրումային խորհուրդ։",
    behaviorExample:"Փոխել ձևակերպումը",behaviorReset:"Վերադարձնել շահույթի ձևակերպումը",
  }
} satisfies Record<AcademyLanguage,Record<string,string>>;
const insert=(template:string,values:Record<string,string>)=>template.replace(/\{(\w+)\}/g,(_,name:string)=>values[name]??"");

export function AcademyMoneyPractice({language,aReserves,bReserves,amount,onExample,onReset}:{
  language:AcademyLanguage;aReserves:number;bReserves:number;amount:number;
  onExample:()=>void;onReset:()=>void;
}){
  const t=WORDS[language];
  return <ShortCheck language={language} question={t.moneyQ} answer={bankBReserveIncrease(bReserves)}
    options={[{value:"yes",label:t.yes},{value:"no",label:t.no}]}
    reason={insert(t.moneyR,{a:fmt(aReserves),b:fmt(bReserves),amount:fmt(amount)})}
    warning={t.moneyWarning} example={{label:t.moneyExample,onClick:onExample}} reset={{label:t.moneyReset,onClick:onReset}}/>;
}

export function AcademyStrategyPractice({language,modelReturn,holdReturn,onExample,onReset}:{
  language:AcademyLanguage;modelReturn:number;holdReturn:number;onExample:()=>void;onReset:()=>void;
}){
  const t=WORDS[language];
  return <ShortCheck language={language} question={t.strategyQ} answer={whichIsHigher(modelReturn,holdReturn)}
    options={[{value:"first",label:t.strategyFirst},{value:"second",label:t.strategySecond},{value:"equal",label:t.equal}]}
    reason={insert(t.strategyR,{first:pct(modelReturn),second:pct(holdReturn)})}
    warning={t.strategyWarning} example={{label:t.strategyExample,onClick:onExample}} reset={{label:t.strategyReset,onClick:onReset}}/>;
}

export function AcademyMontePractice({language,p10,n,onExample,onReset}:{
  language:AcademyLanguage;p10:number;n:number;onExample:()=>void;onReset:()=>void;
}){
  const t=WORDS[language];
  return <ShortCheck language={language} question={t.monteQ} answer={lowerTailBelowInitial(p10)}
    options={[{value:"yes",label:t.yes},{value:"no",label:t.no}]}
    reason={insert(t.monteR,{paths:fmt(n,0),p10:fmt(p10)})}
    warning={t.monteWarning} example={{label:t.monteExample,onClick:onExample}} reset={{label:t.monteReset,onClick:onReset}}/>;
}

export function AcademyBitcoinPractice({language,inputs,recipient,fee,onExample,onReset}:{
  language:AcademyLanguage;inputs:number;recipient:number;fee:number;onExample:()=>void;onReset:()=>void;
}){
  const t=WORDS[language];
  return <ShortCheck language={language} question={t.cryptoQ} answer={bitcoinInputsCoverPayment(inputs,recipient,fee)}
    options={[{value:"yes",label:t.yes},{value:"no",label:t.no}]}
    reason={insert(t.cryptoR,{inputs:fmt(inputs,0),recipient:fmt(recipient,0),fee:fmt(fee,0)})}
    warning={t.cryptoWarning} example={{label:t.cryptoExample,onClick:onExample}} reset={{label:t.cryptoReset,onClick:onReset}}/>;
}

export function AcademyBehaviorPractice({language,sure,lotteryExpected,onExample,onReset}:{
  language:AcademyLanguage;sure:number;lotteryExpected:number;onExample:()=>void;onReset:()=>void;
}){
  const t=WORDS[language];
  return <ShortCheck language={language} question={t.behaviorQ} answer={whichIsHigher(sure,lotteryExpected)}
    options={[{value:"first",label:t.behaviorFirst},{value:"second",label:t.behaviorSecond},{value:"equal",label:t.equal}]}
    reason={insert(t.behaviorR,{first:fmt(sure),second:fmt(lotteryExpected)})}
    warning={t.behaviorWarning} example={{label:t.behaviorExample,onClick:onExample}} reset={{label:t.behaviorReset,onClick:onReset}}/>;
}
