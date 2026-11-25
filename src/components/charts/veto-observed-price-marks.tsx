import {memo} from "react";
import type {V79PathBatch} from "@/domain/veto-charts-v79-svg-batch";
import type {ChartPlotType} from "@/domain/chart-display-geometry";
type Props={
 plotType:ChartPlotType;
 batch:V79PathBatch|null;
 closePaths?:{line:string;area:string}|null;
 ohlcPaths?:{bull:string;bear:string}|null;
 bull:string;bear:string;neutral:string;
};
export const VetoObservedPriceMarks=memo(function VetoObservedPriceMarks({plotType,batch,closePaths,ohlcPaths,bull,bear,neutral}:Props){
 if((plotType==="line"||plotType==="area")&&closePaths)return <g data-chart-plot-type={plotType} pointerEvents="none">
   {plotType==="area"&&<path d={closePaths.area} fill={neutral} opacity=".12"/>}
   <path d={closePaths.line} fill="none" stroke={neutral} strokeWidth="1.7"/>
 </g>;
 if(plotType==="bars"&&ohlcPaths)return <g data-chart-plot-type="bars" pointerEvents="none">
   <path d={ohlcPaths.bull} stroke={bull} fill="none"/><path d={ohlcPaths.bear} stroke={bear} fill="none"/>
 </g>;
 return <g data-chart-plot-type={plotType} data-candle-geometry={plotType==="heikin-ashi"?"synthetic-heikin-ashi":"observed-closed-bars"} data-v79-batched="true" data-v79-rendered-bars={batch?.renderedBars} pointerEvents="none">
   <path d={batch?.bullWicks??""} stroke={bull} fill="none"/>
   <path d={batch?.bearWicks??""} stroke={bear} fill="none"/>
   <path d={batch?.bullBodies??""} fill={bull}/>
   <path d={batch?.bearBodies??""} fill={bear}/>
 </g>;
});
