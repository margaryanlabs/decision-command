/** Clip a range or pin to actual visible candle coordinates, not future slots. */
export function nativeObservedOverlay(first:number|null,last:number|null,halfBar:number,width:number):{left:number;width:number}|null{
 if(first===null||last===null||![first,last,halfBar,width].every(Number.isFinite)||halfBar<=0||width<=0||last<first)return null;
 const left=Math.max(0,first-halfBar),right=Math.min(width,last+halfBar);
 return right>left?{left,width:right-left}:null;
}
