import {select} from '../q012e/selector.mjs';
import {executionSensitivity} from '../q014d/sensitivity.mjs';
import {assessCost} from '../q014b/envelope.mjs';
export function integrateResearch(x){
 const out=(reason,details={})=>({classification:'INTEGRATED_UNVERIFIED_RESEARCH_SCENARIO',status:'WAIT',reason,sourceVerified:false,forecastVerified:false,independentValidation:false,scaleTransferVerified:false,paperAuthorized:false,liveAuthorized:false,selectedStrategy:null,probability:null,...details});
 try{
  const clock=t=>Number.isSafeInteger(t)&&t>0,pos=n=>Number.isFinite(n)&&n>0,rate=n=>Number.isFinite(n)&&n>=0&&n<=10000;
  if(!x||!clock(x.asOf)||!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(x.symbol))return out('INVALID_DECISION');
  const {symbol,asOf,feature,risk,book,cost}=x;
  const selection=select(x.sessions,symbol,asOf,feature,risk);
  if(!selection.researchCandidate)return out(selection.reason);
  if(!cost||cost.asOf!==asOf||cost.exitBy!==asOf+6500||!Array.isArray(cost.legs)||cost.legs.length!==1)return out('COST_IDENTITY_OR_HORIZON');
  const l=cost.legs[0],target=l?.entryNotional;
  const direction=Math.sign(feature.flow1sImbalance)*(selection.researchCandidate.hypothesis==='FLOW_ALIGNMENT'?1:-1),side=direction>0?'LONG':'SHORT';
  if(!l||l.symbol!==symbol||l.side!==side||![1000,10000,50000].includes(target))return out('LEG_IDENTITY_OR_SIZE');
  if(!pos(risk.equityUsd)||Math.abs(target/risk.equityUsd-risk.proposedGross)>1e-12||risk.currentGross+target/risk.equityUsd>.25+1e-12)return out('RISK_SIZE_MISMATCH');
  if(!book||book.symbol!==symbol||!clock(book.receivedAt)||book.receivedAt>asOf||asOf-book.receivedAt>250||!clock(book.data?.E)||book.data.E>book.receivedAt||asOf-book.data.E>250||l.observedAt!==book.receivedAt)return out('BOOK_IDENTITY_OR_CLOCK');
  const depth=executionSensitivity(symbol,book.data);
  if(!depth.sweeps)return out('BOOK_VALIDATION_VETO');
  if(Math.abs(depth.spreadBps-feature.spreadBps)>1e-6)return out('FEATURE_BOOK_SPREAD_MISMATCH');
  const sweep=depth.sweeps.find(s=>s.targetMidNotional===target&&s.side===(side==='LONG'?'BUY':'SELL'));
  if(!sweep||sweep.scenarios.some(s=>s.status!=='FULL_DISPLAYED_PROXY'))return out('INSUFFICIENT_STRESS_DEPTH');
  if(!l.base||!l.stress||!rate(l.base.entrySlippageBps)||!rate(l.stress.entrySlippageBps)||l.stress.entrySlippageBps<l.base.entrySlippageBps||l.base.entrySpreadBps!==undefined||l.stress.entrySpreadBps!==undefined)return out('ENTRY_COST_CONVENTION_VETO');
  const scenario=(s,i)=>({...s,entrySpreadBps:depth.spreadBps,entrySlippageBps:s.entrySlippageBps+Math.max(0,sweep.scenarios[i].depthBps)});
  const costs=assessCost({...cost,legs:[{...l,base:scenario(l.base,0),stress:scenario(l.stress,1)}]});
  if(costs.scenarioClears!==true)return out(costs.reason,{costs});
  return out('SCENARIO_CLEARS_INDEPENDENT_VALIDATION_REQUIRED',{researchCandidate:selection.researchCandidate,side,entryDepth:sweep,costs});
 }catch{return out('INTEGRATION_EXCEPTION');}
}
