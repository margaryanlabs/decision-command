import type {AutoChartResult} from "./auto-chart-analysis.ts";
type Direction=AutoChartResult["direction"];
type Hypothesis="ABOVE"|"BELOW";
export function challengeStructure(direction:Direction,hypothesis:Hypothesis){
 if(direction===null)return "UNAVAILABLE" as const;
 if(direction==="RANGE")return "RANGE" as const;
 return (direction==="UP")===(hypothesis==="ABOVE")?"CONSISTENT" as const:"OPPOSED" as const;
}
export function challengeConditionalHypothesis(input:{
 trusted:boolean;replaying:boolean;direction:Direction;hypothesis:Hypothesis;
 trigger:number|null;invalidation:number|null;close:number|null;
}){
 const base={tradeAuthorized:false as const};
 const {trusted,replaying,direction,hypothesis,trigger,invalidation,close}=input;
 if(!trusted||replaying||close===null||!Number.isFinite(close)||close<=0)
   return {...base,state:"WITHHELD" as const,structure:"UNAVAILABLE" as const,opposingBoundary:false};
 const valid=(v:number|null):v is number=>v!==null&&Number.isFinite(v)&&v>0;
 const above=hypothesis==="ABOVE";
 const pending=valid(trigger)&&(above?trigger>close:trigger<close);
 const opposingBoundary=valid(invalidation)&&(above?invalidation<close:invalidation>close);
 return {...base,state:pending&&opposingBoundary?"CONDITIONAL" as const:"INCOMPLETE" as const,
   structure:challengeStructure(direction,hypothesis),opposingBoundary};
}
export const challengeStructureLabel=(state:ReturnType<typeof challengeStructure>,ru:boolean)=>({
 CONSISTENT:ru?"Структура согласуется с гипотезой, но не подтверждает пробой.":"Structure is consistent with the hypothesis, not proof of a breakout.",
 OPPOSED:ru?"Текущая структура направлена против гипотезы.":"Current structure opposes the hypothesis.",
 RANGE:ru?"Диапазон не подтверждает направленного преимущества.":"Range does not establish a directional edge.",
 UNAVAILABLE:ru?"Направление структуры не подтверждено.":"Structural direction is unavailable.",
}[state]);
