/** Presentation-only range of the original indicator series in the visible window. */
export function studyPaneRange(series:readonly (readonly (number|null)[])[],start:number,end:number,oscillator:boolean):{low:number;top:number}{
 if(oscillator)return {low:0,top:100};
 let low=0,top=0;
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start)return {low,top};
 for(const values of series){
  const last=Math.min(end,values.length-1);
  for(let i=start;i<=last;i++){
   const value=values[i];
   if(typeof value!=="number"||!Number.isFinite(value))continue;
   low=Math.min(low,value);top=Math.max(top,value);
  }
 }
 return {low,top};
}
