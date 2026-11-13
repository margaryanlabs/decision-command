import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, ChevronRight, Clock3, ShieldAlert, ShieldCheck } from "lucide-react";
import "./veto-charts-v156-landing-showcase.css";

/** Visual story only: synthetic shape; never a live quote or a backtest. */
export function VetoChartsV156LandingShowcase({ru}:{ru:boolean}){
  const [step,setStep]=useState(0);
  useEffect(()=>{
    if(typeof window==="undefined"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const timer=window.setInterval(()=>setStep(value=>(value+1)%3),5400);
    return ()=>window.clearInterval(timer);
  },[]);
  const steps=[
    {key:"OBSERVE",name:ru?"Данные":"Observe",heading:ru?"Сначала проверяем данные":"Verify the source first",
      detail:ru?"Свечи закрыты, источник известен. Будущее не подставляется в расчёт.":"Closed candles and source context. No future bars in the calculation.",
      tag:ru?"ИСТОЧНИК":"SOURCE"},
    {key:"CHALLENGE",name:ru?"Проверка":"Challenge",heading:ru?"Ищем слабое место идеи":"Challenge the trade thesis",
      detail:ru?"Контраргументы и риск нельзя прятать за красивым сигналом.":"Counter-evidence and risk must not hide behind an attractive signal.",
      tag:ru?"ПРОВЕРКА":"CHALLENGE"},
    {key:"DECIDE",name:ru?"Решение":"Decide",heading:ru?"Условия не доказаны — WAIT":"Not confirmed — WAIT",
      detail:ru?"Если данных или подтверждений недостаточно, VETO не выдумывает BUY/SELL.":"If evidence is insufficient, VETO does not invent a BUY/SELL call.",
      tag:ru?"РЕШЕНИЕ":"DECISION"},
  ] as const;
  const active=steps[step]!;
  return <section className="vc156-showcase" data-v156-showcase aria-labelledby="vc156-heading">
    <div className="vc156-copy">
      <span className="vc156-eyebrow"><span className="vc156-kicker-line"/>VETO / DECISION INTELLIGENCE</span>
      <h2 id="vc156-heading">{ru?"Показываем не только сигнал.":"Not just a signal."}<em>{ru?" Объясняем, почему ждать.":" A reason to wait."}</em></h2>
      <p>{ru?"Данные → проверка гипотезы → обоснованный вывод. Одна понятная цепочка прямо в терминале. Без обещаний прибыли."
        :"Data → challenge → an explainable conclusion. One visible research chain in the terminal. No profit promises."}</p>
      <div className="vc156-steps" role="group" aria-label={ru?"Этапы аналитики VETO":"VETO analysis stages"}>
        {steps.map((item,i)=><button type="button" key={item.key} aria-pressed={step===i}
          onClick={()=>setStep(i)}><span className="vc156-step-no">0{i+1}</span>{item.name}</button>)}
      </div>
      <Link className="vc156-link" to="/veto-charts">
        {ru?"Посмотреть на графике":"Open in Charts"}<ArrowUpRight size={16}/>
      </Link>
    </div>
    <div className="vc156-stage" aria-label={ru?"Интерактивная демонстрация VETO":"VETO interactive illustration"}>
      <header className="vc156-stage-head">
        <strong><span className="vc156-mark"/>VETO <span> / DECISION REVIEW</span></strong>
        <small>{ru?"ДЕМО · НЕ РЫНОЧНЫЙ СИГНАЛ":"DEMO · NOT A MARKET SIGNAL"}</small>
      </header>
      <div className="vc156-monitor">
        <div className="vc156-graph" aria-hidden="true">
          <svg viewBox="0 0 360 118" preserveAspectRatio="none" focusable="false">
            <path className="vc156-chart-grid" d="M0 27H360 M0 60H360 M0 94H360 M65 0V118 M155 0V118 M245 0V118 M330 0V118"/>
            <path className="vc156-chart-line" d="M2 88 L29 83 L53 87 L79 59 L105 62 L135 72 L159 47 L188 60 L219 39 L246 49 L271 43 L291 64 L312 58 L340 36 L358 44"/>
            <path className="vc156-chart-confirm" d="M219 39 L246 49 L271 43 L291 64 L312 58 L340 36 L358 44"/>
            <circle className="vc156-chart-node" cx="358" cy="44" r="4"/>
          </svg>
          <span>{ru?"СХЕМА · НЕ КОТИРОВКИ":"SCHEMATIC · NOT PRICE DATA"}</span>
        </div>
        <div className="vc156-verdict-box" key={active.key}>
          <div className="vc156-verdict-top">
            <span>{active.tag}</span>
            <strong><ShieldAlert size={13}/> WAIT</strong>
          </div>
          <h3>{active.heading}</h3>
          <p>{active.detail}</p>
        </div>
      </div>
      <div className="vc156-rail">
        <span><Check size={13}/>{ru?"Источник":"Source"}</span>
        <span><Clock3 size={13}/>{ru?"Подтверждение":"Confirmation"}</span>
        <span><ShieldCheck size={13}/>{ru?"Риск":"Risk"}</span>
        <ChevronRight className="vc156-rail-end" size={16}/>
      </div>
      <footer className="vc156-stage-foot">
        <span>{ru?"Решение без выдуманной уверенности":"No fabricated confidence"}</span>
        <div aria-hidden="true">{steps.map((item,i)=><i key={item.key} data-active={i===step}/>)}</div>
      </footer>
    </div>
  </section>;
}
