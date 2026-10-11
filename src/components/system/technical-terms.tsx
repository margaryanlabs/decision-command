import {useState} from "react";
import {BookOpen, ChevronDown, HelpCircle, Layers3} from "lucide-react";
import {useI18n} from "@/lib/i18n";
import "./technical-terms.css";
export const TERMS=[
  {code:"WAIT",ru:"Сейчас нет оснований для входа",en:"No entry is justified yet",technical:"Engine remains in WAIT; not a short or a sell signal."},
  {code:"VETO",ru:"Система блокирует сделку по риску",en:"A risk rule blocks this trade",technical:"Hard safety gate denies trade admission; not a market price forecast."},
  {code:"Market State",ru:"Наблюдаемое состояние рынка",en:"Observed market condition",technical:"Versioned state derived from available market evidence; not a trade recommendation."},
  {code:"Trade Admission",ru:"Проверка, можно ли совершать сделку",en:"Check whether a trade fits the rules",technical:"Capital/risk/execution constraints assessed before paper or live authority."},
  {code:"Portfolio-aware",ru:"С учётом риска всего портфеля",en:"Considering your entire portfolio",technical:"Portfolio concentration, correlation and drawdown bounds."},
  {code:"Decision Lineage",ru:"Как сформировалось решение",en:"How a decision was produced",technical:"Auditable chain of evidence, model version, timestamp, policy and outcome."},
  {code:"Out-of-sample",ru:"Проверка на данных, которые не использовались для выбора идеи",en:"Test data not used to choose a hypothesis",technical:"Held-out evaluation, not necessarily independent replication or live evidence."},
  {code:"Negative Controls",ru:"Проверка, не случайно ли совпадение",en:"Check whether the pattern could be accidental",technical:"Frozen displaced/cohort controls; descriptive differences are not p-values."},
  {code:"RLS",ru:"Разграничение доступа к данным",en:"Rules controlling who may read data",technical:"PostgreSQL row-level security; not a quality stamp on the data itself."},
  {code:"DB-clock",ru:"Время регистрации на сервере",en:"Server registration time",technical:"Database timestamp proving protocol ordering, not exchange-source authenticity."},
] as const;
export function TechnicalTerms({compact=false}:{compact?:boolean}){
 const {locale}=useI18n(),ru=locale==="ru";
 const [advanced,setAdvanced]=useState(false);
 const [open,setOpen]=useState(false);
 return <section className={"vtt"+(compact?" vtt--compact":"")} aria-label={ru?"Словарь VETO":"VETO glossary"}>
   <div className="vtt-head"><div><span><BookOpen size={16}/> VETO / PLAIN LANGUAGE</span>
     <h2>{ru?"Что означают сложные слова?":"What do the technical terms mean?"}</h2>
     <p>{ru?"Сначала объяснение человеческим языком. Подробная терминология — по желанию.":"Plain-language explanations first. Expert definitions are optional."}</p>
     </div><button type="button" className="vtt-expand" onClick={()=>setOpen(x=>!x)} aria-expanded={open}><HelpCircle size={16}/>{open?(ru?"Свернуть":"Hide"):(ru?"Показать словарь":"Show glossary")}<ChevronDown size={15}/></button></div>
   {open&&<div><div role="group" className="vtt-mode" aria-label={ru?"Режим объяснения":"Explanation mode"}>
     <button onClick={()=>setAdvanced(false)} aria-pressed={!advanced}>{ru?"Просто":"Plain language"}</button>
     <button onClick={()=>setAdvanced(true)} aria-pressed={advanced}><Layers3 size={14}/>{ru?"Для специалистов":"Expert terms"}</button>
   </div><div className="vtt-list">{TERMS.map(t=><div key={t.code}><strong>{t.code}</strong><span>{advanced?t.technical:ru?t.ru:t.en}</span></div>)}</div></div>}
 </section>;
}
