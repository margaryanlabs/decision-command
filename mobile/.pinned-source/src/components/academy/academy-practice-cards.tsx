import { useState, type ReactNode } from "react";
import { ArrowRight, Check, HelpCircle, RotateCcw, ShieldCheck, X } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";
import { riskCoverageAnswer, researchComparisonAnswer, bondPriceDirectionAnswer, snapshotFillAnswer, type RiskCoverageAnswer, type ResearchComparisonAnswer, type BondPriceDirectionAnswer, type SnapshotFillAnswer } from "@/lib/academy-practice-checks";
import "./academy-practice-cards.css";

const COPY = {
  ru: {
    eyebrow:"ПРОВЕРЬ СЕБЯ",sub:"Один вопрос по текущим цифрам. Без оценок и сертификатов.",
    explanation:"ПОЧЕМУ ТАК",right:"Верно",wrong:"Проверь расчёт",retry:"Попробовать ещё",
    riskQuestion:"Хватит ли депозита покрыть показанный условный убыток?",
    riskCovered:"Да, в этой модели",riskExceeds:"Нет, убыток больше",
    riskReason:"Модель показывает убыток {loss} при капитале {capital}. При равенстве депозит исчерпан полностью.",
    stress:"Смоделировать стресс",normal:"Вернуть исходные условия",
    researchQuestion:"Что выше в показанных исторических проверках после комиссий?",
    model:"Результат модели",hold:"Простое удержание",tie:"Одинаково",
    researchReason:"Модель: {model}; удержание: {benchmark}. Сравниваем процентную доходность: менее отрицательный результат тоже считается выше.",
    researchWarning:"Сравнение прошлых периодов не доказывает будущую прибыльность. Проверь источник данных и ограничения.",
    riskWarning:"Это упрощённая арифметика: не учитывает ликвидацию, проскальзывание и реальные условия исполнения.",
    bondQuestion:"Как изменилась цена облигации после изменения доходности?",
    bondUp:"Выросла",bondDown:"Снизилась",bondSame:"Не изменилась",
    bondReason:"При доходности {initialYield} цена по модели {initialPrice}; при {finalYield} — {finalPrice}.",
    bondWarning:"Это цены упрощённой модели, не биржевые котировки и не прогноз.",
    bondStress:"Развернуть изменение ставки",bondReset:"Вернуть исходный шок",
    executionQuestion:"Исполнится ли вся заявка из показанного стакана?",
    executionFull:"Да, целиком",executionPartial:"Нет, только часть",
    executionReason:"Заявка: {requested} ед.; исполнено: {filled}; осталось: {remaining}.",
    executionWarning:"Стакан вымышленный и заморожен. Реальное исполнение может отличаться.",
    executionStress:"Увеличить заявку до 12",executionReset:"Вернуть размер 6",
  },
  en: {
    eyebrow:"CHECK YOUR REASONING",sub:"One question about the numbers above. No grades or certificates.",
    explanation:"WHY THIS ANSWER",right:"Correct",wrong:"Check the calculation",retry:"Try again",
    riskQuestion:"Does the starting capital cover this modeled loss?",
    riskCovered:"Yes, in this model",riskExceeds:"No, loss exceeds it",
    riskReason:"The model shows {loss} of loss against {capital} of capital. If they are equal, no capital remains.",
    stress:"Try a stress scenario",normal:"Restore starting inputs",
    researchQuestion:"Which historical result is higher after fees?",
    model:"Model return",hold:"Simply holding",tie:"Equal",
    researchReason:"Model: {model}; holding: {benchmark}. We compare percentage returns; a less-negative return is also higher.",
    researchWarning:"A historical comparison cannot establish future profitability. Check the data source and limitations.",
    riskWarning:"This simplified arithmetic omits liquidation mechanics, slippage and actual execution.",
    bondQuestion:"How did the modeled bond price change after the yield shift?",
    bondUp:"It rose",bondDown:"It fell",bondSame:"Unchanged",
    bondReason:"At {initialYield} yield, the model price is {initialPrice}; at {finalYield}, it is {finalPrice}.",
    bondWarning:"These are simplified model prices, not market quotes or forecasts.",
    bondStress:"Reverse the yield shock",bondReset:"Restore starting shock",
    executionQuestion:"Will this entire order fill against the shown book?",
    executionFull:"Yes, completely",executionPartial:"No, only partially",
    executionReason:"Requested: {requested} units; filled: {filled}; unfilled: {remaining}.",
    executionWarning:"The displayed book is invented and frozen. Real execution may differ.",
    executionStress:"Increase order to 12",executionReset:"Restore quantity 6",
  },
  hy: {
    eyebrow:"ՍՏՈՒԳԻՐ ՔՈ ՊԱՏԱՍԽԱՆԸ",sub:"Մեկ հարց՝ ցուցադրված թվերի մասին։ Առանց գնահատականի կամ վկայականի։",
    explanation:"ԻՆՉՈՒ Է ԱՅՍՊԵՍ",right:"Ճիշտ է",wrong:"Ստուգիր հաշվարկը",retry:"Փորձել նորից",
    riskQuestion:"Կբավարարի՞ սկզբնական կապիտալը այս պայմանական կորուստը ծածկելու համար։",
    riskCovered:"Այո, այս մոդելում",riskExceeds:"Ոչ, կորուստը մեծ է",
    riskReason:"Մոդելը ցույց է տալիս {loss} կորուստ՝ {capital} կապիտալի դեպքում։ Հավասարության դեպքում կապիտալ չի մնում։",
    stress:"Փորձել սթրես սցենար",normal:"Վերադարձնել սկզբնական թվերը",
    researchQuestion:"Ո՞ր արդյունքն է ավելի բարձր այս պատմական ստուգումներում՝ վճարներից հետո։",
    model:"Մոդելի արդյունքը",hold:"Պարզապես պահելը",tie:"Հավասար են",
    researchReason:"Մոդել՝ {model}, պահում՝ {benchmark}։ Համեմատում ենք տոկոսային արդյունքները. պակաս բացասականը նույնպես ավելի բարձր է։",
    researchWarning:"Անցյալի արդյունքները չեն ապացուցում ապագա եկամտաբերությունը։ Ստուգիր տվյալների աղբյուրը և սահմանափակումները։",
    riskWarning:"Պարզեցված հաշվարկը չի ներառում լիկվիդացումը, սլիպեջը և իրական կատարումը։",
    bondQuestion:"Ինչպե՞ս փոխվեց պարտատոմսի մոդելային գինը եկամտաբերության փոփոխությունից հետո։",
    bondUp:"Բարձրացավ",bondDown:"Նվազեց",bondSame:"Չփոխվեց",
    bondReason:"{initialYield} եկամտաբերության դեպքում մոդելային գինը {initialPrice} է, իսկ {finalYield}-ի դեպքում՝ {finalPrice}։",
    bondWarning:"Սրանք պարզեցված մոդելի գներ են, ոչ իրական գնանշումներ կամ կանխատեսումներ։",
    bondStress:"Փոխել տոկոսի շոկի ուղղությունը",bondReset:"Վերականգնել սկզբնական շոկը",
    executionQuestion:"Ամբողջ պատվերը կկատարվի՞ ցուցադրված գրքով։",
    executionFull:"Այո, ամբողջությամբ",executionPartial:"Ոչ, միայն մասամբ",
    executionReason:"Պահանջվել է {requested}, կատարվել է {filled}, մնացել է {remaining} միավոր։",
    executionWarning:"Ցուցադրված գիրքը պայմանական է և սառեցված։ Իրական կատարումը կարող է տարբերվել։",
    executionStress:"Մեծացնել պատվերը մինչև 12",executionReset:"Վերադարձնել քանակը 6",
  }
} as const;
type Copy=typeof COPY[keyof typeof COPY];
const dollars=(n:number)=>`${n<0?"−":""}$${new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(Math.abs(n))}`;
const percentage=(n:number)=>`${n>0?"+":""}${new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n)}%`;
const interpolate=(template:string,entries:Record<string,string>)=>template.replace(/\{(\w+)\}/g,(_,name:string)=>entries[name]??"");

