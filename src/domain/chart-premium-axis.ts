/** Presentation-only, bounded axis ticks. Source market values are unchanged. */
export function premiumPriceTicks(low:number,high:number,plotHeight:number):number[]{
 if(![low,high,plotHeight].every(Number.isFinite)||high<=low||plotHeight<=0)return [];
 const spread=high-low;
 if(!Number.isFinite(spread)||spread<=0)return [];
 const target=Math.max(2,Math.min(8,Math.floor(plotHeight/52)));
 // A valid narrow viewport can have an unsafe absolute tick ordinal.
 // Use local interpolation only when the ordinary decimal grid cannot
 // represent at least two distinct ticks. Never round away source bounds.
 const fallback=()=>{
   const values:number[]=[];
   for(let i=0;i<=target;i++){
     const price=i===0?low:i===target?high:low+spread*(i/target);
     if(Number.isFinite(price)&&price>=low&&price<=high&&(values.length===0||price>values[values.length-1]!))values.push(price);
   }
   return values;
 };
 const raw=spread/target;
 const power=10**Math.floor(Math.log10(raw));
 if(!Number.isFinite(power)||power<=0)return fallback();
 const ratio=raw/power;
 const step=([1,2,2.5,5,10].find(value=>value>=ratio)??10)*power;
 if(!Number.isFinite(step)||step<=0)return fallback();
 const first=Math.ceil(low/step);
 if(!Number.isSafeInteger(first)||!Number.isSafeInteger(first+target+2))return fallback();
 const ticks:number[]=[];
 for(let i=0;i<=target+2;i++){
   const price=Number(((first+i)*step).toPrecision(15));
   if(price>high)break;
   if(price>=low&&Number.isFinite(price)&&(ticks.length===0||price>ticks[ticks.length-1]!))ticks.push(price);
 }
 return ticks.length>=2?ticks:fallback();
}
export function premiumTimeTickIndices(start:number,end:number,plotWidth:number):number[]{
 if(![start,end,plotWidth].every(Number.isFinite)||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||plotWidth<=0)return [];
 const count=Math.max(1,Math.min(8,Math.floor(plotWidth/95),end-start+1));
 if(count===1)return [end];
 return Array.from({length:count},(_,i)=>start+Math.round(i*(end-start)/(count-1)));
}

/** Preserve normal quote formatting unless it aliases distinct visible grid prices. */
export function premiumPriceTickLabels(ticks:readonly number[],format:(price:number)=>string):string[]{
 const ordinary=ticks.map(format);
 if(new Set(ordinary).size===ticks.length)return ordinary;
 // Use the shortest round-trip representation of each exact grid price.
 // Distinct but rounded labels are not sufficient when ordinary labels collide.
 return ticks.map(String);
}
/** Explicit UTC date at midnight crossings; include the year when the window crosses years. */
export function premiumTimeTickLabel(stamp:number,first:number,last:number,daily:boolean,ru:boolean):string{
 const date=new Date(stamp),start=new Date(first),end=new Date(last);
 if(![date,start,end].every(value=>Number.isFinite(value.getTime()))||last<first)return "—";
 const iso=date.toISOString();
 const differentYear=start.getUTCFullYear()!==end.getUTCFullYear();
 const differentDay=start.toISOString().slice(0,10)!==end.toISOString().slice(0,10);
 if(!daily&&last-first<3*86400000){
   const clock=iso.slice(11,16);
   if(!differentDay)return clock;
   return (differentYear?iso.slice(2,10):iso.slice(5,10))+" "+clock;
 }
 if(differentYear)return iso.slice(2,10);
 return date.toLocaleDateString(ru?"ru-RU":"en-US",{month:"short",day:"numeric",timeZone:"UTC"});
}

/** Resolve same-day label collisions in long intraday windows without
 * moving ticks. Seconds are used only if minute-level labels also collide. */
export function premiumTimeTickLabels(stamps:readonly number[],first:number,last:number,daily:boolean,ru:boolean):string[]{
 const labels=stamps.map(stamp=>premiumTimeTickLabel(stamp,first,last,daily,ru));
 const counts=new Map<string,number>();
 for(const label of labels)counts.set(label,(counts.get(label)??0)+1);
 const refined=labels.map((label,i)=>{
  if(label==="—"||counts.get(label)===1)return label;
  const iso=new Date(stamps[i]!).toISOString();
  return iso.slice(5,10)+" "+iso.slice(11,16);
 });
 const repeats=new Map<string,number>();
 for(const label of refined)repeats.set(label,(repeats.get(label)??0)+1);
 return refined.map((label,i)=>label==="—"||repeats.get(label)===1?label:new Date(stamps[i]!).toISOString().slice(0,19).replace("T"," "));
}
