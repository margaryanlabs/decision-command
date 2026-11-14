/**
 * Owner/public Paper snapshot freshness, not current exchange balance.
 *
 * Server Paper workers can risk-halt while still holding a virtual position.
 * Their last observed mark must never be presented as a current live quote,
 * current equity, or proof that an automatic protective close occurred.
 */
export const VETO_PAPER_FRESH_MS=160_000;
export type VetoPaperValuationState=
 | "FRESH_RUNNING"
 | "STALE_RUNNING"
 | "RISK_HALTED_OPEN"
 | "RISK_HALTED_FLAT"
 | "PAUSED_OPEN"
 | "PAUSED_FLAT"
 | "INACTIVE_HISTORICAL"
 | "UNVERIFIED_SNAPSHOT";
export type VetoPaperValuationInput={
 status:unknown;
 last_observed_at:unknown;
 initial:unknown;
 equity:unknown;
 qty:unknown;
 last_price:unknown;
};
export type VetoPaperValuation={
 state:VetoPaperValuationState;
 asOfMs:number|null;
 ageMs:number|null;
 hasVerifiedSnapshot:boolean;
 isCurrent:boolean;
 openVirtualPosition:boolean;
};

const validMoney=(value:unknown):value is number=>
 typeof value==="number"&&Number.isFinite(value);
const nonNegative=(value:unknown):value is number=>
 validMoney(value)&&value>=0;

export function assessVetoPaperValuation(
 run:VetoPaperValuationInput|null|undefined,
 nowMs=Date.now(),
):VetoPaperValuation{
 const empty:VetoPaperValuation={state:"UNVERIFIED_SNAPSHOT",asOfMs:null,
  ageMs:null,hasVerifiedSnapshot:false,isCurrent:false,
  openVirtualPosition:false};
 if(!run||!Number.isSafeInteger(nowMs)||nowMs<1||
  !nonNegative(run.initial)||!nonNegative(run.equity)||
  !nonNegative(run.qty)||typeof run.status!=="string"||
  typeof run.last_observed_at!=="string"||!run.last_observed_at.trim())
  return empty;
 const open=run.qty>0;
 if(open&&(!validMoney(run.last_price)||run.last_price<=0))
  return {...empty,openVirtualPosition:true};
 const observed=Date.parse(run.last_observed_at);
 // Even small future timestamps should not be given a "live" badge.
 if(!Number.isSafeInteger(observed)||observed<=0||observed>nowMs)
  return {...empty,openVirtualPosition:open};
 const age=nowMs-observed;
 const status=run.status;
 let state:VetoPaperValuationState;
 if(status==="RUNNING")
  state=age<VETO_PAPER_FRESH_MS?"FRESH_RUNNING":"STALE_RUNNING";
 else if(status==="RISK_HALTED")
  state=open?"RISK_HALTED_OPEN":"RISK_HALTED_FLAT";
 else if(status==="PAUSED")
  state=open?"PAUSED_OPEN":"PAUSED_FLAT";
 else
  state="INACTIVE_HISTORICAL";
 return {state,asOfMs:observed,ageMs:age,hasVerifiedSnapshot:true,
  isCurrent:state==="FRESH_RUNNING",openVirtualPosition:open};
}
