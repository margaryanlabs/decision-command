import { ChartNoAxesCombined, GitBranch, LayoutDashboard, ListChecks, MessageCircle } from "lucide-react";
import "./veto-charts-v9.css";

export type VetoDockTarget = "chart" | "observations" | "structure" | "scenarios" | "ask";

export function VetoChartsMobileDock({
  ru, active, onNavigate,
}:{
  ru: boolean;
  active: VetoDockTarget | null;
  onNavigate: (next: VetoDockTarget) => void;
}){
  const items=[
    {id:"chart",Icon:ChartNoAxesCombined,ru:"График",en:"Chart"},
    {id:"observations",Icon:LayoutDashboard,ru:"Обзор",en:"Overview"},
    {id:"structure",Icon:GitBranch,ru:"Структура",en:"Structure"},
    {id:"scenarios",Icon:ListChecks,ru:"Сценарии",en:"Scenarios"},
    {id:"ask",Icon:MessageCircle,ru:"VETO",en:"VETO"},
  ] as const;
  return <nav className="v9-mobile-dock" aria-label={ru?"Навигация VETO Charts":"VETO Charts navigation"}>
    {items.map(({id,Icon,ru:labelRu,en:labelEn})=><button key={id} type="button"
      aria-current={active===id?"page":undefined}
      aria-label={ru?labelRu:labelEn}
      onClick={()=>onNavigate(id)}>
      <Icon size={19} strokeWidth={1.75} aria-hidden/>
      <span>{ru?labelRu:labelEn}</span>
    </button>)}
  </nav>;
}
