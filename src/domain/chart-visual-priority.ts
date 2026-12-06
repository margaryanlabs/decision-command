/** Render-only hierarchy: never mutates registry, source prices or layer selection. */
export type EvidenceDensity="dense"|"normal"|"detail";
export type EvidenceVisualRole="primary"|"secondary"|"context"|"hidden";
export type EvidenceVisualCandidate={id:string;kind:string;state:string;price:number;score:number;inView:boolean;near?:boolean;overlap?:boolean};
export function chartVisualPriority(items:readonly EvidenceVisualCandidate[],selectedId:string|null,density:EvidenceDensity){
 const roles=new Map<string,EvidenceVisualRole>();
 const zones=new Map<number,string>();
 const rank=(x:EvidenceVisualCandidate)=>x.state==="ACTIVE"||x.state==="CONFIRMED"?1:0;
 const counts=new Map<string,number>();
 for(const x of items)counts.set(x.id,(counts.get(x.id)??0)+1);
 const ranked=items.filter(x=>x.id&&counts.get(x.id)===1&&Number.isFinite(x.score)&&Number.isFinite(x.price)&&x.price>0).sort((a,b)=>
 Number(b.id===selectedId)-Number(a.id===selectedId)||rank(b)-rank(a)||Number(!!b.near&&!!b.overlap)-Number(!!a.near&&!!a.overlap)||Number(!!b.near)-Number(!!a.near)||b.score-a.score||a.id.localeCompare(b.id));
 // Selection is retained by the inspector, not promoted into the visible
 // budget when its geometry is outside the plot or its identity is ambiguous.
 for(const item of items)roles.set(item.id,"hidden");
 const available=ranked.filter(x=>x.inView);
 for(const x of available)roles.set(x.id,"context");
 for(const x of available)if(x.kind.endsWith("zone")&&!zones.has(x.price))zones.set(x.price,x.id);
 // The numeric zone map remains the price-label winner. Only same-kind,
 // same-price duplicates are removed from the plot; opposite sides survive.
 const zoneKeys=new Map<string,string>();
 for(const x of available)if(x.kind.endsWith("zone")){
  const key=x.kind+":"+x.price;
  if(!zoneKeys.has(key))zoneKeys.set(key,x.id);
 }
 const distinct=available.filter(x=>{
  const duplicate=x.kind.endsWith("zone")&&zoneKeys.get(x.kind+":"+x.price)!==x.id;
  if(duplicate)roles.set(x.id,"hidden");
  return !duplicate;
 });
 const budget=density==="dense"?3:density==="detail"?9:5;
 const secondaryBudget=density==="dense"?2:density==="detail"?6:4;
 const primary=new Set<string>(),families=new Set<string>();
 const append=(x:EvidenceVisualCandidate)=>{if(!primary.has(x.id)&&primary.size<budget){primary.add(x.id);families.add(x.kind);roles.set(x.id,"primary");}};
 const selected=distinct.find(x=>x.id===selectedId);
 if(selected)append(selected);
 for(const x of distinct)if(rank(x)&&!families.has(x.kind))append(x);
 for(const x of distinct)if(rank(x))append(x);
 let secondary=0;
 for(const x of distinct)if(!primary.has(x.id)&&rank(x)&&secondary<secondaryBudget){roles.set(x.id,"secondary");secondary++;}
 return {primary,zones,roles};
}
export function chartVisualOpacity(role:EvidenceVisualRole):number{
 return role==="primary"?1:role==="secondary"?.55:role==="context"?.27:0;
}

/** Explain the existing display score, not a probability of a market outcome.
 * Historical pans cannot disclose score components from a later snapshot. */
