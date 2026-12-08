import {createHash} from "node:crypto";
import {planHelixValidation} from "./veto-helix-validation-plan.ts";
// Node research process only. Content integrity is not independent source, clock or rights attestation.
const text=v=>typeof v==="string"&&v.length>0&&v.length<=160&&v===v.trim();
const stamp=v=>Number.isSafeInteger(v)&&v>0;
const number=v=>typeof v==="number"&&Number.isFinite(v);
const hash=v=>createHash("sha256").update(JSON.stringify(v),"utf8").digest("hex");
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
function canonicalDataset(m,rows){
 if(!m||![m.datasetId,m.revision,m.sourceReceiptId,m.rightsReceiptId].every(text)||!['BTC','ETH','SOL'].includes(m.symbol)||m.venue!=="BINANCE_USDM"||m.sourceId!=="Binance/klines"||!["SYNTHETIC","ARCHIVED_RESEARCH"].includes(m.datasetKind)||m.researchRightsDeclared!==true)return null;
 const {start,end,intervalMs:step,acquiredAt}=m;
 if(![start,end,acquiredAt].every(stamp)||![14400000,86400000].includes(step)||start>=end||start%step||end%step||end>acquiredAt||!Array.isArray(rows)||rows.length!==(end-start)/step||rows.length>20000)return null;
 const bars=[];
 for(let i=0;i<rows.length;i++){
  const r=rows[i];
  if(!r||r.openTime!==start+i*step||r.closeTime!==r.openTime+step-1||!stamp(r.publishedAt)||r.publishedAt<r.openTime+step||r.publishedAt>acquiredAt||![r.open,r.high,r.low,r.close,r.volume].every(number)||r.low<=0||r.open<r.low||r.close<r.low||r.high<Math.max(r.open,r.close)||r.volume<0)return null;
  bars.push(Object.freeze({openTime:r.openTime,closeTime:r.closeTime,publishedAt:r.publishedAt,open:r.open,high:r.high,low:r.low,close:r.close,volume:r.volume}));
 }
 const meta=Object.freeze({schema:"HELIX_CANDLE_DATASET_V1",datasetId:m.datasetId,revision:m.revision,symbol:m.symbol,venue:m.venue,sourceId:m.sourceId,sourceReceiptId:m.sourceReceiptId,rightsReceiptId:m.rightsReceiptId,datasetKind:m.datasetKind,researchRightsDeclared:true,start,end,intervalMs:step,acquiredAt});
 return {meta,bars:Object.freeze(bars),sha256:hash([meta,bars])};
}
/** Canonical digest over fixed metadata and ordered OHLCV + publication clocks. */
export function helixDatasetDigest(manifest,rows){return canonicalDataset(manifest,rows)?.sha256??null;}
/** Access contract for cooperative offline development runners, not a security sandbox.
 * The caller already has the original dataset. No final holdout prices or labels are returned.
 * Historical publication times and rights are declared inputs; never inferred from bar close.
 */
export function admitHelixExperiment(manifest,rows,expectedSha256,planInput){
 if(!digest(expectedSha256))return null;
 const dataset=canonicalDataset(manifest,rows),plan=planHelixValidation(planInput);
 if(!dataset||!plan||dataset.sha256!==expectedSha256)return null;
 const {meta,bars}=dataset;
 if(plan.datasetStart!==meta.start||plan.datasetEnd!==meta.end||plan.intervalMs!==meta.intervalMs||meta.acquiredAt>plan.asOf)return null;
 const identity=hash(["HELIX_EXPERIMENT_ADMISSION_V1",dataset.sha256,plan]);
 function readDevelopmentHistory(foldIndex,phase,decisionAt){
  if(!Number.isSafeInteger(foldIndex)||foldIndex<1||foldIndex>plan.folds.length||!["train","validation","developmentTest"].includes(phase)||!stamp(decisionAt))return null;
  const window=plan.folds[foldIndex-1][phase];
  if(decisionAt<window.start||decisionAt>=window.decisionEndExclusive||(decisionAt-window.start)%meta.intervalMs)return null;
  const prefix=bars.slice((window.start-meta.start)/meta.intervalMs,(decisionAt-meta.start)/meta.intervalMs);
  if(prefix.some(b=>b.publishedAt>decisionAt))return null;
  return Object.freeze(prefix);
 }
 return Object.freeze({schema:"HELIX_EXPERIMENT_ADMISSION_V1",identity,manifest:meta,sha256:dataset.sha256,plan,contentIntegrityMatched:true,sourceAttested:false,rightsVerified:false,publicationClocksVerified:false,datasetVerified:false,modelFrozen:false,validationExecuted:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false,readDevelopmentHistory});
}
