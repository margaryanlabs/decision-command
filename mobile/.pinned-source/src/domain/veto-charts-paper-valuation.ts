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
 hasRecordedMark:boolean;
 isCurrent:boolean;
 openVirtualPosition:boolean;
};

// PostgreSQL JSON transports may encode NUMERIC columns as decimal strings.
// Accept only finite, explicitly present numbers, just like the validated
// Paper transport. Never coerce null/empty/undefined to zero.
const paperNumber=(value:unknown):number|null=>{
 if(typeof value!=="number"&&typeof value!=="string")return null;
 if(typeof value==="string"&&!value.trim())return null;
 const parsed=Number(value);
 return Number.isFinite(parsed)?parsed:null;
};
const nonNegative=(value:unknown):number|null=>{
 const parsed=paperNumber(value);
 return parsed!==null&&parsed>=0?parsed:null;
};

export function assessVetoPaperValuation(
 run:VetoPaperValuationInput|null|undefined,
 nowMs=Date.now(),
):VetoPaperValuation{
 const empty:VetoPaperValuation={state:"UNVERIFIED_SNAPSHOT",asOfMs:null,
  ageMs:null,hasRecordedMark:false,isCurrent:false,
  openVirtualPosition:false};
 if(!run||!Number.isSafeInteger(nowMs)||nowMs<1)return empty;
 const initial=nonNegative(run.initial);
 const equity=nonNegative(run.equity);
 const qty=nonNegative(run.qty);
 if(initial===null||initial<=0||equity===null||qty===null||
  typeof run.status!=="string"||
  typeof run.last_observed_at!=="string"||!run.last_observed_at.trim())
  return empty;
 const open=qty>0;
 const lastPrice=paperNumber(run.last_price);
 // The owner/public Paper RPC permits a null pre-first-cycle mark for FLAT
 // bots, but never malformed or non-positive recorded prices.
 if((run.last_price!==null&&(lastPrice===null||lastPrice<=0))||
    (open&&lastPrice===null))
  return {...empty,openVirtualPosition:open};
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
 return {state,asOfMs:observed,ageMs:age,hasRecordedMark:true,
  isCurrent:state==="FRESH_RUNNING",openVirtualPosition:open};
}
