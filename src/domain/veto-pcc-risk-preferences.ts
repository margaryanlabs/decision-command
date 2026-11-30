export const riskLimitFields=["positionLimitPct","dailyLimitPct","drawdownLimitPct","concentrationLimitPct","grossLimitMultiple"] as const;
export type RiskLimitField=typeof riskLimitFields[number];
export type RiskPreferences=Record<RiskLimitField,number>;
export type RiskPreferenceSnapshot={revision:string;limits:RiskPreferences};
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
export function parseRiskPreferences(raw:unknown):RiskPreferences|null{
 if(!record(raw)||Object.keys(raw).length!==5)return null;
 const limits={} as RiskPreferences;
 for(const k of riskLimitFields){
  const v=raw[k],max=k==="grossLimitMultiple"?125:k==="concentrationLimitPct"?1000:100;
  if(typeof v!=="number"||!Number.isFinite(v)||v<.01||v>max)return null;
  limits[k]=v;
 }
 return limits;
}
export function riskPreferencesFromFields(values:Record<string,string>):RiskPreferences|null{
 const raw:Record<string,number>={};
 for(const k of riskLimitFields){
  const s=values[k];
  if(typeof s!=="string"||!/^\d+(?:\.\d{1,9})?$/.test(s.trim()))return null;
  raw[k]=Number(s);
 }
 return parseRiskPreferences(raw);
}
export function decodeRiskPreferenceSnapshot(raw:unknown,ownerId:string):RiskPreferenceSnapshot|null{
 if(!uuid(ownerId)||!record(raw)||raw["user_id"]!==ownerId||!uuid(raw["revision"]))return null;
 const limits=parseRiskPreferences(raw["limits"]);
 return limits?{revision:raw["revision"],limits}:null;
}
export function riskPreferenceWrite(limits:unknown,ownerId:string,revision:string){
 const validated=parseRiskPreferences(limits);
 return uuid(ownerId)&&uuid(revision)&&validated?{user_id:ownerId,revision,limits:validated}:null;
}
