import {calculateChartStudy,readChartStudies,isPaneStudy,chartStudyReferenceLevels,type ChartStudy} from "../../src/domain/chart-studies.ts";
import type {Candle} from "../../src/data/market/market-intelligence.ts";

export type NativeStudyPoint = {time:number;value?:number};
export type NativeStudy = {id:string;pane:boolean;histogram:boolean;color:string;dashed:boolean;width:number;referenceLevels:readonly number[];points:NativeStudyPoint[]};
export const comparisonStudies = [
  {id:"ema",period:21,color:"#C0C0C6",dashed:false},
  {id:"sma",period:20,color:"#8C8C94",dashed:false},
  {id:"bollinger",period:20,color:"#A5A5AD",dashed:true},
  {id:"rsi",period:14,color:"#C0C0C6",dashed:false},
  {id:"macd",period:9,color:"#F5F5F6",dashed:false},
  {id:"volume-ma",period:20,color:"#A5A5AD",dashed:false},
] satisfies ChartStudy[];

/** The native renderer is a projection of the existing VETO calculations.
 * Keep whitespace through warmup/gaps, use the same bounded closed slice as
 * the existing indicator engine, and never fill from future candles. */
export function projectNativeStudies(rows:readonly Candle[],step:number,studies:readonly ChartStudy[],asOf:number,anchorCloseTime:number|null=null):NativeStudy[]{
  if(!Number.isSafeInteger(asOf)||!Number.isSafeInteger(step)||step<=0)return [];
  const closed=rows.filter(row=>row.closeTime<asOf);
  if(closed.some((r,i)=>!Number.isSafeInteger(r.openTime)||!Number.isSafeInteger(r.closeTime)||
    r.openTime<0||r.openTime%step!==0||r.closeTime!==r.openTime+step-1||
    (i>0&&r.openTime<=closed[i-1]!.openTime)||
    ![r.open,r.high,r.low,r.close].every(p=>Number.isFinite(p)&&p>0)||
    r.high<Math.max(r.open,r.close,r.low)||r.low>Math.min(r.open,r.close)||
    !Number.isFinite(r.volume)||r.volume<0))return [];
  const anchor=anchorCloseTime!=null&&closed.some(r=>r.closeTime===anchorCloseTime)?anchorCloseTime:null;
  return readChartStudies(studies).filter(s=>!s.hidden&&(s.id!=="anchored-vwap"||anchor!==null)).flatMap(study=>
    calculateChartStudy(closed,step,study,anchor).map((values,index)=>({
      id:study.id+":"+study.period+":"+index,pane:isPaneStudy(study.id),
      histogram:study.id==="macd"&&index===2,
      color:index===0?study.color:index===1?"#92929A":"#66666E",
      dashed:study.dashed,width:Math.round(study.width??1),
      referenceLevels:index===0?chartStudyReferenceLevels(study.id):[],
      points:closed.map((row,i)=>{
        const value=values[i];
        return value!=null&&Number.isFinite(value)?{time:row.openTime,value}:{time:row.openTime};
      }),
    }))
  );
}
