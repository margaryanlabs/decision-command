import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portfolioStressView} from './portfolio-stress.mjs';
import {portfolioWhatIf} from '../.global-source/src/domain/veto-portfolio-what-if.ts';
const resolve=s=>({AAPL:'equity:XNAS:AAPL',TLT:'etf:XNAS:TLT'})[s]??null;
const rows=[{symbol:'AAPL',baseUsd:'7500',proposedUsd:'3000',shockPct:'-20'},{symbol:'TLT',baseUsd:'2500',proposedUsd:'7000',shockPct:'5'}];
test('shared stress engine reconciles gross losses, gains, position contribution and return delta',()=>{
 const v=portfolioStressView(rows,resolve,portfolioWhatIf);
 assert.equal(v.base.losses,-1500);assert.equal(v.base.gains,125);assert.equal(v.base.pnl,-1375);assert.equal(v.base.stressedTotal,8625);
 assert.equal(v.base.worst.symbol,'AAPL');assert.equal(v.base.worst.contributionPct,-15);
 assert.equal(v.proposed.pnl,-250);assert.ok(Math.abs(v.deltaReturnPp-11.25)<1e-10);
});
test('missing shock is not zero and invalid values fail before engine invocation',()=>{
 for(const shockPct of ['', ' ', '-101','NaN','0x10','Infinity'])assert.equal(portfolioStressView([{...rows[0],shockPct},rows[1]],resolve,()=>{throw Error('must not invoke')}),null);
 const zero=portfolioStressView(rows.map(r=>({...r,shockPct:'0'})),resolve,portfolioWhatIf);assert.equal(zero.base.pnl,0);assert.equal(zero.base.worst,null);
});
test('complete loss, absent capital and incoherent engine receipts',()=>{
 const v=portfolioStressView([{...rows[0],baseUsd:'0',shockPct:'-100'}],resolve,portfolioWhatIf);
 assert.equal(v.base,null);assert.equal(v.proposed.stressedTotal,0);assert.equal(v.proposed.returnPct,-100);assert.equal(v.deltaReturnPp,null);
 const bad=portfolioStressView(rows,resolve,p=>{const r=portfolioWhatIf(p);return {...r,base:{...r.base,impact:[-1,125]}}});
 assert.equal(bad.base,null);assert.equal(bad.proposed.pnl,-250);assert.equal(bad.deltaReturnPp,null);
});
