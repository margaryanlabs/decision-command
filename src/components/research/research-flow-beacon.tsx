import { ArrowRight, Binary, BookOpenCheck, FlaskConical, GitBranch, Microscope, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import "./research-flow-beacon.css";

const PHASES = [
  {id:"01",en:"OBSERVE",ru:"НАБЛЮДАЙ",icon:Binary,descEn:"Market state",descRu:"Состояние рынка"},
  {id:"02",en:"QUESTION",ru:"ВОПРОС",icon:Microscope,descEn:"Falsifiable idea",descRu:"Проверяемая идея"},
  {id:"03",en:"TEST",ru:"ЭКСПЕРИМЕНТ",icon:FlaskConical,descEn:"Observed transitions",descRu:"Переходы состояний"},
  {id:"04",en:"VERIFY",ru:"ПРОВЕРКА",icon:ShieldCheck,descEn:"Limits & review",descRu:"Ограничения и ревью"},
  {id:"05",en:"DECIDE",ru:"РЕШЕНИЕ",icon:BookOpenCheck,descEn:"Manual governance",descRu:"Ручная проверка"},
] as const;

export function ResearchFlowBeacon({compact=false}:{compact?:boolean}){
  const {locale}=useI18n();const ru=locale==="ru";
  return <section className={"veto-research-beacon"+(compact?" is-compact":"")} aria-label={ru?"Визуальный путь исследования VETO":"VETO research workflow"}>
    <div className="veto-research-beacon__lead">
      <div className="veto-research-beacon__eyebrow"><GitBranch size={15}/> VETO / RESEARCH MISSION CONTROL</div>
      <h2>{ru?"Не просто сигналы.":"Beyond signals."}<br/><span>{ru?"Проверяемые открытия.":"Testable questions."}</span></h2>
      <p>{ru?"Исследовательский контур объединяет журнал рынка, проверяемые гипотезы и экспериментальную лабораторию. Никакая гипотеза не получает торговых прав автоматически."
        :"Connect market evidence, falsifiable hypotheses and an experimental workbench. Research never receives live trading authority automatically."}</p>
      <div className="flex flex-wrap items-center gap-3"><Link to="/research-ops" className="veto-research-beacon__button">{ru?"Открыть Research Lab":"Open Research Lab"}<ArrowRight size={18}/></Link><Link to="/research-prospective" className="veto-research-beacon__button !border !border-[#ff8f7c]/35 !bg-transparent !text-[#ffab94]">{ru?"MR-05 · Будущие данные":"MR-05 · Future Evidence"}<ArrowRight size={18}/></Link><Link to="/research-discovery" className="veto-research-beacon__button !border !border-[#ff8f7c]/35 !bg-transparent !text-[#ffab94]">{ru?"Discovery Engine · MR-04":"Discovery Engine · MR-04"}<ArrowRight size={18}/></Link><Link to="/alpha-factory" className="veto-research-beacon__button !border !border-[#ff8f7c]/35 !bg-transparent !text-[#ffab94]">{ru?"Alpha Factory · 3 эксперимента":"Alpha Factory · 3 experiments"}<ArrowRight size={18}/></Link></div>
    </div>
    <div className="veto-research-beacon__visual" aria-label={ru?"Концептуальный цикл научной проверки, не реальные результаты":"Conceptual research workflow; not actual results"}>
      <header><span>FINANCIAL FRONTIER / ALPHA RESEARCH</span><span>WORKFLOW · CONCEPT</span></header>
      <div className="veto-research-beacon__chain">
        {PHASES.map((s,index)=>{
          const Icon=s.icon;
          return <div key={s.id} className="veto-research-beacon__node">
            <div className="veto-research-beacon__identity"><span>{s.id}</span><Icon size={19}/></div>
            <strong>{ru?s.ru:s.en}</strong>
            <small>{ru?s.descRu:s.descEn}</small>
            {index<PHASES.length-1&&<i aria-hidden="true"/>}
          </div>;
        })}
      </div>
      <div className="veto-research-beacon__meta"><span><span className="veto-research-beacon__pulse"/> WORKER JOURNAL → RESEARCH BENCH</span><span>{ru?"БЕЗ АВТОТОРГОВЛИ":"NO AUTO TRADING"}</span></div>
    </div>
  </section>;
}
