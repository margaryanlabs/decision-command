import {validObservedViewport,sameTimeWindow} from "./chart-interaction-plan.mjs";
// Commercial machine checks do not replace physical-device or authenticated acceptance.
export const acceptanceStages=Object.freeze([
 {id:'UNIT',script:'test'},
 {id:'BUILD',script:'qa:compile'},
 {id:'HTTP',file:'scripts/pwa-http-smoke.mjs'},
 {id:'BROWSER',file:'scripts/pwa-browser-smoke.mjs',live:true},
 {id:'API',script:'qa:api:release'}
]);
export function supportedNode(version){
 const m=/^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
 if(!m)return false;
 const [,major,minor,patch]=m.map(Number);
 return major>22||major===22&&(minor>21||minor===21&&patch>=1);
}
export function machineAcceptance(stages){
 return Array.isArray(stages)&&stages.length===acceptanceStages.length&&acceptanceStages.every(({id},i)=>stages[i]?.id===id&&stages[i]?.state==='PASS')?'PASS':'HOLD';
}
export function stageEnvironment(env,out,live){
 const next={...env,VETO_MOBILE_CHART_LIVE_QA:live?'true':'false',VETO_MOBILE_CHART_PERF_QA:live?'true':'false',VETO_MOBILE_CHART_INTERACTION_QA:live?'true':'false',VETO_MOBILE_QA_SCREENSHOTS:out};
 return next;
}

const perfCases=Object.freeze([[320,800],[390,844],[720,800],[1280,900],[1920,900]].flatMap(([w,h])=>[1,2,4].map(n=>[w,h,n].join(':'))));
const interactionCases=Object.freeze(['horizontal-touch-pan','horizontal-two-finger-pinch','manual-scale-and-reset','resize-cancels-stale-pointer','workspace-navigation-recovery']);
const finitePositive=n=>Number.isFinite(n)&&n>0;
function measuredFrames(x){return !!x&&Number.isInteger(x.frames)&&x.frames>0&&finitePositive(x.durationMs)&&finitePositive(x.fps)&&finitePositive(x.p95FrameMs)&&finitePositive(x.maxFrameMs)&&x.maxFrameMs>=x.p95FrameMs&&Number.isInteger(x.over33Ms)&&x.over33Ms>=0&&x.over33Ms<=x.frames}
function sameCases(rows,keys,key){return Array.isArray(rows)&&rows.length===keys.length&&new Set(rows.map(key)).size===keys.length&&keys.every(k=>rows.some(r=>key(r)===k))}
function validInteractionCase(entry){
 if(entry?.status!=='PASS')return false;
 const result=entry.result;
 const before=entry.name==='manual-scale-and-reset'?result?.manual:result?.before,after=result?.after;
 if(!validObservedViewport(before)||!validObservedViewport(after)||typeof before.interval!=='string'||!before.interval||before.interval!==after.interval)return false;
 switch(entry.name){
  case 'horizontal-touch-pan':return after.end<before.end&&after.scale==='auto';
  case 'horizontal-two-finger-pinch':return before.bars>20&&after.bars<before.bars&&after.scale==='auto';
  case 'manual-scale-and-reset':return before.scale==='manual'&&after.scale==='auto';
  case 'resize-cancels-stale-pointer':return sameTimeWindow(before,after)&&after.scale==='auto';
  case 'workspace-navigation-recovery':return after.snapshot>=before.snapshot;
  default:return false;
 }
}
export function validBrowserReceipt(kind,r,startedAt,finishedAt){
 const start=Date.parse(startedAt),finish=Date.parse(finishedAt),rs=Date.parse(r?.startedAt),rf=Date.parse(r?.finishedAt);
 if(r?.schema!==1||typeof r.browserVersion!=='string'||!r.browserVersion.trim()||![start,finish,rs,rf].every(Number.isFinite)||rs<start||rf<rs||rf>finish)return false;
 if(kind==='performance')return r.status==='MEASURED'&&sameCases(r.cases,perfCases,x=>[x?.width,x?.height,x?.count].join(':'))&&r.cases.every(x=>x.status==='MEASURED'&&typeof x.compact==='boolean'&&finitePositive(x.layoutMs)&&finitePositive(x.readyMs)&&x.readyMs>=x.layoutMs&&Array.isArray(x.plots)&&x.plots.length===(x.compact?1:x.count)&&x.plots.every(p=>p?.observed===true&&Number.isInteger(p.candles)&&p.candles>0&&finitePositive(p.width)&&finitePositive(p.height)&&finitePositive(p.close))&&measuredFrames(x.idle)&&measuredFrames(x.pointerSweep));
 if(kind==='interaction')return r.status==='PASS'&&sameCases(r.cases,interactionCases,x=>x?.name)&&r.cases.every(validInteractionCase);
 return false;
}

// A machine receipt must identify both the exact tracked source and dependency graph.
// A clean generated lock is not equivalent to a reviewed tracked lock.
export function releaseInputBlocker({status,lockTracked,lockHash}={}){
 if(typeof status!=='string'||status.trim())return 'CLEAN_CHECKOUT_REQUIRED';
 if(lockTracked!==true)return 'TRACKED_MOBILE_LOCK_REQUIRED';
 if(typeof lockHash!=='string'||!/^[a-f0-9]{64}$/.test(lockHash))return 'MOBILE_LOCK_HASH_REQUIRED';
 return null;
}
