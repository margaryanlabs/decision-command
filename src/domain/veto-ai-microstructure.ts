import {derivativesDelta,type DerivativesDelta} from "./veto-ai-derivatives.ts";
import {liquidityRows,type LiquidityRow} from "./veto-ai-liquidity.ts";
export type MicroBand={bps:number;bid:string;ask:string;imbalance:number|null;covered:boolean};
export type MicroRow={source:string;value:number;captured:number;origin:number;id:string;bands:MicroBand[];liquidity:LiquidityRow[];derivatives:DerivativesDelta|null};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const stamp=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const decimal=(x:unknown):number|null=>typeof x==="string"&&x.length<=96&&/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d{1,3})?$/.test(x)&&Number.isFinite(Number(x))?Number(x):null;
const sources=[["depth","binance_us","spot","spread_bps",15000],["open_interest","binance","usdm_perpetual","reported_open_interest",60000],["funding","binance","usdm_perpetual","settled_funding_pct",86400000]] as const;
export function microstructureRows(input:unknown,symbol:string,now:number):MicroRow[]{
  const c=obj(input),facts=obj(c?.['facts']),rows:MicroRow[]=[];
  if(!stamp(now)||!c||!facts||c['version']!=="microstructure-context-v1"||c['symbol']!==symbol||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||c['decision']!=="WAIT"||c['grants_execution_authority']!==false||c['used_for_hypothesis']!==false||c['snapshot_only']!==true||c['risk_firewall_status']!=="NOT_EVALUATED")return rows;
  for(const [source,venue,market,key,ttl] of sources){
    const r=obj(facts[source]),s=obj(r?.['scope']),f=obj(r?.['facts']);
    if(!r||!s||!f||r['source']!==source||s['instrument']!==symbol||s['venue']!==venue||s['market']!==market||s['quote']!=="USDT"||r['decision']!=="WAIT"||r['grants_execution_authority']!==false)continue;
    const requested=r['requested_ms'],captured=r['captured_ms'],origin=source==="depth"?requested:r['provider_time_ms'],id=r['evidence_id'],value=decimal(f[key]);
    if(!stamp(requested)||!stamp(captured)||!stamp(origin)||requested>captured||captured-requested>10000||origin>captured||captured>now||r['valid_until_ms']!==origin+ttl||now>origin+ttl||typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id)||value===null||(source!=="funding"&&value<0)||(source==="funding"&&Math.abs(value)>100))continue;
    const bands:MicroBand[]=[];
    if(source==="depth"&&Array.isArray(f['bands']))for(const bps of [10,50,100]){
      const matches=f['bands'].filter(x=>obj(x)?.['bps']===bps);
      const b=matches.length===1?obj(matches[0]):null;
      if(!b)continue;
      const bid=decimal(b['bid_usdt_observed']),ask=decimal(b['ask_usdt_observed']),covered=b['boundary_reached_both_sides'];
      if(bid===null||ask===null||bid<0||ask<0||typeof covered!=="boolean")continue;
      const imbalance=decimal(b['imbalance']);
      if(covered?(imbalance===null||Math.abs(imbalance)>1||bid+ask<=0||Math.abs(imbalance-(bid-ask)/(bid+ask))>1e-9):b['imbalance']!==null)continue;
      bands.push({bps,bid:String(b['bid_usdt_observed']),ask:String(b['ask_usdt_observed']),covered,imbalance:covered?imbalance:null});
    }
    rows.push({source,value,captured,origin,id,bands,liquidity:source==="depth"?liquidityRows(r['liquidity'],symbol,id,f['mid'],value):[],derivatives:derivativesDelta(r['derivatives_delta'],source,symbol,id,origin,value)});
  }
  return rows;
}
