import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, Clock3, GitCompareArrows, ShieldAlert, ShieldCheck } from "lucide-react";
import "./veto-charts-v156-landing-showcase.css";

/** Editorial demonstration only; never masquerades as live market evidence. */
export function VetoChartsV156LandingShowcase({ru}:{ru:boolean}){
  const [step,setStep]=useState(0);
  useEffect(()=>{
    if(typeof window==="undefined"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const timer=window.setInterval(()=>setStep(value=>(value+1)%3),5200);
    return ()=>window.clearInterval(timer);
  },[]);
  const steps=[
    {key:"OBSERVE",name:ru?"Наблюдение":"Observe",heading:ru?"Сначала подтверждаем факты":"Verify facts first",
      detail:ru?"VETO отделяет закрытые свечи и доступную историю от догадок о будущем.":"VETO separates verified closed candles from assumptions about the future.",
      verdict:ru?"ИСТОЧНИК ПРОВЕРЕН":"SOURCE REVIEWED",label:ru?"Наблюдения":"Observations"},
    {key:"CHALLENGE",name:ru?"Проверка":"Challenge",heading:ru?"Ищем причины не входить":"Challenge the thesis",
      detail:ru?"Проверяем противоречия, условия подтверждения и недоказанные ограничения риска.":"Check contradictory evidence, confirmation requirements and unverified risk limits.",
      verdict:ru?"УСЛОВИЯ НЕ ПОЛНЫЕ":"CHECKS INCOMPLETE",label:ru?"Контраргументы":"Counter-evidence"},
    {key:"DECIDE",name:ru?"Решение":"Decide",heading:ru?"Ожидание тоже решение":"Waiting is a decision",
      detail:ru?"VETO объясняет WAIT вместо выдуманного BUY/SELL. Это не разрешение на исполнение.":"VETO explains WAIT rather than inventing a BUY/SELL signal. No execution authority.",
      verdict:"WAIT · NO TRADE",label:ru?"Проверяемый вывод":"Auditable conclusion"},
  ] as const;
  const active=steps[step]!;
  return <section className="vc156-showcase" aria-labelledby="vc156-heading" data-v156-showcase>
    <div className="vc156-copy">
      <span className="vc156-eyebrow"><ShieldCheck size={16}/> VETO DECISION INTELLIGENCE / 01</span>
      <h2 id="vc156-heading">{ru?"Не просто график. Причина принять — или отклонить — идею.":"Beyond charts. A reason to accept — or reject — a thesis."}</h2>
      <p>{ru?"Показываем не только возможное движение. Показываем, что известно, что противоречит гипотезе и почему торговля может быть преждевременной."
        :"We reveal not only possible market conditions, but what is known, what challenges a thesis, and why a trade may be premature."}</p>
      <div className="vc156-steps" role="group" aria-label={ru?"Этапы анализа VETO":"VETO decision stages"}>
        {steps.map((item,index)=><button type="button" key={item.key} aria-pressed={index===step}
          onClick={()=>setStep(index)}><small>0{index+1}</small><span>{item.name}</span></button>)}
      </div>
      <Link to="/veto-charts" className="vc156-link">{ru?"Открыть Decision Card на графике":"See Decision Card on chart"}<ArrowUpRight size={17}/></Link>
    </div>
    <div className="vc156-stage" aria-label={ru?"Иллюстрация логики VETO":"VETO decision logic illustration"}>
      <div className="vc156-stage-head"><span><span className="vc156-dot"/>VETO / DECISION CARD</span>
        <small>{ru?"ДЕМО · НЕ РЫНОЧНЫЙ СИГНАЛ":"DEMO · NOT A MARKET SIGNAL"}</small></div>
      <div className="vc156-preview" key={step}>
        <div className="vc156-preview-top"><ShieldAlert size={19}/><span>{active.verdict}</span></div>
        <h3>{active.heading}</h3>
        <p>{active.detail}</p>
        <div className="vc156-preview-rows">
          <div><CheckCircle2 size={15}/><span>{ru?"Проверка источника":"Source verification"}</span><strong>{step===0?(ru?"ФОКУС":"FOCUS"):(ru?"ПРОВЕРЕНО":"CHECKED")}</strong></div>
          <div><GitCompareArrows size={15}/><span>{ru?"Альтернативная гипотеза":"Alternative thesis"}</span><strong>{step===0?"—":(ru?"ПРОВЕРКА":"REVIEW")}</strong></div>
          <div><Clock3 size={15}/><span>{ru?"Допуск по риску":"Risk admission"}</span><strong>{ru?"НЕТ ДОПУСКА":"NOT CLEARED"}</strong></div>
        </div>
      </div>
      <div className="vc156-stage-foot"><span>{active.label}</span>
        <div aria-hidden="true">{steps.map((item,i)=><i key={item.key} data-active={i===step}/>)}</div>
      </div>
    </div>
  </section>;
}
