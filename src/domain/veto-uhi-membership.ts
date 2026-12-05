/** Read-only Charts membership projection. This is not an AI entitlement. */
export type ChartsMembershipView =
 | {tier:"FREE";active:false;activeUntil:null;cycle:null;cancelAtPeriodEnd:false}
 | {tier:"PLUS"|"PRO"|"RESEARCH"|"HELIX";active:true;activeUntil:string;cycle:"monthly"|"annual"|"stars"|"legacy";cancelAtPeriodEnd:boolean};
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
export function readChartsMembershipView(input:unknown,now:number):ChartsMembershipView|null{
 if(!Number.isSafeInteger(now)||now<=0||!record(input)||input["ok"]!==true||input["ready"]!==true)return null;
 if(input["tier"]==="FREE"&&input["active"]===false&&input["membership"]===null)
  return {tier:"FREE",active:false,activeUntil:null,cycle:null,cancelAtPeriodEnd:false};
 const tier=input["tier"],m=input["membership"];
 if((tier!=="PLUS"&&tier!=="PRO"&&tier!=="RESEARCH"&&tier!=="HELIX")||input["active"]!==true||!record(m)||m["tier"]!==tier)return null;
 const cycle=m["cycle"],status=m["status"];
 if(cycle!=="monthly"&&cycle!=="annual"&&cycle!=="stars"&&cycle!=="legacy")return null;
 if(cycle==="legacy"?(tier!=="PRO"||status!=="legacy"):(status!=="active"&&status!=="cancel_at_period_end"))return null;
 if(typeof m["activeUntil"]!=="string"||typeof m["activeFrom"]!=="string"||m["activeUntil"].length>40||m["activeFrom"].length>40)return null;
 const until=Date.parse(m["activeUntil"]),from=Date.parse(m["activeFrom"]);
 if(!Number.isFinite(until)||!Number.isFinite(from)||from>now||until<=now||until<=from||m["cancelAtPeriodEnd"]!==(status==="cancel_at_period_end"))return null;
 return {tier,active:true,activeUntil:m["activeUntil"],cycle,cancelAtPeriodEnd:m["cancelAtPeriodEnd"]};
}
export const UHI_PACK_PREVIEW=[[1000,399],[5000,1500],[10000,2900],[25000,6900]] as const;
