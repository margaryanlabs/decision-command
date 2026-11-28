export type DerivativesDelta={previous:number;current:number;change:number;changePct:number|null;previousMs:number;currentMs:number;previousId:string;unit:"quantity"|"bps"};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const dec=(x:unknown):number|null=>typeof x==="string"&&x.length<=96&&/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d{1,3})?$/.test(x)&&Number.isFinite(Number(x))?Number(x):null;
const stamp=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const identity=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const near=(a:number,b:number)=>Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1e-12,Math.abs(a),Math.abs(b));
// Parent snapshot must already have passed its own scope, authority and expiry checks.
export function derivativesDelta(input:unknown,source:string,symbol:string,id:string,origin:number,value:number):DerivativesDelta|null{
  const p=obj(input),s=obj(p?.['scope']),m=obj(p?.['metrics']),prior=p?.['previous_provider_ms'],priorId=p?.['previous_evidence_id'];
  if((source!=="open_interest"&&source!=="funding")||!p||!s||!m||p['version']!=="derivatives-delta-v1"||p['source']!==source||s['instrument']!==symbol||s['venue']!=="binance"||s['market']!=="usdm_perpetual"||s['quote']!=="USDT"||!identity(id)||!identity(priorId)||priorId===id||p['current_evidence_id']!==id||!stamp(prior)||!stamp(origin)||p['current_provider_ms']!==origin||p['elapsed_ms']!==origin-prior||origin-prior<=0||origin-prior>(source==="open_interest"?3600000:172800000)||p['positioning_inference']!==false||p['used_for_hypothesis']!==false||p['grants_execution_authority']!==false||p['decision']!=="WAIT"||!Number.isFinite(value))return null;
  const oi=source==="open_interest",a=dec(m[oi?"previous_quantity":"previous_settled_rate"]),b=dec(m[oi?"current_quantity":"current_settled_rate"]),change=dec(m[oi?"change_quantity":"change_bps"]);
  if(a===null||b===null||change===null||!near(oi?b:b*100,value)||!near(change,(b-a)*(oi?1:10000)))return null;
  let changePct:number|null=null;
  if(oi){
    if(a<0||b<0||m['unit']!=="PROVIDER_REPORTED_QUANTITY")return null;
    if(a===0){if(m['change_pct']!==null)return null;}
    else{changePct=dec(m['change_pct']);if(changePct===null||!near(changePct,(b-a)/a*100))return null;}
  }else if(Math.abs(a)>1||Math.abs(b)>1)return null;
  return {previous:oi?a:a*100,current:oi?b:b*100,change,changePct,previousMs:prior,currentMs:origin,previousId:priorId,unit:oi?"quantity":"bps"};
}