export type VisualScoreFactors={recency:number;confirmations:number;structural:number;proximity:number;quality:number};
export function chartVisualScoreBreakdown(factors:VisualScoreFactors,currentSnapshot:boolean){
 if(!currentSnapshot)return null;
 const weights={recency:20,confirmations:15,structural:25,proximity:25,quality:15} as const;
 const keys=Object.keys(weights) as (keyof VisualScoreFactors)[];
 if(keys.some(key=>!Number.isFinite(factors[key])||factors[key]<0||factors[key]>1))return null;
 const components=keys.map(key=>({key,points:factors[key]*weights[key],maximum:weights[key]}));
 return {score:components.reduce((sum,item)=>sum+item.points,0),components};
}


/** Visibility of existing SVG geometry; never reclassifies evidence.
 * Coordinates are observed candle indices, not future projections. */
export type EvidenceViewport={start:number;end:number;low:number;high:number};
export type EvidenceGeometry=
 | {kind:"zone";price:number;band:readonly number[]}
 | {kind:"segment";from:number;to:number;startPrice:number;endPrice:number}
 | {kind:"swing";at:number;price:number}
 | {kind:"structure";at:number;boundary:number;close:number}
 | {kind:"fibonacci";from:number;levels:readonly number[]};
export function evidenceGeometryInView(geometry:EvidenceGeometry,view:EvidenceViewport):boolean{
 const {start,end,low,high}=view;
 if(![start,end,low,high].every(Number.isFinite)||start<0||end<start||high<=low)return false;
 const between=(price:number)=>Number.isFinite(price)&&price>=low&&price<=high;
 const intersects=(prices:readonly number[])=>prices.length>0&&prices.every(Number.isFinite)&&Math.max(...prices)>=low&&Math.min(...prices)<=high;
 const at=(index:number)=>Number.isSafeInteger(index)&&index>=start&&index<=end;
 switch(geometry.kind){
  case "zone":return intersects([geometry.price,...geometry.band]);
  case "swing":return at(geometry.at)&&between(geometry.price);
  case "structure":return at(geometry.at)&&intersects([geometry.boundary,geometry.close]);
  case "fibonacci":return Number.isSafeInteger(geometry.from)&&geometry.from>=0&&geometry.from<=end&&geometry.levels.some(between);
  case "segment":{
   const {from,to,startPrice,endPrice}=geometry;
   if(![from,to].every(Number.isSafeInteger)||from<0||to<=from||to<start||from>end||![startPrice,endPrice].every(Number.isFinite))return false;
   const priceAt=(index:number)=>startPrice+(endPrice-startPrice)*((index-from)/(to-from));
   return intersects([priceAt(Math.max(start,from)),priceAt(Math.min(end,to))]);
  }
 }
}

/** Only canonical analyzer states. Never infer a retest or a new break from
 * visual proximity. An invalidated line is not an actionable setup. */
export function evidenceLifecycleLabel(kind:string,state:string,ru:boolean):string|null{
 if(kind==="trendline"&&state==="BROKEN")return ru?"Линия нарушена":"Broken trendline";
 if(kind==="structure_event"&&state==="CONFIRMED")return ru?"Пробой подтверждён":"Confirmed break";
 if(kind==="structure_event"&&state==="CANDIDATE")return ru?"Смена структуры?":"Structure shift?";
 if(kind==="swing"&&state==="CONFIRMED")return ru?"Опорная точка подтверждена":"Confirmed pivot";
 return null;
}

/** A badge budget belongs to visible geometry, not the most recent object
 * elsewhere in the loaded history. Preserve legacy ordering by omitting roles. */
export function latestVisibleStructureId(items:readonly {id:string;kind:string;confirmedAt:number}[],roles?:ReadonlyMap<string,EvidenceVisualRole>):string|undefined{
 return items.filter(o=>o.kind==="structure_event"&&Number.isSafeInteger(o.confirmedAt)&&(!roles||(roles.has(o.id)&&roles.get(o.id)!=="hidden")))
  .sort((a,b)=>b.confirmedAt-a.confirmedAt||a.id.localeCompare(b.id))[0]?.id;
}
/** A partially visible band does not make its actual price visible. */
export function evidencePriceLabelInView(price:number,low:number,high:number):boolean{
 return [price,low,high].every(Number.isFinite)&&high>low&&price>=low&&price<=high;
}
