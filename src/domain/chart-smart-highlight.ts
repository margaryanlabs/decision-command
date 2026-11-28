/** Visual priority only. Never changes evidence, market state or trade decisions. */
export type HighlightMode="off"|"subtle"|"smart"|"pro";
export type HighlightTier="STANDARD"|"IMPORTANT"|"CRITICAL";
export type HighlightCandidate={id:string;kind:string;state:string;score:number;confirmedAt:number;selected?:boolean;scenarioFocus?:boolean};
export function chartHighlightTiers(candidates:readonly HighlightCandidate[],mode:HighlightMode,width:number):Map<string,HighlightTier>{
 const tiers=new Map<string,HighlightTier>();
 for(const item of candidates)tiers.set(item.id,"STANDARD");
 if(mode==="off"||!Number.isFinite(width)||width<=0)return tiers;
 const ranked=[...candidates].filter(item=>item.id&&Number.isFinite(item.score)&&Number.isFinite(item.confirmedAt)).sort((a,b)=>
 Number(!!b.selected)-Number(!!a.selected)||Number(!!b.scenarioFocus)-Number(!!a.scenarioFocus)||b.score-a.score||b.confirmedAt-a.confirmedAt||a.id.localeCompare(b.id));
 const criticalLimit=mode==="pro"&&width>=380?2:1;
 const importantLimit=mode==="subtle"?1:width<230?2:mode==="pro"&&width>=380?4:3;
 let critical=0,important=0;
 const seen=new Set<string>();
 for(const item of ranked){
  if(seen.has(item.id))continue;seen.add(item.id);
  const eligible=item.state==="ACTIVE"||item.state==="CONFIRMED";
  if(critical<criticalLimit&&(item.selected||(mode!=="subtle"&&eligible&&(item.scenarioFocus||item.kind==="structure_event"&&item.state==="CONFIRMED")))){
   tiers.set(item.id,"CRITICAL");critical++;continue;
  }
  if(important<importantLimit&&(item.selected||(item.state==="ACTIVE"||item.state==="CONFIRMED")&&["support_zone","resistance_zone","trendline","structure_event","scenario"].includes(item.kind))){
   tiers.set(item.id,"IMPORTANT");important++;
  }
 }
 return tiers;
}
export function chartHighlightStyle(tier:HighlightTier,mode:HighlightMode):{opacity:number;strokeBoost:number}{
 if(mode==="off"||tier==="STANDARD")return {opacity:1,strokeBoost:0};
 if(tier==="CRITICAL")return {opacity:mode==="subtle"?.65:1,strokeBoost:mode==="subtle"?.15:mode==="pro"?.65:.4};
 return {opacity:mode==="subtle"?.5:mode==="pro"?.85:.75,strokeBoost:mode==="subtle"?.1:mode==="pro"?.35:.2};
}

/** Preferences are display-only; malformed or older values fail closed. */
export const HIGHLIGHT_STORAGE_KEY="veto-chart-highlight-mode-v1";
export function parseHighlightMode(value:unknown):HighlightMode{
 return value==="subtle"||value==="smart"||value==="pro"?value:"off";
}
