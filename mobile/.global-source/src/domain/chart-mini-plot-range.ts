/** Presentation-only extents; preserve all visible candle and study prices. */
export function miniPlotRange(rows:readonly {low:number;high:number}[],values:readonly (number|null)[],start:number){
 let low=Infinity,high=-Infinity;
 for(const row of rows){low=Math.min(low,row.low,row.high);high=Math.max(high,row.low,row.high);}
 for(let i=start;i<values.length;i++){const value=values[i];if(value!==null&&value!==undefined){low=Math.min(low,value);high=Math.max(high,value);}}
 return {low,high,range:Math.max(high-low,high*0.00001)};
}
