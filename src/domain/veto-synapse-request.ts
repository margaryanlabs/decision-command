/** Parse the untrusted outer envelope before any private route or evidence lookup. */
const ACTIONS = {
  ask: "/v1/copilot",
  queue: "/v1/research/jobs",
  council: "/v1/global-council",
  council_history: "/v1/council-history",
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
