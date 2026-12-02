/**
 * VETO Academy Research Lab 009: client-side, user supplied time/close CSV or explicitly SYNTHETIC demo.
 * No exchange or network access. Results are illustrative, not a significance test or trading signals.
 * Data invariant: strictly ascending UTC timestamps, positive finite closes, no duplicate bars.
 */
import {runSmaLongFlat,runPassiveHold,SMA_WINDOWS,type SmaWindow} from "./strategy-math.ts";
export type CloseRow={time:number;close:number};
export type CsvSeries={rows:CloseRow[];label:string;kind:"uploaded"|"synthetic"|"venue"};
export class DataValidationError extends Error {constructor(message:string){super(message);this.name="DataValidationError";}}
export function readCloseCsv(raw:string):CsvSeries{
  if(raw.length>2_000_000)throw new DataValidationError("File exceeds 2 MB");
  const lines=raw.replace(/^\uFEFF/,"").trim().split(/\r?\n/);
  if(lines.length<141)throw new DataValidationError("Need at least 140 dated observations");
  if(lines.length>5001)throw new DataValidationError("Maximum 5000 observations");
  const head=lines[0]!.split(",").map(v=>v.trim().toLowerCase());
  const timeIndex=head.findIndex(x=>x==="timestamp"||x==="date"||x==="time");
  const closeIndex=head.indexOf("close");
  if(timeIndex<0||closeIndex<0||timeIndex===closeIndex)throw new DataValidationError("Required CSV headers: timestamp,close");
  const rows:CloseRow[]=[];
  for(let i=1;i<lines.length;i++){
    const line=lines[i]!.trim();
    if(!line)throw new DataValidationError("Empty row "+(i+1));
    const parts=line.split(",");
    if(parts.length!==head.length)throw new DataValidationError("Wrong column count at row "+(i+1)+"; quoted CSV unsupported");
    const rawTime=parts[timeIndex]!.trim(),rawClose=parts[closeIndex]!.trim();
    // ISO UTC dates, not ambiguous local-time strings; YYYY-MM-DD is UTC in JS.
    if(!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z)?$/.test(rawTime))
      throw new DataValidationError("Use UTC ISO timestamp (YYYY-MM-DD or ...Z) at row "+(i+1));
    const time=Date.parse(rawTime);
    const close=Number(rawClose);
    if(!Number.isFinite(time)||!rawClose||!Number.isFinite(close)||close<=0)
      throw new DataValidationError("Invalid date/close at row "+(i+1));
    if(rows.length&&time<=rows[rows.length-1]!.time)
      throw new DataValidationError("Dates must be strictly ascending, no duplicates (row "+(i+1)+")");
    rows.push({time,close});
  }
  if(rows.length<140)throw new DataValidationError("Need 140 or more observations");
  return {rows,label:"USER CSV · LOCAL ONLY",kind:"uploaded"};
}
export function syntheticDemo():CsvSeries {
  const rows:CloseRow[]=[];
  let price=100;
  const start=Date.UTC(2024,0,1);
  for(let i=0;i<480;i++){
    // Fixed artificial alternation of drift/mean-reversion and occasional sharp steps.
    const block=Math.floor(i/80)%4;
    const drift=block===0?.003:block===1?-.002:block===2?.0003:-.0006;
    const wave=Math.sin(i*1.77)*.009+Math.cos(i*.37)*.005;
    const shock=i%109===0&&i>0?-.057:0;
    price*=1+drift+wave+shock;
    rows.push({time:start+i*86400000,close:Number(price.toFixed(8))});
  }
  return {rows,label:"SYNTHETIC DEMO · NOT MARKET DATA",kind:"synthetic"};
}
export type ResearchFold={
  number:number;trainStart:number;trainEnd:number;testStart:number;testEnd:number;
  selectedWindow:SmaWindow;trainingGainPct:number;
  testGainPct:number;baselineGainPct:number;
  stressDoubleFeePct:number;testMaxDrawdownPct:number;
  testPositionChanges:number;testStartUtc:string;testEndUtc:string;
};
export function runWalkForwardResearch(series:CsvSeries,feeBps:number){
  const prices=series.rows.map(r=>r.close);
  if(prices.length<140)throw new DataValidationError("At least 140 observations required");
  if(prices.length>5000)throw new DataValidationError("Maximum 5000 observations");
  if(prices.some(p=>!Number.isFinite(p)||p<=0))throw new DataValidationError("Non-positive price");
  for(let i=1;i<series.rows.length;i++)
    if(series.rows[i]!.time<=series.rows[i-1]!.time)throw new DataValidationError("Dates not ascending");
  const fee=Number.isFinite(feeBps)?Math.min(100,Math.max(0,feeBps)):0;
  const trainLength=90,testLength=30;
  const folds:ResearchFold[]=[];
  // At most twelve non-overlapping, latest test windows; fixed 90-bar rolling training.
  const possible=Math.floor((prices.length-1-trainLength-12)/testLength);
  const n=Math.min(12,Math.max(1,possible));
  const firstBoundary=prices.length-1-n*testLength;
  for(let j=0;j<n;j++){
    const boundary=firstBoundary+j*testLength;
    const trainStart=boundary-trainLength;
    const trainEnd=boundary-1;
    const testStart=boundary;
    const testEnd=Math.min(prices.length-2,boundary+testLength-1);
    if(trainStart<12||testEnd-testStart+1!==testLength)continue;
    const candidates=SMA_WINDOWS.map(window=>({window,result:runSmaLongFlat(prices,window,trainStart,trainEnd,fee)}));
    // Explicit selection only from past training returns.
    const selected=candidates.reduce((a,b)=>b.result.gainPct>a.result.gainPct+1e-9?b:a,candidates[0]!);
    const result=runSmaLongFlat(prices,selected.window,testStart,testEnd,fee);
    const benchmark=runPassiveHold(prices,testStart,testEnd,fee);
    const stress=runSmaLongFlat(prices,selected.window,testStart,testEnd,Math.min(100,fee*2));
    folds.push({number:j+1,trainStart,trainEnd,testStart,testEnd,
      selectedWindow:selected.window,trainingGainPct:selected.result.gainPct,
      testGainPct:result.gainPct,baselineGainPct:benchmark.gainPct,
      stressDoubleFeePct:stress.gainPct,testMaxDrawdownPct:result.maxDrawdownPct,
      testPositionChanges:result.positionChanges,
      testStartUtc:new Date(series.rows[testStart]!.time).toISOString().slice(0,16).replace("T"," "),
      testEndUtc:new Date(series.rows[testEnd+1]!.time).toISOString().slice(0,16).replace("T"," ")});
  }
  if(!folds.length)throw new DataValidationError("Insufficient data for distinct training/test windows");
  const linkedReturn=(key:"testGainPct"|"baselineGainPct"|"stressDoubleFeePct")=>
    100*(folds.reduce((wealth,fold)=>wealth*(1+fold[key]/100),1)-1);
  const trainWinners=folds.map(f=>f.selectedWindow);
  const distinctWinners=[...new Set(trainWinners)];
  const insufficientEvidence=true; // No adjusted statistical test, no causal identification.
  return {kind:series.kind,label:series.label,rows:series.rows.length,firstDate:new Date(series.rows[0]!.time).toISOString().slice(0,16).replace("T"," "),
    lastDate:new Date(series.rows.at(-1)!.time).toISOString().slice(0,16).replace("T"," "),feeBps:fee,
    folds,trainLength,testLength,linkedOosReturnPct:linkedReturn("testGainPct"),
    linkedBenchmarkReturnPct:linkedReturn("baselineGainPct"),
    linkedDoubleFeeReturnPct:linkedReturn("stressDoubleFeePct"),
    oosBeatsBaselineCount:folds.filter(x=>x.testGainPct>x.baselineGainPct).length,
    distinctWinners,insufficientEvidence,
    verdict:"NOT_STATISTICALLY_VALIDATED" as const};
}
