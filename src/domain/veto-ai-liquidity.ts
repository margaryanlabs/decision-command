export type LiquidityRow={side:"BUY"|"SELL";target:number;observed:number;complete:boolean;average:number|null;deviation:number|null};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const dec=(x:unknown):number|null=>typeof x==="string"&&x.length<=96&&/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d{1,3})?$/.test(x)&&Number.isFinite(Number(x))?Number(x):null;
const near=(a:number,b:number)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
// Call only after the parent depth receipt has passed scope, authority and expiry checks.
export function liquidityRows(input:unknown,symbol:string,id:string,midInput:unknown,spread:number):LiquidityRow[]{
  const p=obj(input),scope=obj(p?.['scope']),mid=dec(midInput);
  if(!p||!scope||p['version']!=="liquidity-walk-v1"||p['evidence_id']!==id||!/^[a-f0-9]{64}$/.test(id)||scope['instrument']!==symbol||scope['venue']!=="binance_us"||scope['market']!=="spot"||scope['quote']!=="USDT"||p['snapshot_only']!==true||p['fees_included']!==false||p['grants_execution_authority']!==false||p['used_for_hypothesis']!==false||p['decision']!=="WAIT"||mid===null||mid<=0||!Number.isFinite(spread)||spread<=0||!Array.isArray(p['rows'])||p['rows'].length!==6)return [];
  const out:LiquidityRow[]=[];
  for(const side of ["BUY","SELL"] as const){
    let priorObserved=0,priorDeviation=0,partial=false;
    for(const target of [100,1000,10000]){
      const matches=p['rows'].filter(x=>obj(x)?.['side']===side&&obj(x)?.['target_quote_usdt']===target);
      const r=matches.length===1?obj(matches[0]):null;
      if(!r||typeof r['complete']!=="boolean")return [];
      const observed=dec(r['observed_quote_usdt']),average=dec(r['average_price']),deviation=dec(r['mid_deviation_bps']);
      if(observed===null||observed<=0||observed>target||observed<priorObserved)return [];
      if(r['complete']){
        if(partial||observed!==target||average===null||average<=0||deviation===null||deviation<0||!near(deviation,(side==="BUY"?average-mid:mid-average)/mid*10000)||deviation+1e-8<spread/2||deviation+1e-8<priorDeviation)return [];
        priorDeviation=deviation;
      }else{
        if(observed>=target||r['average_price']!==null||r['mid_deviation_bps']!==null||(partial&&!near(observed,priorObserved)))return [];
        partial=true;
      }
      priorObserved=observed;
      out.push({side,target,observed,complete:r['complete'],average,deviation});
    }
  }
  return out;
}
