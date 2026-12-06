// Presentation only: never interpolate or invent missing candles.
export function chartWindowOptions(length){
 if(!Number.isInteger(length)||length<24||length>64)return [];
 return length===24?[24]:[24,length];
}
export function verifiedChartGeometry(width,count){
 if(!Number.isInteger(count)||count<24||count>64)return null;
 const w=Number.isFinite(width)&&width>0?Math.max(240,Math.min(840,Math.floor(width))):640;
 const h=280,left=12,right=w<400?76:84,top=12,priceH=184,volumeH=38,plotW=w-left-right;
 const tickIndices=w<440?[0,count-1]:[0,Math.floor((count-1)/2),count-1];
 return {w,h,left,right,top,priceH,volumeH,plotW,tickIndices};
}
export function verifiedPriceBounds(low,high){
 if(!Number.isFinite(low)||!Number.isFinite(high)||low<=0||high<low)return null;
 const pad=Math.max((high-low)*.06,high*.00001);
 return {min:Math.max(0,low-pad),max:high+pad};
}
