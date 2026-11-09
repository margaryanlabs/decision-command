/** Deterministic normalized concept candles for the VETO landing. NOT market data. */
export type Frame="1H"|"4H"|"1D";
export type DemoCandle={
  open:number;high:number;low:number;close:number;volume:number;
};
const PLOT={
  left:42,right:639,top:34,bottom:280,volumeBottom:323,
} as const;
export const EXAMPLE_PATHS:Record<Frame,readonly number[]>={
  // V108: a more realistic deterministic example with pullbacks, consolidation,
  // failed retests and higher-timeframe structure. STILL NOT LIVE PRICES.
  "1H":[42,45,43,50,47,55,52,57,49,46,41,45,52,57,62,58,54,50,56,61,67,63,59,64,70,75,71,65,69,73,79,76,70,66,72,77,83,79,85,81],
  "4H":[33,37,42,39,45,50,47,43,38,44,51,56,61,57,52,49,54,59,65,71,67,62,57,61,68,74,79,73,69,64,70,78,85,80,75,71,77,84,89,85],
  "1D":[55,49,45,40,46,51,57,53,48,43,47,55,62,58,54,59,65,71,67,60,55,61,67,74,80,75,69,65,70,77,82,78,72,76,83,88,84,79,85,90],
};

export function buildV87DemoCandles(frame:Frame):DemoCandle[]{
  const closes=EXAMPLE_PATHS[frame];
  return closes.map((close,i)=>{
    const open=i===0?close-3:closes[i-1]!+(i%4===0?-1:i%5===0?1:0);
    return {
      open,close,
      high:Math.min(99,Math.max(open,close)+2+(i*7)%5),
      low:Math.max(1,Math.min(open,close)-2-(i*3)%4),
      volume:6+(i*17)%21+(i%9===0?8:0),
    };
  });
}

