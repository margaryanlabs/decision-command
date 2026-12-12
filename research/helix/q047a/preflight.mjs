// Q047A offline preflight. Never grants source authenticity or runtime authority.
const DEC=/^-?\d+(?:\.\d+)?$/;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const fail=reason=>({status:"BLOCKED",reason,sourceAuthenticated:false,paperAuthorized:false,liveAuthorized:false});
function dense(a,max){return Array.isArray(a)&&a.length>0&&a.length<=max&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);}
export function replayPreflight(input){
 if(!input||input.classification!=="HYPOTHETICAL_RESEARCH_INPUT"||input.scope!=="BINANCE_USDM:BTCUSDT"||input.actualBook!==false||input.sourceAuthenticated!==false)return fail("SOURCE_CLASSIFICATION_VETO");
 const {daily,four,minutes,funding}=input;
 for(const [a,p,min,max] of [[daily,86400000,201,1000],[four,14400000,60,1000],[minutes,60000,3570,3570]]){
  if(!dense(a,max)||a.length<min)return fail("BAR_COVERAGE_VETO");
  for(let i=0;i<a.length;i++){const b=a[i];if(!b||!stamp(b.openTime)||b.openTime%p!==0||i>0&&b.openTime!==a[i-1].openTime+p||![b.open,b.high,b.low,b.close].every(pos)||typeof b.volume!=="number"||!Number.isFinite(b.volume)||b.volume<0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close))return fail("BAR_VALUE_VETO");}
 }
 const S=Date.UTC(2026,11,3),E=Date.UTC(2026,11,5,11,30),F=28800000;
 if(minutes[0].openTime!==S||minutes.at(-1).openTime+60000!==E||daily[0].openTime>S-202*86400000||four[0].openTime>S-61*14400000||daily.at(-1).openTime>S+2*86400000||four.at(-1).openTime>=E)return fail("WINDOW_VETO");
 if(!dense(funding,1000))return fail("FUNDING_COVERAGE_VETO");
 const slots=new Set();
 for(let i=0;i<funding.length;i++){const f=funding[i];if(!f||f.symbol!=="BTCUSDT"||!stamp(f.fundingTime)||i&&f.fundingTime<=funding[i-1].fundingTime||typeof f.fundingRate!=="string"||!DEC.test(f.fundingRate)||!Number.isFinite(+f.fundingRate)||Math.abs(+f.fundingRate)>.01||typeof f.markPrice!=="string"||!DEC.test(f.markPrice)||!pos(+f.markPrice))return fail("FUNDING_VALUE_VETO");
  const slot=Math.round(f.fundingTime/F)*F;if(Math.abs(slot-f.fundingTime)>60000||slots.has(slot))return fail("FUNDING_SLOT_VETO");slots.add(slot);
 }
 for(let t=S-F;t<=E;t+=F)if(!slots.has(t))return fail("FUNDING_COVERAGE_VETO");
 return {...fail("OFFLINE_REPLAY_ONLY"),status:"RESEARCH_INPUT_ACCEPTED"};
}
// Explicit modeled mark at the opening tick: simulator OPEN returns balance,
// not the executable-side liquidation estimate. Keep this QA calculation
// separate from original simulator and frozen Q046A receipt.
export function modeledMark(run,q,feeBps=7,slippageBps=3){
 if(!run||typeof run.balanceUsd!=="number"||!Number.isFinite(run.balanceUsd)||run.balanceUsd<0||!Number.isFinite(feeBps)||feeBps<0||feeBps>100||!Number.isFinite(slippageBps)||slippageBps<0||slippageBps>100)return fail("MARK_INPUT_VETO");
 if(!run.open)return {...fail("NO_POSITION"),status:"MODELED_MARK",equity:run.balanceUsd};
 const p=run.open;
 if(!q||!stamp(q.at)||!stamp(q.sourceAt)||q.sourceAt>q.at||q.at-q.sourceAt>20000||!pos(q.bid)||!pos(q.ask)||q.ask<=q.bid||!["LONG","SHORT"].includes(p.side)||!pos(p.quantity)||!pos(p.entry))return fail("MARK_QUOTE_VETO");
 const sign=p.side==="LONG"?1:-1,price=(sign===1?q.bid:q.ask)*(1-sign*slippageBps/10000),equity=run.balanceUsd+sign*(price-p.entry)*p.quantity-price*p.quantity*feeBps/10000;
 return Number.isFinite(equity)?{...fail("MODELED_NOT_EXECUTABLE"),status:"MODELED_MARK",equity}:fail("MARK_OVERFLOW");
}