function ChoiceButtons<T extends string>({
  options,chosen,onChoose
}:{
  options:ReadonlyArray<{value:T;label:string}>;chosen:T|null;
  onChoose:(value:T)=>void;
}){
  return <div className="academy-practice__choices" role="group">
    {options.map(option=>{
      const selected=chosen===option.value;
      return <button key={option.value} type="button" aria-pressed={selected}
        className="academy-practice__option" data-selected={selected?"true":"false"}
        onClick={()=>onChoose(option.value)}>
        <span className="academy-practice__radio" aria-hidden="true">{selected?<Check size={13}/>:null}</span>
        <span>{option.label}</span>
      </button>;
    })}
  </div>;
}

function Feedback({t,correct,reason,warning}:{t:Copy;correct:boolean;reason:string;warning:string}){
  return <div className="academy-practice__feedback" aria-live="polite" data-correct={correct?"true":"false"}>
    <div className="academy-practice__feedback-heading">
      {correct?<Check size={16}/>:<X size={16}/>}
      <strong>{correct?t.right:t.wrong}</strong>
    </div>
    <span className="academy-practice__explain">{t.explanation}</span>
    <p>{reason}</p>
    <div className="academy-practice__caution"><ShieldCheck size={14}/>{warning}</div>
  </div>;
}
function PracticeFrame({language,question,children}:{language:AcademyLanguage;question:string;children:ReactNode}){
  const t=COPY[language];
  return <section className="academy-practice" aria-label={t.eyebrow}>
    <div className="academy-practice__head">
      <span className="academy-practice__eyebrow"><HelpCircle size={16}/>{t.eyebrow}</span>
      <span className="academy-practice__sub">{t.sub}</span>
    </div>
    <h3>{question}</h3>
    {children}
  </section>;
}

