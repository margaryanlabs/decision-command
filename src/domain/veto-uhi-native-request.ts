/** Exact consumer request boundary. No actor, model, provider, budget or export grant. */
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const keys=["question","intent","symbol","locale","conversation_id","request_id","consent_to_store"];
export function validUnifiedNativeRequest(input:unknown):boolean{
 if(!input||typeof input!=="object"||Array.isArray(input))return false;
 const f=input as Record<string,unknown>;
 if(Object.keys(f).some(k=>!keys.includes(k))||!Object.hasOwn(f,"question"))return false;
 if(typeof f["question"]!=="string"||!f["question"].trim()||Array.from(f["question"]).length>1600)return false;
 if(Object.hasOwn(f,"intent")&&!(["auto","general","financial"] as unknown[]).includes(f["intent"]))return false;
 if(Object.hasOwn(f,"locale")&&f["locale"]!=="ru"&&f["locale"]!=="en")return false;
 if(Object.hasOwn(f,"symbol")&&f["symbol"]!==null&&(typeof f["symbol"]!=="string"||!f["symbol"].trim()||f["symbol"]!==f["symbol"].trim()||Array.from(f["symbol"]).length>80))return false;
 if(Object.hasOwn(f,"consent_to_store")&&typeof f["consent_to_store"]!=="boolean")return false;
 if(Object.hasOwn(f,"conversation_id")&&f["conversation_id"]!==null&&!uuid(f["conversation_id"]))return false;
 if(Object.hasOwn(f,"request_id")&&f["request_id"]!==null&&!uuid(f["request_id"]))return false;
 if(f["consent_to_store"]===true)return uuid(f["conversation_id"])&&uuid(f["request_id"]);
 return f["request_id"]===undefined||f["request_id"]===null;
}
