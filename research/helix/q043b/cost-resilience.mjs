// Research-only sensitivity; original archived fee model; no market fills or strategy authority.
export function costResilience(rows,scenarios){
 const reject=reason=>({status:"REJECTED",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 if(!Array.isArray(rows)||!rows.length||rows.length>100000||!Array.isArray(scenarios)||!scenarios.length||scenarios.length>50)return reject("INVALID_INPUT");
 const ids=new Set();let active=0,gross=0,funding=0,exposure=0,adverseFunding=0;
 for(const r of rows){
  if(!r||typeof r.id!=="string"||!r.id||ids.has(r.id)||typeof r.active!=="boolean"||![r.gross,r.funding,r.fee10,r.fee25].every(Number.isFinite)||r.fee10<0||r.fee25<0)return reject("INVALID_ROW");
  ids.add(r.id);
  if(!r.active&&[r.gross,r.funding,r.fee10,r.fee25].some(x=>x!==0))return reject("NONZERO_WAIT");
  if(r.active&&r.fee10<=0)return reject("MISSING_EXPOSURE");
  const e=r.fee10/10;
  if(Math.abs(r.fee25-25*e)>1e-8*Math.max(1,r.fee25))return reject("FEE_MODEL_MISMATCH");
  active+=Number(r.active);gross+=r.gross;funding+=r.funding;exposure+=e;adverseFunding+=Math.abs(r.funding);
 }
 if(![gross,funding,exposure,adverseFunding].every(Number.isFinite))return reject("NUMERIC_OVERFLOW");
 const n=rows.length,results=[],names=new Set();
 for(const s of scenarios){
  if(!s||typeof s.name!=="string"||!s.name||names.has(s.name)||![s.feeBps,s.slippageBps,s.fundingStress].every(x=>Number.isFinite(x)&&x>=0)||s.fundingStress>1)return reject("INVALID_SCENARIO");
  names.add(s.name);
  const cost=(s.feeBps+s.slippageBps)*exposure,stressedFunding=funding-s.fundingStress*adverseFunding,net=gross+stressedFunding-cost;
  if(![cost,stressedFunding,net].every(Number.isFinite))return reject("NUMERIC_OVERFLOW");
  results.push({name:s.name,feeBps:s.feeBps,slippageBps:s.slippageBps,fundingStress:s.fundingStress,netBps:net/n,costBps:cost/n,fundingBps:stressedFunding/n,positive:net>0});
 }
 return {status:active>0&&results.every(x=>x.positive)?"DIAGNOSTIC_PASS_ONLY":"REJECTED",n,active,grossBps:gross/n,observedFundingBps:funding/n,absoluteEventFundingBps:adverseFunding/n,turnoverPerOpportunity:exposure/n,breakEvenTotalCostPerSideBps:exposure>0?(gross+funding)/exposure:null,results,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
}
