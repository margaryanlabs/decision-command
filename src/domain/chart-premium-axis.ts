/** Presentation-only, bounded axis ticks. Source market values are unchanged. */
export function premiumPriceTicks(low:number,high:number,plotHeight:number):number[]{
 if(![low,high,plotHeight].every(Number.isFinite)||high<=low||plotHeight<=0)return [];
 const target=Math.max(2,Math.min(8,Math.floor(plotHeight/52)));
 const raw=(high-low)/target;
 const power=10**Math.floor(Math.log10(raw));
 if(!Number.isFinite(power)||power<=0)return [];
 const ratio=raw/power;
 const step=([1,2,2.5,5,10].find(value=>value>=ratio)??10)*power;
 if(!Number.isFinite(step)||step<=0)return [];
 const first=Math.ceil(low/step);
 if(!Number.isSafeInteger(first))return [];
 const ticks:number[]=[];
 for(let i=0;i<=target+2;i++){
   const price=Number(((first+i)*step).toPrecision(15));
   if(price>high)break;
   if(price>=low&&Number.isFinite(price)&&price!==ticks.at(-1))ticks.push(price);
 }
 return ticks;
}
export function premiumTimeTickIndices(start:number,end:number,plotWidth:number):number[]{
 if(![start,end,plotWidth].every(Number.isFinite)||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||plotWidth<=0)return [];
 const count=Math.max(1,Math.min(8,Math.floor(plotWidth/95),end-start+1));
 if(count===1)return [end];
 return Array.from({length:count},(_,i)=>start+Math.round(i*(end-start)/(count-1)));
}
