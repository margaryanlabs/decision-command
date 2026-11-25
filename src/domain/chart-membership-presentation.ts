import {chartLinkForMarketContext} from "./veto-charts-v74-market-links.ts";
export type ChartMembershipDisplay="guest"|"checking"|"unavailable"|"FREE"|"PLUS"|"PRO";
export function chartMembershipDisplay(value:unknown):ChartMembershipDisplay{
 if(!value||typeof value!=="object"||Array.isArray(value))return "unavailable";
 const row=value as Record<string,unknown>;
 if(row["ok"]!==true||row["ready"]!==true)return "unavailable";
 if(row["tier"]==="FREE"&&row["active"]===false)return "FREE";
 if((row["tier"]==="PLUS"||row["tier"]==="PRO")&&row["active"]===true)return row["tier"];
 return "unavailable";
}
export function chartRegistrationHref(symbol:string,interval:string,existingOnly:boolean):string{
 const destination=chartLinkForMarketContext(symbol,interval)??"/veto-charts";
 return (existingOnly?"/login":"/register")+"?returnTo="+encodeURIComponent(destination);
}
export function chartMembershipOffer(state:ChartMembershipDisplay):"register"|"PLUS"|"PRO"|null{
 return state==="guest"?"register":state==="FREE"?"PLUS":state==="PLUS"?"PRO":null;
}
