/** Parse the untrusted outer envelope before any private route or evidence lookup. */
const ACTIONS = {
  ask: "/v1/copilot",
  queue: "/v1/research/jobs",
  council: "/v1/global-council",
  council_history: "/v1/council-history",
  sentinel_create: "/v1/sentinel/create",
  sentinel_cancel: "/v1/sentinel/cancel",
  contextual_ask: "/v1/contextual-agent",
  personal_memory_review: "/v1/contextual-agent",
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