export function AcademyRiskPractice({
  language,capital,totalLoss,onStress,onReset
}:{
  language:AcademyLanguage;capital:number;totalLoss:number;
  onStress:()=>void;onReset:()=>void;
}){
  const t=COPY[language];
  const answer=riskCoverageAnswer(capital,totalLoss);
  const [chosen,setChosen]=useState<RiskCoverageAnswer|null>(null);
  if(answer===null)return null;
  const reason=interpolate(t.riskReason,{capital:dollars(capital),loss:dollars(totalLoss)});
  return <PracticeFrame language={language} question={t.riskQuestion}>
    <ChoiceButtons<RiskCoverageAnswer> chosen={chosen} onChoose={setChosen}
      options={[{value:"covered",label:t.riskCovered},{value:"exceeds",label:t.riskExceeds}]}/>
    {chosen!==null&&<Feedback t={t} correct={chosen===answer} reason={reason} warning={t.riskWarning}/>}
    <div className="academy-practice__actions">
      <button type="button" className="academy-practice__action" onClick={onStress}>{t.stress}<ArrowRight size={15}/></button>
      <button type="button" className="academy-practice__reset" onClick={onReset}><RotateCcw size={14}/>{t.normal}</button>
    </div>
  </PracticeFrame>;
}

export function AcademyResearchPractice({
  language,netReturnPct,benchmarkReturnPct,sourceKind
}:{
  language:AcademyLanguage;netReturnPct:number;benchmarkReturnPct:number;
  sourceKind:"synthetic"|"uploaded"|"venue";
}){
  const t=COPY[language];
  const answer=researchComparisonAnswer(netReturnPct,benchmarkReturnPct);
  const [chosen,setChosen]=useState<ResearchComparisonAnswer|null>(null);
  if(answer===null)return null;
  const reason=interpolate(t.researchReason,{
    model:percentage(netReturnPct),benchmark:percentage(benchmarkReturnPct)
  });
  const sourceLine=sourceKind==="synthetic"
    ?language==="ru"?" Сейчас используется синтетическое демо, не рынок.":language==="hy"?" Օգտագործվում են սինթետիկ, ոչ շուկայական տվյալներ։":" This is a synthetic demo, not market data."
    :sourceKind==="uploaded"
    ?language==="ru"?" Происхождение загруженного CSV не подтверждено.":language==="hy"?" Ներմուծված CSV-ի աղբյուրը հաստատված չէ։":" The uploaded CSV has not been authenticated."
    :language==="ru"?" Публичные исторические свечи не равны совершённым сделкам.":language==="hy"?" Հրապարակային պատմական մոմերը իրական գործարքներ չեն։":" Public historic candles are not executed trades.";
  return <PracticeFrame language={language} question={t.researchQuestion}>
    <ChoiceButtons<ResearchComparisonAnswer> chosen={chosen} onChoose={setChosen}
      options={[{value:"model",label:t.model},{value:"hold",label:t.hold},{value:"tie",label:t.tie}]}/>
    {chosen!==null&&<Feedback t={t} correct={chosen===answer} reason={reason}
      warning={t.researchWarning+sourceLine}/>}
  </PracticeFrame>;
}

