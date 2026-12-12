export function assessCost(x){
 const result=(reason,extra={})=>({classification:'UNVERIFIED_COST_SCENARIO_ONLY',status:'WAIT',reason,paperAuthorized:false,liveAuthorized:false,probability:null,selectedStrategy:null,...extra});
 const time=v=>Number.isSafeInteger(v)&&v>0,pos=v=>Number.isFinite(v)&&v>0,rate=v=>Number.isFinite(v)&&v>=0&&v<=10000;
 const keys=['entryFeeBps','exitFeeBps','entrySpreadBps','exitSpreadBps','entrySlippageBps','exitSlippageBps','maxFundingBps'];
 if(!x||x.market!=='USD_M_PERPETUAL'||x.grossConvention!=='MID_TO_MID_EXCLUDES_ALL_COSTS'||!time(x.asOf)||!time(x.exitBy)||x.exitBy<=x.asOf||x.exitBy-x.asOf>604800000||!Number.isFinite(x.grossLowerUsd)||!Array.isArray(x.legs)||x.legs.length<1||x.legs.length>2)return result('INVALID_SCENARIO');
 const seen=new Set(),rows=[];
 for(const l of x.legs){
  if(!l||!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(l.symbol)||seen.has(l.symbol)||!['LONG','SHORT'].includes(l.side)||!pos(l.entryNotional)||!pos(l.exitNotionalUpper)||!pos(l.markNotionalUpper)||l.markNotionalUpper<Math.max(l.entryNotional,l.exitNotionalUpper)||!time(l.observedAt)||l.observedAt>x.asOf||x.asOf-l.observedAt>60000||!time(l.fundingCoverageFrom)||!time(l.fundingCoverageThrough)||l.fundingCoverageFrom>x.asOf||l.fundingCoverageThrough<x.exitBy)return result('LEG_OR_COVERAGE_VETO');
  seen.add(l.symbol);
  for(const s of [l.base,l.stress])if(!s||!keys.every(k=>rate(s[k]))||!Number.isSafeInteger(s.maxSettlements)||s.maxSettlements<1||s.maxSettlements>168)return result('MISSING_OR_INVALID_COST');
  if(keys.some(k=>l.stress[k]<l.base[k])||l.stress.maxSettlements<l.base.maxSettlements)return result('STRESS_NOT_DOMINANT');
  const cost=s=>{const a=l.entryNotional,b=l.exitNotionalUpper;const fee=(a*s.entryFeeBps+b*s.exitFeeBps)/10000,spread=(a*s.entrySpreadBps+b*s.exitSpreadBps)/20000,slippage=(a*s.entrySlippageBps+b*s.exitSlippageBps)/10000,funding=l.markNotionalUpper*s.maxFundingBps*s.maxSettlements/10000;return {fee,spread,slippage,funding,total:fee+spread+slippage+funding};};
  rows.push({symbol:l.symbol,entryNotional:l.entryNotional,base:cost(l.base),stress:cost(l.stress)});
 }
 const notional=rows.reduce((s,r)=>s+r.entryNotional,0),aggregate=k=>Object.fromEntries(['fee','spread','slippage','funding','total'].map(c=>[c,rows.reduce((s,r)=>s+r[k][c],0)])),base=aggregate('base'),stress=aggregate('stress'),buffer=notional*5/10000,baseNet=x.grossLowerUsd-base.total,stressNet=x.grossLowerUsd-stress.total-buffer;
 const usdToBps=v=>v/notional*10000;
 if(![notional,buffer,baseNet,stressNet,...Object.values(base),...Object.values(stress),usdToBps(baseNet),usdToBps(stressNet),usdToBps(stress.total+buffer)].every(Number.isFinite)||!pos(notional))return result('NONFINITE_ECONOMICS');
 const clears=baseNet>0&&stressNet>0;
 return result(clears?'SCENARIO_CLEARS_NOT_VALIDATED':'INSUFFICIENT_COST_HEADROOM',{scenarioClears:clears,forecastVerified:false,sourceVerified:false,entryGrossNotional: notional,rows,base,stress,bufferUsd:buffer,baseNetUsd:baseNet,stressNetAfterBufferUsd:stressNet,baseNetBps:usdToBps(baseNet),stressNetAfterBufferBps:usdToBps(stressNet),requiredGrossUsd:stress.total+buffer,requiredGrossBps:usdToBps(stress.total+buffer)});
}
