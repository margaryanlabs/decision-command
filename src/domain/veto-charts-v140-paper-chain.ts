/** Parse the exact read-only server projection; never synthesize a fill or outcome. */
export type PaperChainRecord={
  decision_id:string;paper_run_id:string;slot:string;
  decision:"BUY"|"CLOSE"|"HALT";market_price:number;observed_at:string;recorded_at:string;
  execution_id:string|null;execution:"BUY"|"CLOSE"|null;
  execution_recorded_at:string|null;modeled_price:number|null;fee_usd:number|null;
  outcome_id:string|null;realized_pnl_usd:number|null;
  state:"OPEN_NO_REALIZED_OUTCOME"|"CLOSED_MODELED_OUTCOME"|"JOIN_MISSING_OR_MISMATCH";
  audit_record_status:"V117_AUDIT_RECORDS_PRESENT"|"PRE_V117_OR_AUDIT_UNAVAILABLE";
  decision_audit_hash:string|null;execution_audit_hash:string|null;
};
export type PaperDecisionChain={
  kind:"VETO_CHARTS_PAPER_CHAIN_V140";
  paper_run_id:string;symbol:string;strategy:string;public_observer:boolean;
  has_chart_scenario_link:false;historical_backfill_performed:false;authorizes_real_trade:false;
  records:PaperChainRecord[];record_count:number;
};
const isObj=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==="string"&&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const hash=(v:unknown)=>v===null||(typeof v==="string"&&/^[a-f0-9]{64}$/.test(v));
const numberOrNull=(v:unknown)=>v===null||(typeof v==="number"&&Number.isFinite(v));
const time=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const strOrNull=(v:unknown)=>v===null||typeof v==="string";
export function parseV140PaperDecisionChain(raw:unknown,expectedId:string,
  publicObserver:boolean):PaperDecisionChain|null{
  if(!isObj(raw)||raw["kind"]!=="VETO_CHARTS_PAPER_CHAIN_V140"||
    raw["paper_run_id"]!==expectedId||raw["public_observer"]!==publicObserver||
    raw["has_chart_scenario_link"]!==false||
    raw["historical_backfill_performed"]!==false||
    raw["authorizes_real_trade"]!==false||
    typeof raw["symbol"]!=="string"||!["BTC","ETH","SOL"].includes(raw["symbol"])||
    typeof raw["strategy"]!=="string"||!Array.isArray(raw["records"])||
    raw["records"].length>40||raw["record_count"]!==raw["records"].length)return null;
  const records:PaperChainRecord[]=[];
  for(const item of raw["records"]){
    if(!isObj(item)||item["paper_run_id"]!==expectedId||
      !uuid(item["paper_run_id"])||typeof item["decision_id"]!=="string"||
      !item["decision_id"].startsWith(expectedId+"/")||
      !time(item["slot"])||!time(item["observed_at"])||!time(item["recorded_at"])||
      (item["decision"]!=="BUY"&&item["decision"]!=="CLOSE"&&item["decision"]!=="HALT")||
      typeof item["market_price"]!=="number"||!Number.isFinite(item["market_price"])||item["market_price"]<=0||
      (item["execution_id"]!==null&&!uuid(item["execution_id"]))||
      (item["execution"]!==null&&item["execution"]!=="BUY"&&item["execution"]!=="CLOSE")||
      !strOrNull(item["execution_recorded_at"])||
      (item["execution_recorded_at"]!==null&&!time(item["execution_recorded_at"]))||
      !numberOrNull(item["modeled_price"])||!numberOrNull(item["fee_usd"])||
      !numberOrNull(item["realized_pnl_usd"])||
      (item["outcome_id"]!==null&&!uuid(item["outcome_id"]))||
      !hash(item["decision_audit_hash"])||!hash(item["execution_audit_hash"])||
      !["V117_AUDIT_RECORDS_PRESENT","PRE_V117_OR_AUDIT_UNAVAILABLE"].includes(
        item["audit_record_status"] as string)||
      !["OPEN_NO_REALIZED_OUTCOME","CLOSED_MODELED_OUTCOME","JOIN_MISSING_OR_MISMATCH"].includes(
        item["state"] as string))return null;
    if(item["audit_record_status"]==="V117_AUDIT_RECORDS_PRESENT"&&
      (item["decision_audit_hash"]===null||item["execution_audit_hash"]===null))return null;
    // The only permitted HALT event is an explicitly flagged historic
    // execution/tick contradiction, not a synthetic BUY or realized outcome.
    if(item["decision"]==="HALT"&&
      (item["state"]!=="JOIN_MISSING_OR_MISMATCH"||
       item["execution_id"]===null||item["execution"]===null))return null;
    if(item["state"]==="OPEN_NO_REALIZED_OUTCOME"&&
      (item["decision"]!=="BUY"||item["execution"]!=="BUY"||item["execution_id"]===null||
      item["outcome_id"]!==null||item["realized_pnl_usd"]!==null))return null;
    if(item["state"]==="CLOSED_MODELED_OUTCOME"&&
      (item["decision"]!=="CLOSE"||item["execution"]!=="CLOSE"||
        !uuid(item["outcome_id"])||item["outcome_id"]!==item["execution_id"]||
        typeof item["realized_pnl_usd"]!=="number"))return null;
    if(item["state"]==="JOIN_MISSING_OR_MISMATCH"&&
      (item["outcome_id"]!==null||item["realized_pnl_usd"]!==null))return null;
    records.push(item as PaperChainRecord);
  }
  return {
    kind:"VETO_CHARTS_PAPER_CHAIN_V140",
    paper_run_id:raw["paper_run_id"] as string,
    symbol:raw["symbol"] as string,
    strategy:raw["strategy"] as string,
    public_observer:raw["public_observer"] as boolean,
    has_chart_scenario_link:false,historical_backfill_performed:false,
    authorizes_real_trade:false,
    records,record_count:records.length,
  };
}
