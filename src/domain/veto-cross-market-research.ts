import type {WorldModel} from "./veto-financial-world";

/** Reconcile the existing cross_market.py result with the public WorldModel.
 * This is not a new correlation engine; the Python server must replay-verify
 * the underlying bars before supplying its projection. No causal attribution,
 * independent directional vote, or private portfolio analysis.
 */
type Window={hours:24|48;samples:number;startMs:number;endMs:number;correlation:number|null;leftReturnPct:number;rightReturnPct:number;relativeReturnPp:number;directionAgreement:number};
type Link={leftId:string;rightId:string;leftReceiptId:string;rightReceiptId:string;availableMs:number;windows:Window[]};
export type CrossMarketResearch={version:"cross-market-research-v1";state:"OBSERVED"|"PARTIAL"|"UNAVAILABLE";reason:string;
 cutoffMs:number|null;anchorId:string|null;links:Link[];missingPeers:string[];causalAttribution:false;directionalVote:false;authorizesTrade:false};
const hour=3600000;
const symbols=["BTCUSDT","ETHUSDT","SOLUSDT"];
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const rec=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const pilotId=(s:string)=>"spot:binance_us:"+s;
function parseWindow(raw:unknown,hours:24|48,end:number):Window|null{
 const w=rec(raw);
 if(!w||w["hours"]!==hours||w["samples"]!==hours||w["start_ms"]!==end-hours*hour||w["end_ms"]!==end)return null;
 const a=w["left_return_pct"],b=w["right_return_pct"],delta=w["relative_return_pp"],r=w["correlation"],agreement=w["direction_agreement"];
 if(!finite(a)||a<=-100||!finite(b)||b<=-100||!finite(delta)||Math.abs(a-b-delta)>1e-7*Math.max(1,Math.abs(delta))||
  (r!==null&&(!finite(r)||Math.abs(r)>1))||!finite(agreement)||agreement<0||agreement>1||
  Math.abs(agreement*hours-Math.round(agreement*hours))>1e-8)return null;
 return {hours,samples:hours,startMs:end-hours*hour,endMs:end,correlation:r,leftReturnPct:a,rightReturnPct:b,relativeReturnPp:delta,directionAgreement:agreement};
}
export function researchCrossMarket(world:WorldModel,raw:unknown):CrossMarketResearch{
 const valid=world?.version==="financial-world-v1"&&world.causalAttribution===false&&world.authorizesTrade===false&&stamp(world.cutoffMs)&&Array.isArray(world.instruments)&&world.instruments.length<=256;
 const blank:CrossMarketResearch={version:"cross-market-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",
  cutoffMs:valid?world.cutoffMs:null,anchorId:null,links:[],missingPeers:[],causalAttribution:false,directionalVote:false,authorizesTrade:false};
 if(!valid)return blank;
 const x=rec(raw),anchor=x?.["anchor"],end=x?.["observed_ms"],cutoff=world.cutoffMs;
 if(!x||x["version"]!=="cross-market-v1"||typeof anchor!=="string"||!symbols.includes(anchor)||
  x["venue"]!=="binance_us"||x["market_type"]!=="spot"||x["quote"]!=="USDT"||x["timeframe"]!=="1h"||
  x["as_of_ms"]!==cutoff||!stamp(end)||end%hour!==0||cutoff<end||cutoff-end>=2*hour||
  x["decision"]!=="WAIT"||x["causal_attribution"]!==false||x["used_for_hypothesis"]!==false||x["grants_execution_authority"]!==false||
  !Array.isArray(x["pairs"])||x["pairs"].length>2)return {...blank,reason:"INVALID_PROJECTION"};
 const peers=symbols.filter(s=>s!==anchor),anchorId=pilotId(anchor);
 const base={...blank,anchorId,missingPeers:peers.map(pilotId)};
 const admitted=(symbol:string)=>{
  const matches=world.instruments.filter(i=>i.id===pilotId(symbol));
  if(matches.length!==1)return null;
  const i=matches[0]!,o=i.observation;
  return i.kind==="crypto_spot"&&i.symbol===symbol.slice(0,-4)&&i.venue==="Binance.US Spot"&&i.currency==="USDT"&&i.state==="OBSERVED"&&o&&
   o.instrumentId===i.id&&o.source==="binance_us_spot_klines"&&o.observationKind==="CLOSED_BAR"&&o.interval==="1h"&&
   hash(o.evidenceId)&&o.observedMs===end&&stamp(o.availableMs)&&o.availableMs>=end&&o.availableMs<=cutoff?o:null;
 };
 const left=admitted(anchor);
 if(!left)return {...base,reason:"MISSING_ANCHOR"};
 const pairs=x["pairs"].map(rec);
 const links:Link[]=[];
 for(const peer of peers){
  const candidates=pairs.filter(p=>p?.["right"]===peer);
  if(candidates.length!==1)continue;
  const p=candidates[0]!,right=admitted(peer);
  if(!right||left.evidenceId===right.evidenceId||p["left"]!==anchor||
   p["left_evidence_id"]!==left.evidenceId||p["right_evidence_id"]!==right.evidenceId||
   p["left_available_ms"]!==left.availableMs||p["right_available_ms"]!==right.availableMs||
   !Array.isArray(p["windows"])||p["windows"].length!==2)continue;
  const w24=parseWindow(p["windows"][0],24,end),w48=parseWindow(p["windows"][1],48,end);
  if(!w24||!w48)continue;
  links.push({leftId:anchorId,rightId:pilotId(peer),leftReceiptId:left.evidenceId,rightReceiptId:right.evidenceId,
   availableMs:Math.max(left.availableMs,right.availableMs),windows:[w24,w48]});
 }
 return {...base,state:links.length===2?"OBSERVED":links.length?"PARTIAL":"UNAVAILABLE",
  reason:links.length===2?"NONE":links.length?"INCOMPLETE_PEER_EVIDENCE":"NO_SYNCHRONIZED_EVIDENCE",
  links,missingPeers:base.missingPeers.filter(id=>!links.some(l=>l.rightId===id))};
}
