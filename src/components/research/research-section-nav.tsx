import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Beaker, BookOpen, CheckCheck, Database, FlaskConical, Microscope, ShieldCheck, PanelsTopLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/**
 * One public research navigation for desktop and touch widths.
 * Route-safe TanStack Links; no duplicate source of truth for research pages.
 */
const items=[
  {to:"/research-terminal",en:"Research Terminal",ru:"Единый терминал",icon:PanelsTopLeft},
  {to:"/research-ops",en:"Mission Control",ru:"Центр",icon:Activity},
  {to:"/research-discovery",en:"Discovery",ru:"Гипотезы",icon:Microscope},
  {to:"/research-prospective",en:"Prospective",ru:"Будущие данные",icon:CheckCheck},
  {to:"/alpha-factory",en:"Alpha Factory",ru:"Alpha Factory",icon:Beaker},
  {to:"/frontier",en:"Frontier",ru:"Публикации",icon:BookOpen},
  {to:"/forward-paper",en:"Paper Observatory",ru:"Paper Lab",icon:FlaskConical},
  {to:"/research-health",en:"Evidence Health",ru:"Качество данных",icon:Database},
  {to:"/research-review",en:"Scientific Review",ru:"Научный аудит",icon:ShieldCheck},
] as const;
export function ResearchSectionNav(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const pathname=useRouterState({select:state=>state.location.pathname});
  return <nav className="veto-lab-nav" aria-label={ru?"Навигация по исследованиям VETO":"VETO research navigation"}>
    <div className="veto-lab-nav__identity">
      <span className="veto-lab-nav__pulse" aria-hidden="true"/>
      <b>VETO / RESEARCH</b>
      <small>{ru?"9 исследовательских разделов":"9 research destinations"}</small>
    </div>
    <div className="veto-lab-nav__rail">
      {items.map(item=>{
        const active=pathname===item.to;
        const Icon=item.icon;
        return <Link key={item.to} to={item.to}
          aria-current={active?"page":undefined}
          className={"veto-lab-nav__link"+(active?" is-current":"")}>
          <Icon size={14} aria-hidden="true"/><span>{ru?item.ru:item.en}</span>
        </Link>;
      })}
    </div>
  </nav>;
}
