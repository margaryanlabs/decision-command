import {HELIX_PROTOCOL} from "./veto-helix-research.ts";

const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY=86400000;
export const HELIX_DRAFT_LIMIT=20;
export type FoundryInput={symbol:string;hypothesis:string;datasetRef:string;trainStart:string;trainEnd:string;testEnd:string;feeBps:number;slippageBps:number;fundingBps:number};
export type FoundryRevision=Readonly<{
 id:string;revision:number;createdAt:number;schema:"HELIX_FOUNDRY_V1";protocol:"HELIX_RESEARCH_V1";
 symbol:"BTC"|"ETH"|"SOL";instrument:"PERPETUAL";sourcePlan:"BINANCE_USDM";
 hypothesis:string;datasetRef:string;trainStart:string;trainEnd:string;testEnd:string;
 feeBps:number;slippageBps:number;fundingBps:number;parameters:Readonly<typeof HELIX_PROTOCOL>;
 datasetVerified:false;backtest:"NOT_RUN";validation:"NOT_RUN";paperAuthorized:false;liveAuthorized:false;
}>;
function day(s:unknown):number|null{
 if(typeof s!=="string"||!/^20\d\d-\d\d-\d\d$/.test(s))return null;
 const n=Date.parse(s+"T00:00:00Z");
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:null;
}
function text(v:unknown,max:number):v is string{return typeof v==="string"&&v.trim().length>0&&v.length<=max;}
function cost(v:unknown,max:number):v is number{return typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max;}
/** Local research document only. Dataset reference is an unverified label.
 * Half-open chronological split [start, trainEnd), [trainEnd, testEnd).
 * Does not create a runtime strategy, validate data, run tests or grant orders. */
export function createFoundryRevision(input:FoundryInput,id:string,revision:number,now:number):FoundryRevision|null{
 if(!input||typeof id!=="string"||!ID.test(id)||!Number.isSafeInteger(revision)||revision<1||revision>HELIX_DRAFT_LIMIT||!Number.isSafeInteger(now)||now<=0)return null;
 const {symbol,hypothesis,datasetRef,trainStart,trainEnd,testEnd,feeBps,slippageBps,fundingBps}=input;
 if(symbol!=="BTC"&&symbol!=="ETH"&&symbol!=="SOL")return null;
 const a=day(trainStart),b=day(trainEnd),c=day(testEnd);
 if(a===null||b===null||c===null||b-a<201*DAY||c-b<30*DAY||c>now)return null;
 if(!text(hypothesis,1200)||!text(datasetRef,160)||!cost(feeBps,100)||!cost(slippageBps,100)||!cost(fundingBps,HELIX_PROTOCOL.maxFundingAbsoluteBps))return null;
 return Object.freeze({id,revision,createdAt:now,schema:"HELIX_FOUNDRY_V1",protocol:"HELIX_RESEARCH_V1",symbol,instrument:"PERPETUAL",sourcePlan:"BINANCE_USDM",hypothesis:hypothesis.trim(),datasetRef:datasetRef.trim(),trainStart,trainEnd,testEnd,feeBps,slippageBps,fundingBps,parameters:Object.freeze({...HELIX_PROTOCOL}),datasetVerified:false,backtest:"NOT_RUN",validation:"NOT_RUN",paperAuthorized:false,liveAuthorized:false});
}
export function appendFoundryRevision(history:readonly FoundryRevision[],input:FoundryInput,id:string,now:number):readonly FoundryRevision[]|null{
 if(!Array.isArray(history)||history.length>=HELIX_DRAFT_LIMIT)return null;
 if(history.some((v,i)=>v.id!==id||v.revision!==i+1||v.schema!=="HELIX_FOUNDRY_V1"||v.protocol!=="HELIX_RESEARCH_V1"||v.createdAt>now||(i>0&&v.createdAt<=history[i-1]!.createdAt)))return null;
 const prior=history.at(-1);
 if(prior&&now<=prior.createdAt)return null;
 const next=createFoundryRevision(input,id,history.length+1,now);
 return next?Object.freeze([...history,next]):null;
}
