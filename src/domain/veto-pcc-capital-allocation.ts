import {portfolioWhatIf} from "./veto-portfolio-what-if.ts";
import type {PaperDockRun} from "./veto-charts-v129-paper-dock.ts";
export const manualAssets=["BTC","ETH","SOL","USD"] as const;
export type ManualAsset=typeof manualAssets[number];
export type ManualCapitalRow={asset:ManualAsset;amount:string;shock:string};
const decimal=(s:unknown,max:number,min=0):number|null=>{
 if(typeof s!=="string"||s.length>20||! /^-?\d+(?:\.\d{1,8})?$/.test(s.trim()))return null;
 const n=Number(s);return Number.isFinite(n)&&n>=min&&n<=max?n:null;
};
/** Session-only assumptions, no persisted or verified financial records. */
export function manualCapitalScenario(input:readonly ManualCapitalRow[]){
 if(input.length!==manualAssets.length||new Set(input.map(r=>r.asset)).size!==manualAssets.length)return null;
 const positions=[];
 for(const r of input){
  if(!manualAssets.includes(r.asset))return null;
  const amount=r.amount.trim()===""?0:decimal(r.amount,1e9);
  if(amount===null)return null;
  if(amount===0)continue;
  const shock=r.asset==="USD"?0:decimal(r.shock,1000,-100);
  if(shock===null)return null;
  positions.push({instrumentId:r.asset,baseUsd:amount,proposedUsd:amount,shockPct:shock});
 }
 const calculated=portfolioWhatIf(positions)?.base;
 if(!calculated)return null;
 return {scope:"MANUAL_SESSION_ASSUMPTIONS" as const,total:calculated.total,stressedTotal:calculated.stressedTotal,impact:calculated.pnl,changePct:calculated.returnPct,largestWeightPct:calculated.largestWeightPct,rows:positions.map((r,i)=>({asset:r.instrumentId,amount:r.baseUsd,weight:calculated.weights[i]!,shock:r.shockPct,impact:calculated.impact[i]!})),verifiedBalance:false as const,authorizesTrade:false as const};
}
/** Capital allocated to Paper runs by their configured instrument.
 * This is equity grouping (including virtual cash), NOT position exposure. */
export function paperCapitalAllocation(runs:readonly PaperDockRun[],slot:number,asOf:number,expectedTotal:number){
 if(!runs.length||!Number.isSafeInteger(slot)||slot%60000!==0||!Number.isFinite(asOf)||!Number.isFinite(expectedTotal)||expectedTotal<0||new Set(runs.map(r=>r.id)).size!==runs.length)return null;
 const totals=new Map<string,{symbol:string;equity:number;runs:number}>();
 let total=0;
 for(const run of runs){
  if(run.public_observer!==false||! /^[A-Z0-9._-]{1,24}$/.test(run.symbol))return null;
  const matches=run.portfolio?.ticks.filter(t=>Date.parse(t.slot)===slot)??[];
  if(matches.length!==1)return null;
  const t=matches[0]!,at=Date.parse(t.observed_at);
  if(!Number.isFinite(at)||at<slot||at>=slot+60000||at>asOf||!Number.isFinite(t.equity_usd)||t.equity_usd<0)return null;
  const g=totals.get(run.symbol)??{symbol:run.symbol,equity:0,runs:0};
  g.equity+=t.equity_usd;g.runs++;total+=t.equity_usd;totals.set(run.symbol,g);
 }
 if(!Number.isFinite(total)||Math.abs(total-expectedTotal)>Math.max(1e-8,Math.abs(expectedTotal)*1e-12))return null;
 const rows=[...totals.values()].sort((a,b)=>b.equity-a.equity||a.symbol.localeCompare(b.symbol)).map(g=>({...g,weight:total>0?g.equity/total*100:null}));
 return {scope:"MATCHED_PAPER_RUN_EQUITY" as const,total,rows,largestWeightPct:rows[0]?.weight??null,positionExposureMeasured:false as const,realCapital:false as const};
}
