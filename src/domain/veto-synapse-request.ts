/** Parse the untrusted outer envelope before any private route or evidence lookup. */
import {validUnifiedNativeRequest} from "./veto-uhi-native-request.ts";
const ACTIONS = {
  unified_turn: "/v1/unified-turn",
  groq_dialogue: "/v1/groq-dialogue",
  ask: "/v1/copilot",
  queue: "/v1/research/jobs",
  council: "/v1/global-council",
  council_history: "/v1/council-history",
  sentinel_create: "/v1/sentinel/create",
  sentinel_cancel: "/v1/sentinel/cancel",
  contextual_ask: "/v1/contextual-agent",
  dialogue_list: "/v1/dialogue/list",
  dialogue_read: "/v1/dialogue/read",
  dialogue_ask: "/v1/dialogue/ask",
  dialogue_delete: "/v1/dialogue/delete",
  chart_intelligence: "/v1/chart-intelligence",
  microstructure_refresh: "/v1/microstructure/refresh",
} as const;
type Action = keyof typeof ACTIONS;
type Envelope = {action:Action;path:typeof ACTIONS[Action];fields:Record<string,unknown>};
const record = (v:unknown):v is Record<string,unknown> => v!==null&&typeof v==="object"&&!Array.isArray(v);
export function parseSynapseEnvelope(input:unknown):Envelope|null {
  if(!record(input)||Object.keys(input).length!==2||!Object.hasOwn(input,"action")||!Object.hasOwn(input,"payload"))return null;
  const action=input["action"],fields=input["payload"];
  if(typeof action!=="string"||!Object.hasOwn(ACTIONS,action)||!record(fields))return null;
  const key=action as Action;
  return {action:key,path:ACTIONS[key],fields};
}

// Shared public boundary. Exact payload keys, consent and actor-independent
// identifiers are checked before the private gateway; the Python schema and
// actor-scoped storage remain authoritative.
const dialogueId=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const question=(f:Record<string,unknown>)=>
  (f["symbol"]==="BTCUSDT"||f["symbol"]==="ETHUSDT"||f["symbol"]==="SOLUSDT")&&
  (f["locale"]==="ru"||f["locale"]==="en")&&typeof f["question"]==="string"&&
  f["question"].trim().length>=3&&Array.from(f["question"]).length<=1600;
const exact=(f:Record<string,unknown>,required:string[],optional:string[]=[])=>required.every(k=>Object.hasOwn(f,k))&&Object.keys(f).every(k=>required.includes(k)||optional.includes(k));
export function publicDialogueAdmission(envelope:Envelope):"ALLOW"|"INVALID_REQUEST"|"OPERATOR_REQUIRED"{
 const {action,fields:f}=envelope;
 switch(action){
  case "unified_turn":return validUnifiedNativeRequest(f)?"ALLOW":"INVALID_REQUEST";
  case "groq_dialogue":return exact(f,["question","locale","consent_to_external"])&&typeof f["question"]==="string"&&f["question"].trim().length>0&&Array.from(f["question"]).length<=1000&&(f["locale"]==="ru"||f["locale"]==="en")&&f["consent_to_external"]===true?"ALLOW":"INVALID_REQUEST";
  case "contextual_ask":return exact(f,["symbol","locale","question","external_planner"])&&question(f)&&f["external_planner"]===false?"ALLOW":"INVALID_REQUEST";
  case "dialogue_list":return Object.keys(f).length===0?"ALLOW":"INVALID_REQUEST";
  case "dialogue_read":
  case "dialogue_delete":return exact(f,["conversation_id"])&&dialogueId(f["conversation_id"])?"ALLOW":"INVALID_REQUEST";
  case "dialogue_ask":return exact(f,["conversation_id","request_id","symbol","locale","question","consent_to_store"],["include_previous"])&&
   dialogueId(f["conversation_id"])&&dialogueId(f["request_id"])&&question(f)&&f["consent_to_store"]===true&&
   (!Object.hasOwn(f,"include_previous")||typeof f["include_previous"]==="boolean")?"ALLOW":"INVALID_REQUEST";
  default:return "OPERATOR_REQUIRED";
 }
}

export {planFinancialScope} from "./veto-financial-scope-plan.ts";
