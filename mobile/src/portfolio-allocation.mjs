// Allocation-only view: use the existing scenario engine with zero shock as a
// neutral arithmetic input, not a forecast or an additional market observation.
const amount=s=>typeof s==='string'&&s.length<=128&&(s.trim()===''||/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim()))&&Number.isFinite(Number(s))&&Number(s)>=0;
export function allocationPositions(rows,resolve){
 if(!Array.isArray(rows)||!rows.length||rows.length>7||typeof resolve!=='function')return null;
 const ids=new Set(),symbols=new Set(),positions=[];
 for(const r of rows){
  if(!r||typeof r.symbol!=='string'||symbols.has(r.symbol)||!amount(r.baseUsd)||!amount(r.proposedUsd)||(!r.baseUsd.trim()&&!r.proposedUsd.trim()))return null;
  const id=resolve(r.symbol);if(typeof id!=='string'||!id||ids.has(id))return null;
  symbols.add(r.symbol);ids.add(id);
  positions.push({instrumentId:id,baseUsd:Number(r.baseUsd),proposedUsd:Number(r.proposedUsd),shockPct:0});
 }
 return positions;
}
export function allocationView(rows,resolve,engine){
 if(typeof engine!=='function')return null;
 const positions=allocationPositions(rows,resolve);if(!positions)return null;
 const result=engine(positions);if(!result)return null;
 function side(model,key){
  if(!model)return null;
  const capital=positions.reduce((sum,p)=>sum+p[key],0);
  if(!Number.isFinite(capital)||capital<=0||model.total!==capital)return null;
  if(!Number.isFinite(model.total)||model.total<=0||!Array.isArray(model.weights)||model.weights.length!==positions.length||model.weights.some(w=>!Number.isFinite(w)||w<0||w>100)||Math.abs(model.weights.reduce((a,b)=>a+b,0)-100)>1e-8)return null;
  if(model.weights.some((w,i)=>Math.abs(w-positions[i][key]/capital*100)>1e-8))return null;
  const hhi=model.weights.reduce((sum,w)=>sum+(w/100)**2,0);
  if(!Number.isFinite(hhi)||hhi<=0)return null;
  return {total:model.total,hhi,effectivePositions:1/hhi,largestWeight:Math.max(...model.weights),positions:positions.map((p,i)=>({symbol:rows[i].symbol,weight:model.weights[i],amount:p[key]})).sort((a,b)=>b.weight-a.weight||a.symbol.localeCompare(b.symbol))};
 }
 return {base:side(result.base,'baseUsd'),proposed:side(result.proposed,'proposedUsd')};
}
