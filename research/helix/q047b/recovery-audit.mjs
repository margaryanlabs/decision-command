// Q047B offline structural reconciliation. Not a database transaction, signature or release gate.
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const num=x=>typeof x==="number"&&Number.isFinite(x);
const pos=x=>num(x)&&x>0;
const seq=x=>Number.isSafeInteger(x)&&x>=0;
const ts=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-7;
const out=(reason,extra={})=>({status:"WAIT",reason,...extra,sourceAuthenticated:false,databaseCommitted:false,timelineVerified:false,paperAuthorized:false,liveAuthorized:false});
const identity=(a,b)=>!!a&&!!b&&["runId","ownerId","symbol","source","status"].every(k=>typeof a[k]==="string"&&a[k]&&a[k]===b[k]);
const samePosition=(a,b)=>!!a&&!!b&&["decisionId","side","openedAt","entry","quantity","stop","entryFeeUsd"].every(k=>a[k]===b[k]);
export function reconcileFundingReceipts({before,after,staging,receipts}={}){
 if(!before||!after||!identity(before.run,after.run)||!hash(before.chainHash)||!hash(after.chainHash)||!ts(before.captureAt)||!ts(after.captureAt))return out("RECOVERY_IDENTITY_VETO");
 const a=before.run,b=after.run,p=a.open;
 if(!p||!samePosition(p,b.open)||!["LONG","SHORT"].includes(p.side)||!["BTC","ETH","SOL"].includes(a.symbol)||a.source!=="BINANCE_USDM_CAPTURED_BOOK"||!["RUNNING","PAUSED","RISK_HALTED"].includes(a.status)||!pos(p.quantity)||!pos(p.entry)||!pos(p.stop)||!ts(p.openedAt)||!num(p.fundingUsd)||!num(a.balanceUsd)||a.balanceUsd<0||!seq(a.sequence)||!seq(b.sequence)||!seq(a.lastFundingAt)||!ts(a.lastTickAt)||a.lastTickAt!==b.lastTickAt)return out("POSITION_OR_CLOCK_VETO");
 if(staging?.accepted!==true||staging.databaseCommitted!==false||staging.fundingTimelineCompletelyVerified!==false||staging.runId!==a.runId||!Array.isArray(staging.proposals)||!staging.proposals.length||staging.proposals.length>6||!Array.isArray(receipts))return out("STAGING_UNAVAILABLE");
 if(receipts.length!==staging.proposals.length||!Number.isSafeInteger(a.sequence+receipts.length)||b.sequence!==a.sequence+receipts.length)return out("PARTIAL_OR_INTERLEAVED_RECOVERY");
 let chain=before.chainHash,capture=before.captureAt,last=Math.max(p.openedAt,a.lastFundingAt),balance=a.balanceUsd,accrued=p.fundingUsd;
 for(let i=0;i<receipts.length;i++){
  const x=staging.proposals[i],r=receipts[i];
  if(!x||!r||x.kind!=="MODELED_PAPER_FUNDING"||x.runId!==a.runId||x.decisionId!==p.decisionId||x.source!=="BINANCE_USDM_PUBLIC_FUNDING_HISTORY"||x.actualExchangeAccountCashflow!==false||x.transactionCommitted!==false||!ts(x.fundingTime)||x.fundingTime<=last||!ts(x.sourceObservedAt)||x.sourceObservedAt-x.fundingTime<60000||x.sourceObservedAt-x.fundingTime>4*3600000||x.eventId!=="helix_funding_"+a.symbol+"_"+x.fundingTime||!num(x.fundingRate)||Math.abs(x.fundingRate)>.01||!pos(x.markPrice)||x.positionQuantity!==p.quantity)return out("PROPOSAL_VETO",{index:i});
  const cash=(p.side==="LONG"?-1:1)*x.markPrice*p.quantity*x.fundingRate;
  balance+=cash;accrued+=cash;
  if(!num(balance)||balance<0||!near(x.cashflowUsd,cash)||!near(x.balanceAfterUsd,balance)||!near(x.fundingAccruedAfterUsd,accrued))return out("PROPOSAL_ECONOMICS_VETO",{index:i});
  if(r.runId!==a.runId||r.ownerId!==a.ownerId||r.decisionId!==p.decisionId||r.ordinal!==a.sequence+i+1||r.eventId!==x.eventId||r.fundingTime!==x.fundingTime||r.rateType!=="Regular"||r.fundingRate!==x.fundingRate||r.markPrice!==x.markPrice||r.quantity!==p.quantity||!near(r.cashflowUsd,cash)||!near(r.balanceAfterUsd,balance)||!near(r.fundingAccruedAfterUsd,accrued)||r.prevChainHash!==chain||!hash(r.chainHash)||r.chainHash===chain||!hash(r.sourceHash)||!ts(r.captureAt)||r.captureAt<=capture||r.sourceObservedAt!==x.sourceObservedAt||r.captureAt<r.sourceObservedAt||r.captureAt-r.sourceObservedAt>20000||r.actualAccountCashflow!==false)return out("RECEIPT_VETO",{index:i});
  chain=r.chainHash;capture=r.captureAt;last=x.fundingTime;
 }
 if(!identity(a,staging.next)||!samePosition(p,staging.next.open)||staging.next.sequence!==b.sequence||staging.next.lastFundingAt!==last||staging.next.lastTickAt!==a.lastTickAt||!near(staging.next.balanceUsd,balance)||!near(staging.next.open.fundingUsd,accrued)||!near(staging.cashflowUsd,balance-a.balanceUsd)||after.chainHash!==chain||after.captureAt!==capture||b.lastFundingAt!==last||!near(b.balanceUsd,balance)||!near(b.open.fundingUsd,accrued))return out("RUN_HEAD_VETO");
 return out("STRUCTURALLY_RECONCILED_EXTERNAL_VERIFICATION_REQUIRED",{events:receipts.length,modeledCashflowUsd:balance-a.balanceUsd});
}
// Existing V15 immutable position contract; do not bypass it with Q046 stop updates.
export function carriedPositionCompatibility(previous,next){
 if(!previous||!next)return out("NOT_A_CARRIED_POSITION");
 if(!samePosition(previous,next))return out("V15_POSITION_IMMUTABLE");
 return out("V15_STRUCTURAL_COMPATIBILITY_ONLY");
}
