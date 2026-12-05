// Offline reference journal; NOT the PostgreSQL V14 chain format.
import {createHash} from "node:crypto";
import {stopAmendOracle} from "../q047c/transaction-oracle.mjs";
const MAX=256, hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const deny=(reason,extra={})=>({status:"WAIT",reason,...extra,sourceAuthenticated:false,databaseCommitted:false,paperAuthorized:false,liveAuthorized:false});
export function canonical(value){
 let nodes=0;
 function visit(v,depth){
  if(++nodes>50000||depth>16)throw Error("JSON_LIMIT");
  if(v===null||typeof v==="boolean")return JSON.stringify(v);
  if(typeof v==="number"&&Number.isFinite(v))return JSON.stringify(v);
  if(typeof v==="string"&&v.length<=4096)return JSON.stringify(v);
  if(!v||typeof v!=="object")throw Error("INVALID_JSON");
  if(Array.isArray(v)){
   if(v.length>MAX||Reflect.ownKeys(v).length!==v.length+1)throw Error("INVALID_ARRAY");
   return "["+Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d||!("value" in d))throw Error("SPARSE_ARRAY");return visit(d.value,depth+1);}).join(",")+"]";
  }
  if(![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error("NONPLAIN_JSON");
  const keys=Reflect.ownKeys(v);
  if(keys.length>128||keys.some(k=>typeof k!=="string"||["__proto__","constructor","prototype"].includes(k)))throw Error("INVALID_KEY");
  return "{"+keys.sort().map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d.enumerable||!("value" in d))throw Error("INVALID_PROPERTY");return JSON.stringify(k)+":"+visit(d.value,depth+1);}).join(",")+"}";
 }
 const s=visit(value,0);if(s.length>2000000)throw Error("JSON_SIZE");return s;
}
const copy=x=>JSON.parse(canonical(x));
export const digest=(domain,value)=>createHash("sha256").update("HELIX_Q047D:"+domain+":"+canonical(value),"utf8").digest("hex");
const same=(a,b)=>canonical(a)===canonical(b);
function genesisShape(g){
 return g&&g.run?.ownerId===g.budget?.ownerId&&id(g.run?.ownerId)&&id(g.run?.runId)&&id(g.run?.open?.decisionId)&&g.run?.symbol==="BTC"&&g.run.status==="RUNNING"&&Number.isSafeInteger(g.run.sequence)&&g.run.sequence>=0&&Number.isSafeInteger(g.budget.revision)&&g.budget.revision>=0&&Array.isArray(g.budget.reservations)&&g.budget.reservations.some(r=>r?.runId===g.run.runId&&r.ownerId===g.run.ownerId&&r.decisionId===g.run.open.decisionId)&&g.lastAmendAt===0;
}
export function createJournal(run,budget){
 try{const genesis=copy({run,budget,lastAmendAt:0});if(!genesisShape(genesis))return deny("GENESIS_VETO");const anchor=digest("GENESIS",genesis);return deny("OFFLINE_GENESIS",{journal:{genesis,anchor,events:[],head:{hash:anchor,state:copy(genesis)}}});}catch{return deny("INVALID_JSON");}
}
function transition(state,command){
 if(!command||!id(command.requestId)||command.kind!=="STOP_AMEND"||!command.request||!command.quote||!Number.isSafeInteger(command.now))return {reason:"COMMAND_VETO"};
 if(command.quote.at<=state.lastAmendAt)return {reason:"AMEND_CLOCK_REPLAY"};
 const r=stopAmendOracle(state.budget,state.run,command.request,command.quote,command.now);
 if(r.reason!=="HYPOTHETICAL_STOP_AMENDMENT_ONLY")return {reason:r.reason};
 return {reason:"OK",state:{run:{...state.run,sequence:r.nextSequence,open:{...state.run.open,stop:r.amendment.newStop}},budget:{...state.budget,revision:r.nextRevision},lastAmendAt:command.quote.at}};
}
function makeEvent(prev,ordinal,command,state){
 const body={ordinal,previousHash:prev,command:copy(command),commandHash:digest("COMMAND",command),stateAfter:copy(state)};
 return {...body,eventHash:digest("EVENT",body)};
}
export function recover(journal,expectedAnchor,expectedHead){
 try{
  const j=copy(journal);
  if(!hex(expectedAnchor)||!hex(expectedHead)||!genesisShape(j.genesis)||j.anchor!==expectedAnchor||digest("GENESIS",j.genesis)!==expectedAnchor||!Array.isArray(j.events)||j.events.length>MAX)return deny("ANCHOR_OR_SHAPE_VETO");
  let state=j.genesis,prev=j.anchor;const ids=new Set();
  for(let i=0;i<j.events.length;i++){
   const e=j.events[i];
   if(!e||ids.has(e.command?.requestId))return deny("JOURNAL_DUPLICATE_ID",{ordinal:i+1});
   const next=transition(state,e.command);if(next.reason!=="OK")return deny("JOURNAL_TRANSITION_VETO",{ordinal:i+1,detail:next.reason});
   const expected=makeEvent(prev,i+1,e.command,next.state);
   if(!same(e,expected))return deny("JOURNAL_EVENT_MISMATCH",{ordinal:i+1});
   ids.add(e.command.requestId);state=next.state;prev=expected.eventHash;
  }
  if(j.head?.hash!==prev||!same(j.head.state,state))return deny("RUN_HEAD_MISMATCH");
  if(prev!==expectedHead)return deny("EXPECTED_HEAD_MISMATCH");
  return deny("STRUCTURAL_RECOVERY_ONLY",{journal:j,checked:j.events.length});
 }catch{return deny("INVALID_JOURNAL_JSON");}
}
export function append(journal,command,expectedAnchor,expectedHead){
 const verified=recover(journal,expectedAnchor,expectedHead);
 if(verified.reason!=="STRUCTURAL_RECOVERY_ONLY")return verified;
 try{
  const j=verified.journal,c=copy(command);
  if(!id(c?.requestId))return deny("COMMAND_VETO");
  const prior=j.events.find(e=>e.command.requestId===c.requestId);
  if(prior)return same(prior.command,c)?deny("EXACT_DUPLICATE",{eventHash:prior.eventHash,journal:j}):deny("REQUEST_ID_CONFLICT");
  if(j.events.length>=MAX)return deny("JOURNAL_CAP");
  const next=transition(j.head.state,c);if(next.reason!=="OK")return deny(next.reason);
  const event=makeEvent(j.head.hash,j.events.length+1,c,next.state);
  return deny("HYPOTHETICAL_ATOMIC_APPEND",{eventHash:event.eventHash,journal:{...j,events:[...j.events,event],head:{hash:event.eventHash,state:copy(next.state)}}});
 }catch{return deny("INVALID_COMMAND_JSON");}
}
