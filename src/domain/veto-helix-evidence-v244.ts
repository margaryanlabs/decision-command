/**
 * HELIX V244 / Evidence contract.
 * A verified server account-position snapshot is separate from owner-wide
 * Futures order-ledger records, market research and bot run state.
 */
export type HelixPositionEvidence={
  side:"LONG"|"SHORT";
  quantity:string;entry:string;mark:string;unrealized:string;
};
export type HelixConditionalEvidence={
  id:string;type:string;side:"BUY"|"SELL";trigger:string;
};
export type HelixFundingEvidence={
  entries:number;amounts:Record<string,string>;
};
export type HelixAccountEvidence={
  instrument:string;observedAt:number;
  positions:HelixPositionEvidence[];
  conditional:HelixConditionalEvidence[]|null;
  funding:HelixFundingEvidence|null;
};
const object=(value:unknown):value is Record<string,unknown>=>
  !!value&&typeof value==="object"&&!Array.isArray(value);
const decimal=(value:unknown):value is string=>
  typeof value==="string"&&/^-?(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,18})?$/.test(value);
const positive=(value:unknown):value is string=>
  decimal(value)&&Number(value)>0;
const validSide=(v:unknown):v is "LONG"|"SHORT"=>v==="LONG"||v==="SHORT";
const validOrderSide=(v:unknown):v is "BUY"|"SELL"=>v==="BUY"||v==="SELL";

/** Reject malformed, misidentified or time-invalid account observations. */
export function parseHelixAccountEvidence(
  input:unknown, expectedInstrument:string, now=Date.now(),
):HelixAccountEvidence|null{
  if(!object(input)||!/^([A-Z0-9]{2,14})USDT$/.test(expectedInstrument)||
    input["instrument"]!==expectedInstrument||
    !Number.isSafeInteger(input["observedAt"])||
    typeof input["observedAt"]!=="number"||
    input["observedAt"]<=0||
    input["observedAt"]>now+120_000||
    !Array.isArray(input["positions"])||input["positions"].length>2)return null;

  const positions:HelixPositionEvidence[]=[];
  for(const item of input["positions"]){
    if(!object(item)||!validSide(item["side"])||
      !decimal(item["quantity"])||!positive(item["entry"])||
      !positive(item["mark"])||!decimal(item["unrealized"]))return null;
    positions.push({side:item["side"],quantity:item["quantity"],
      entry:item["entry"],mark:item["mark"],unrealized:item["unrealized"]});
  }
  const rawConditional=input["conditional"];
  let conditional:HelixConditionalEvidence[]|null=null;
  if(rawConditional!==null){
    if(!Array.isArray(rawConditional)||rawConditional.length>1000)return null;
    conditional=[];
    for(const item of rawConditional){
      if(!object(item)||typeof item["id"]!=="string"||
         !/^[A-Za-z0-9_-]{1,100}$/.test(item["id"])||
         typeof item["type"]!=="string"||
         !["STOP_MARKET","TAKE_PROFIT_MARKET","STOP","TAKE_PROFIT"].includes(item["type"])||
         !validOrderSide(item["side"])||!positive(item["trigger"]))return null;
      conditional.push({id:item["id"],type:item["type"],side:item["side"],trigger:item["trigger"]});
    }
  }
  const rawFunding=input["funding"];
  let funding:HelixFundingEvidence|null=null;
  if(rawFunding!==null){
    if(!object(rawFunding)||!Number.isSafeInteger(rawFunding["entries"])||
       typeof rawFunding["entries"]!=="number"||
       rawFunding["entries"]<0||rawFunding["entries"]>=1000||
       !object(rawFunding["amounts"]))return null;
    const amounts:Record<string,string>={};
    for(const [asset,amount] of Object.entries(rawFunding["amounts"])){
      if(!/^[A-Z0-9]{1,16}$/.test(asset)||!decimal(amount))return null;
      amounts[asset]=amount;
    }
    funding={entries:rawFunding["entries"],amounts};
  }
  return {instrument:expectedInstrument,observedAt:input["observedAt"],
    positions,conditional,funding};
}

export function helixEvidenceAge(state:HelixAccountEvidence|null, now=Date.now()):
  "unavailable"|"recent"|"stale"{
  if(!state)return "unavailable";
  return now-state.observedAt>=120_000?"stale":"recent";
}
