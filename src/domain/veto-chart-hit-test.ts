/** SVG-viewBox coordinates -> completed candle index, never synthetic bars. */
export function chartCandleIndexAt(x:number,y:number,count:number):number|null{
 if(!Number.isFinite(x)||!Number.isFinite(y)||
    !Number.isSafeInteger(count)||count<1||count>250)return null;
 // The observed-candle plot covers x=42..869, y=22..337.
 if(x<42||x>869||y<22||y>337)return null;
 return Math.max(0,Math.min(count-1,Math.floor((x-45)/814*count)));
}
