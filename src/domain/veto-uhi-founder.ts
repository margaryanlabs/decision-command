/** Founder reporting: forecasts are not measured revenue or profit. */
const whole=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=1e12;
export function founderAllowed(actor:string,ids:string):boolean{
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 return uuid.test(actor)&&ids.split(",").map(s=>s.trim().toLowerCase()).filter(s=>uuid.test(s)).includes(actor.toLowerCase());
}
export function proScenario(count:number){
 if(!Number.isSafeInteger(count)||count<0||count>10000)throw Error("INVALID_SCENARIO");
 const revenue=count*49000000,external=count*9000000,payment=count*2015000,infra=count*2000000;
 const contribution=revenue-external-payment-infra;
 return {count,revenue,external,payment,infra,contribution,margin:revenue?contribution/revenue:null};
}
export function budgetView(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const r=input as Record<string,unknown>;
 const keys=["enabled","funded","held","spent","protectedReserve","welcomeCap","welcomeCommitted","heldCheck","spentCheck","uncertain"];
 if(Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||typeof r["enabled"]!=="boolean")return null;
 const {funded,held,spent,protectedReserve,welcomeCap,welcomeCommitted,heldCheck,spentCheck,uncertain}=r;
 if(!whole(funded)||!whole(held)||!whole(spent)||!whole(protectedReserve)||!whole(welcomeCap)||!whole(welcomeCommitted)||!whole(heldCheck)||!whole(spentCheck)||!whole(uncertain))return null;
 if(protectedReserve>funded||welcomeCap>funded||welcomeCommitted>welcomeCap||held!==heldCheck||spent!==spentCheck)return null;
 const remaining=Math.max(0,funded-spent-held);
 return {enabled:r["enabled"],funded,held,spent,remaining,overrun:Math.max(0,spent+held-funded),
  unprotected:Math.max(0,remaining-protectedReserve),welcomeRemaining:welcomeCap-welcomeCommitted,uncertain,
  alert:remaining<=5000000?"CRITICAL":remaining<=15000000?"LOW":remaining<=25000000?"WATCH":"NORMAL"};
}
