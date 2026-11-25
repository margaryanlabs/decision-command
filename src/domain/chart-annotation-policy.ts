import type { ChartIntelligenceObject } from "./chart-intelligence.ts";

export type AnnotationDensity = "auto" | "minimal" | "detailed";
export function readAnnotationDensity(value:unknown):AnnotationDensity {
  return value==="minimal"||value==="detailed"?value:"auto";
}
export function evidenceAvailableAt(object:Pick<ChartIntelligenceObject,"confirmedAt">,visibleClose:number|null):boolean {
  return visibleClose!==null&&Number.isFinite(visibleClose)&&Number.isFinite(object.confirmedAt)&&object.confirmedAt<=visibleClose;
}
/** Only text labels are budgeted. Observed lines, zones and event markers remain intact. */
export function annotationLabelIds(
  objects:readonly ChartIntelligenceObject[],selectedId:string|null,
  width:number,height:number,density:AnnotationDensity,
):Set<string>{
  const selected=objects.find(o=>o.id===selectedId);
  const result=new Set<string>(selected?[selected.id]:[]);
  if(density==="minimal"||!Number.isFinite(width)||!Number.isFinite(height)||width<140||height<80)return result;
  const compact=width<600||height<260;
  const budget=density==="detailed"?Math.min(24,Math.max(3,Math.floor(height/24))):compact?3:6;
  const ranked=[...objects].sort((a,b)=>Number(a.state==="BROKEN")-Number(b.state==="BROKEN")||
    Number(a.state==="CANDIDATE")-Number(b.state==="CANDIDATE")||b.priority.score-a.priority.score||
    b.confirmedAt-a.confirmedAt||a.id.localeCompare(b.id));
  const families=new Set(selected?[selected.kind]:[]);
  for(const item of ranked){
    if(result.size>=budget)break;
    if(item.state==="BROKEN"||families.has(item.kind))continue;
    result.add(item.id);families.add(item.kind);
  }
  if(density==="detailed")for(const item of ranked){
    if(result.size>=budget)break;
    if(item.state!=="BROKEN")result.add(item.id);
  }
  return result;
}
