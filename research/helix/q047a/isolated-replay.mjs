// Isolated Q047A runner; not a Paper Worker or authenticated source adapter.
import {replayPreflight} from "./preflight.mjs";
import {replay} from "../q046a/replay.mjs";
export function isolatedReplay(input,mode,spread){
 const blocked=reason=>({status:"BLOCKED",reason,result:null,sourceAuthenticated:false,paperAuthorized:false,liveAuthorized:false});
 const gate=replayPreflight(input);
 if(gate.status!=="RESEARCH_INPUT_ACCEPTED")return blocked(gate.reason);
 if(!["original","adaptive"].includes(mode)||![null,2,8].includes(spread))return blocked("REPLAY_POLICY_VETO");
 try{
  const result=replay(input,mode,spread);
  if(result.actualFills!==false||result.alphaAuthorized!==false||result.paperAuthorized!==false||result.liveAuthorized!==false||result.mode!==mode||result.spread!==spread||spread===null&&(result.fills.length||result.equity!==10000))return blocked("REPLAY_AUTHORITY_OR_STRICT_VETO");
  return {...blocked("OFFLINE_ONLY"),status:"RESEARCH_RESULT",result};
 }catch{return blocked("REPLAY_FAILED");}
}
