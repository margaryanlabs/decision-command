// COP-006A: local UI navigation only; approval is not execution authority.
export function parseCopilotAction(value){
 if(!value||typeof value!=="object")return null;
 // Snapshot only own enumerable data fields. Accessors, hidden fields and
 // symbols are not part of the serialized action contract.
 try{
  const proto=Object.getPrototypeOf(value);
  if(proto!==Object.prototype&&proto!==null)return null;
  const descriptors=Object.getOwnPropertyDescriptors(value), snapshot=Object.create(null);
  for(const key of Reflect.ownKeys(descriptors)){
   const d=descriptors[key];
   if(typeof key!=="string"||!d.enumerable||!Object.hasOwn(d,"value"))return null;
   snapshot[key]=d.value;
  }
  value=snapshot;
 }catch{return null;}
 const exact=(keys)=>Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
 const id=s=>typeof s==="string"&&s.length>0&&s.length<=256&&!/[\u0000-\u001f\u007f]/.test(s);
 const contextKey=value.contextKey;
 if(typeof contextKey!=="string"||!contextKey.length||contextKey.length>2048)return null;
 switch(value.type){
 case "highlight":return exact(["type","objectId","contextKey"])&&id(value.objectId)?Object.freeze({type:"highlight",objectId:value.objectId,contextKey}):null;
 case "replay":return exact(["type","time","contextKey"])&&Number.isSafeInteger(value.time)&&value.time>=1e12&&value.time<=4102444800000?Object.freeze({type:"replay",time:value.time,contextKey}):null;
 case "event_study":return exact(["type","objectId","phase","contextKey"])&&id(value.objectId)&&["before","at"].includes(value.phase)?Object.freeze({type:"event_study",objectId:value.objectId,phase:value.phase,contextKey}):null;
 case "layers":return exact(["type","layer","enabled","contextKey"])&&["levels","ema","fibonacci","pivots","trendlines","structure"].includes(value.layer)&&typeof value.enabled==="boolean"?Object.freeze({type:"layers",layer:value.layer,enabled:value.enabled,contextKey}):null;
 default:return null;
 }
}
export function createCopilotActionApproval(){
 let pending=null, generation=0;
 const reset=()=>{pending=null;return ++generation;};
 const valid=(validate,action)=>{
  try{return typeof validate==="function"&&validate(action)===true;}catch{return false;}
 };
 return Object.freeze({
  propose(raw,contextKey,validate){
   const revision=reset();
   const action=parseCopilotAction(raw);
   if(!action||action.contextKey!==contextKey||revision!==generation||!valid(validate,action)||revision!==generation)return null;
   pending=Object.freeze({action});return pending;
  },
  cancel(){reset();},
  accept(ticket,contextKey,validate){
   if(!pending||ticket!==pending)return null;
   const action=pending.action, revision=reset();
   return action.contextKey===contextKey&&valid(validate,action)&&revision===generation?action:null;
  }
 });
}