/**
 * Each exercise is keyed by its computed model results in the parent lab;
 * changes to assumptions clear stale selections automatically.
 */
export function AcademyBondPractice({
  language,price,shockedPrice,yieldPct,shockedYieldPct,onReverse,onReset
}:{
  language:AcademyLanguage;price:number;shockedPrice:number;
  yieldPct:number;shockedYieldPct:number;onReverse:()=>void;onReset:()=>void;
}){
  const t=COPY[language];
  const answer=bondPriceDirectionAnswer(price,shockedPrice);
  const [chosen,setChosen]=useState<BondPriceDirectionAnswer|null>(null);
  if(answer===null)return null;
  const number=(n:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);
  const reason=interpolate(t.bondReason,{
    initialYield:percentage(yieldPct),finalYield:percentage(shockedYieldPct),
    initialPrice:number(price),finalPrice:number(shockedPrice),
  });
  return <PracticeFrame language={language} question={t.bondQuestion}>
    <ChoiceButtons<BondPriceDirectionAnswer> chosen={chosen} onChoose={setChosen}
      options={[{value:"up",label:t.bondUp},{value:"down",label:t.bondDown},{value:"same",label:t.bondSame}]}/>
    {chosen!==null&&<Feedback t={t} correct={chosen===answer} reason={reason} warning={t.bondWarning}/>}
    <div className="academy-practice__actions">
      <button type="button" className="academy-practice__action" onClick={onReverse}>{t.bondStress}<ArrowRight size={15}/></button>
      <button type="button" className="academy-practice__reset" onClick={onReset}><RotateCcw size={14}/>{t.bondReset}</button>
    </div>
  </PracticeFrame>;
}

export function AcademyExecutionPractice({
  language,requested,filled,remaining,onStress,onReset
}:{
  language:AcademyLanguage;requested:number;filled:number;remaining:number;
  onStress:()=>void;onReset:()=>void;
}){
  const t=COPY[language];
  const answer=snapshotFillAnswer(requested,filled,remaining);
  const [chosen,setChosen]=useState<SnapshotFillAnswer|null>(null);
  if(answer===null)return null;
  const number=(n:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);
  const reason=interpolate(t.executionReason,{
    requested:number(requested),filled:number(filled),remaining:number(remaining),
  });
  return <PracticeFrame language={language} question={t.executionQuestion}>
    <ChoiceButtons<SnapshotFillAnswer> chosen={chosen} onChoose={setChosen}
      options={[{value:"full",label:t.executionFull},{value:"partial",label:t.executionPartial}]}/>
    {chosen!==null&&<Feedback t={t} correct={chosen===answer} reason={reason} warning={t.executionWarning}/>}
    <div className="academy-practice__actions">
      <button type="button" className="academy-practice__action" onClick={onStress}>{t.executionStress}<ArrowRight size={15}/></button>
      <button type="button" className="academy-practice__reset" onClick={onReset}><RotateCcw size={14}/>{t.executionReset}</button>
    </div>
  </PracticeFrame>;
}
