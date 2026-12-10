/** Research-only scheduling contract for HELIX Validation Lab (C225/R115).
 * Grid times are decision instants, not fill prices. No dataset is loaded or verified.
 * All partitions are half-open; every admitted label must end strictly before its partition end.
 */
export type HelixValidationPlanInput=Readonly<{
 datasetStart:number;datasetEnd:number;asOf:number;intervalMs:number;
 trainBars:number;validationBars:number;testBars:number;holdoutBars:number;
 horizonBars:number;embargoBars:number;strideBars:number;
}>;
const H4=14_400_000,DAY=86_400_000,MAX_BARS=20_000,MAX_FOLDS=256;
const positive=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
function partition(start:number,end:number,interval:number,horizon:number){
 return Object.freeze({start,end,decisionEndExclusive:end-horizon*interval,decisionCount:(end-start)/interval-horizon});
}
/** Rolling train/validation, disjoint development test windows, and reserved final holdout.
 * A prior development test may be used by a later chronological train window.
 * This is NOT an independent final test, model freeze, or proof of profitability.
 */
export function planHelixValidation(input:HelixValidationPlanInput){
 if(!input)return null;
 const {datasetStart:start,datasetEnd:end,asOf,intervalMs:step,trainBars:train,validationBars:validation,testBars:test,holdoutBars:holdout,horizonBars:horizon,embargoBars:embargo,strideBars:stride}=input;
 if(step!==H4&&step!==DAY)return null;
 if(![start,end,asOf,train,validation,test,holdout,horizon,embargo,stride].every(positive)||start>=end||end>asOf||start%step!==0||end%step!==0)return null;
 const bars=(end-start)/step;
 if(bars>MAX_BARS||[train,validation,test,holdout,horizon,embargo,stride].some(n=>n>bars)||Math.min(train,validation,test,holdout)<=horizon||embargo<horizon||stride<test)return null;
 const foldBars=train+validation+test+2*embargo;
 const developmentEnd=bars-holdout-embargo;
 if(developmentEnd<foldBars)return null;
 const count=Math.floor((developmentEnd-foldBars)/stride)+1;
 if(count<2||count>MAX_FOLDS)return null;
 const at=(i:number)=>start+i*step;
 const folds=Array.from({length:count},(_,i)=>{
  const a=i*stride,b=a+train,c=b+embargo,d=c+validation,e=d+embargo,f=e+test;
  return Object.freeze({index:i+1,train:partition(at(a),at(b),step,horizon),validation:partition(at(c),at(d),step,horizon),developmentTest:partition(at(e),at(f),step,horizon)});
 });
 const lastEnd=folds.at(-1)!.developmentTest.end,holdoutStart=at(bars-holdout);
 return Object.freeze({schema:"HELIX_WALK_FORWARD_PLAN_V1" as const,classification:"RESEARCH_SCHEDULE_ONLY" as const,intervalMs:step,horizonBars:horizon,embargoBars:embargo,datasetStart:start,datasetEnd:end,asOf,folds:Object.freeze(folds),reservedHoldout:partition(holdoutStart,end,step,horizon),unusedDevelopmentTailBars:(at(developmentEnd)-lastEnd)/step,datasetVerified:false as const,modelFrozen:false as const,validationExecuted:false as const,validatedProfitability:false as const,paperAuthorized:false as const,liveAuthorized:false as const});
}
