// Q043B: predecision regime coverage only; no returns or strategy selection.
// Reuses Q040H's 7-day versus preceding 23-day trend comparison and t-3d close cutoff.
export function regimeCoverage(ctx,events){
 const reject=reason=>({status:"REJECTED",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 const D=86400000;
 if(!ctx||ctx.symbol!=="BTCUSDT"||!Number.isSafeInteger(ctx.start)||!Number.isSafeInteger(ctx.end)||ctx.start%D!==0||ctx.end<=ctx.start||!Array.isArray(ctx.klines)||ctx.klines.length!==(ctx.end-ctx.start)/D||ctx.klines.length>10000||!Array.isArray(events)||!events.length||events.length>100000)return reject("INVALID_INPUT");
 const bars=new Map();
 for(let i=0;i<ctx.klines.length;i++){const r=ctx.klines[i];if(!Array.isArray(r)||r[0]!==ctx.start+i*D||r[6]!==r[0]+D-1||typeof r[4]!=="string"||!r[4].trim()||!Number.isFinite(Number(r[4]))||Number(r[4])<=0)return reject("INVALID_BAR");bars.set(r[0],{close:Number(r[4]),closedAt:r[6]});}
 const seen=new Set(),rows=[],groups=new Map();
 for(const e of events){
  if(!e||typeof e.window!=="string"||!e.window||typeof e.symbol!=="string"||!e.symbol||!Number.isSafeInteger(e.t)||e.t%D!==0||typeof e.active!=="boolean")return reject("INVALID_EVENT");
  const id=JSON.stringify([e.symbol,e.t]);if(seen.has(id))return reject("DUPLICATE_EVENT");seen.add(id);
  const [c,p,b]=[3,10,33].map(k=>bars.get(e.t-k*D));
  if(!c||!p||!b||![c,p,b].every(x=>x.closedAt<e.t))return reject("CONTEXT_COVERAGE");
  const short=Math.log(c.close/p.close),prior=Math.log(p.close/b.close),s=Math.sign(short),l=Math.sign(prior);
  if(!Number.isFinite(short)||!Number.isFinite(prior))return reject("INVALID_RETURN");
  const regime=s===0||l===0?"FLAT":s===l?(s>0?"ALIGNED_UP":"ALIGNED_DOWN"):(s>0?"SHORT_UP_PRIOR_DOWN":"SHORT_DOWN_PRIOR_UP");
  const k=JSON.stringify([e.window,e.t]),g=groups.get(k);
  if(g&&g.regime!==regime)return reject("GROUP_CONTEXT_MISMATCH");
  groups.set(k,{regime,active:!!g?.active||e.active});
  rows.push({window:e.window,symbol:e.symbol,t:e.t,active:e.active,latestContextOpen:e.t-3*D,latestContextClosedAt:c.closedAt,short7d:short,prior23d:prior,regime});
 }
 const regimes=["ALIGNED_UP","ALIGNED_DOWN","SHORT_UP_PRIOR_DOWN","SHORT_DOWN_PRIOR_UP","FLAT"];
 const coverage=regimes.map(regime=>({regime,scheduled:rows.filter(r=>r.regime===regime).length,active:rows.filter(r=>r.regime===regime&&r.active).length,groups:[...groups.values()].filter(g=>g.regime===regime).length,activeGroups:[...groups.values()].filter(g=>g.regime===regime&&g.active).length}));
 return {status:"COVERAGE_DIAGNOSTIC_ONLY",scheduled:rows.length,active:rows.filter(r=>r.active).length,groups:groups.size,activeGroups:[...groups.values()].filter(g=>g.active).length,coverage,rows,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
}
