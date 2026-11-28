/** Render-only hierarchy: never mutates registry, source prices or layer selection. */
export type EvidenceDensity="dense"|"normal"|"detail";
export type EvidenceVisualRole="primary"|"secondary"|"context"|"hidden";
export type EvidenceVisualCandidate={id:string;kind:string;state:string;price:number;score:number;inView:boolean;near?:boolean;overlap?:boolean};
export function chartVisualPriority(items:readonly EvidenceVisualCandidate[],selectedId:string|null,density:EvidenceDensity){
 const roles=new Map<string,EvidenceVisualRole>();
 const zones=new Map<number,string>();
 const rank=(x:EvidenceVisualCandidate)=>x.state==="ACTIVE"||x.state==="CONFIRMED"?1:0;
 const ranked=[...items].filter(x=>x.id&&Number.isFinite(x.score)&&Number.isFinite(x.price)).sort((a,b)=>
 Number(b.id===selectedId)-Number(a.id===selectedId)||rank(b)-rank(a)||Number(!!b.near&&!!b.overlap)-Number(!!a.near&&!!a.overlap)||Number(!!b.near)-Number(!!a.near)||b.score-a.score||a.id.localeCompare(b.id));
 for(const item of items)roles.set(item.id,item.inView?"context":"hidden");
 const available=ranked.filter(x=>x.inView||x.id===selectedId);
 for(const x of available)if(x.kind.endsWith("zone")&&!zones.has(x.price))zones.set(x.price,x.id);
 const distinct=available.filter(x=>!x.kind.endsWith("zone")||zones.get(x.price)===x.id);
 const budget=density==="dense"?3:density==="detail"?9:5;
 const secondaryBudget=density==="dense"?2:density==="detail"?6:4;
 const primary=new Set<string>(),families=new Set<string>();
 const append=(x:EvidenceVisualCandidate)=>{if(primary.size<budget){primary.add(x.id);families.add(x.kind);roles.set(x.id,"primary");}};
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
