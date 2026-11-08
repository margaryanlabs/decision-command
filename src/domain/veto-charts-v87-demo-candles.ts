/** Deterministic normalized concept candles for the VETO landing. NOT market data. */
export type Frame="1H"|"4H"|"1D";
export type DemoCandle={
  open:number;high:number;low:number;close:number;volume:number;
};
const PLOT={
  left:42,right:639,top:34,bottom:280,volumeBottom:323,
} as const;
export const EXAMPLE_PATHS:Record<Frame,readonly number[]>={
  "1H":[38,41,39,44,46,43,48,52,49,47,53,57,54,59,63,60,57,62,67,65,61,68,72,69,73,70,75,78,72,68,74,80,77,82,79,84,87,85,91,89],
  "4H":[29,33,31,36,39,34,37,43,41,38,42,46,51,47,54,57,53,49,52,60,64,61,67,65,62,69,72,68,74,79,77,70,73,80,84,79,86,89,86,92],
  "1D":[35,39,33,30,34,38,42,39,36,41,46,43,48,51,48,45,50,57,62,58,55,61,65,68,64,70,66,73,76,72,79,75,80,84,82,87,85,90,86,93],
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

