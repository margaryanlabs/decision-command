import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portfolioWhatIf} from '../.global-source/src/domain/veto-portfolio-what-if.ts';
import {allocationView} from './portfolio-allocation.mjs';
import {portfolioStressView} from './portfolio-stress.mjs';
const resolve=s=>({AAPL:'equity:XNAS:AAPL',TLT:'etf:XNAS:TLT'})[s]??null;
const rows=[{symbol:'AAPL',baseUsd:'7500',proposedUsd:'3000',shockPct:'-20'},{symbol:'TLT',baseUsd:'2500',proposedUsd:'7000',shockPct:'5'}];
test('native allocation and stress reconcile against the same original engine',()=>{
 const a=allocationView(rows,resolve,portfolioWhatIf),s=portfolioStressView(rows,resolve,portfolioWhatIf);
 assert.equal(a.base.total,s.base.total);assert.equal(a.proposed.total,s.proposed.total);assert.equal(a.base.hhi,.625);assert.ok(Math.abs(a.proposed.hhi-.58)<1e-12);
 assert.equal(s.base.pnl,-1375);assert.equal(s.proposed.pnl,-250);assert.ok(Math.abs(s.deltaReturnPp-11.25)<1e-10);
});
test('plausible but false capital or weights are rejected even when weights sum to 100',()=>{
 for(const patch of [{total:20000},{weights:[50,50]},{weights:[25,75]}]){
  const v=allocationView(rows,resolve,p=>{const x=portfolioWhatIf(p);return {...x,base:{...x.base,...patch}}});
  assert.equal(v.base,null);assert.equal(v.proposed.total,10000);
 }
});
test('allocation works without a shock while stress requires explicit input',()=>{
 const blank=rows.map(r=>({...r,shockPct:''}));assert.equal(allocationView(blank,resolve,portfolioWhatIf).base.total,10000);assert.equal(portfolioStressView(blank,resolve,portfolioWhatIf),null);
 const zero=rows.map(r=>({...r,shockPct:'0'}));assert.equal(portfolioStressView(zero,resolve,portfolioWhatIf).base.pnl,0);
});
